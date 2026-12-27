import { Component, render } from '/js/preact.module.js';
import { html } from '/js/utils.js';
import SearchInputField from '/js/components/SearchInputField.js';
import WebSocketStatusIndicator from '/js/components/WebSocketStatusIndicator.js';
import Connections from '/js/components/Connections.js';
import CodeCard from '/js/components/CodeCard.js';
import LanguagePicker from '/js/components/LanguagePicker.js';
import Stage from '/js/components/Stage.js';
import { AlertIcon, BrandMark } from '/js/components/Art.js';
import { Controllers } from '/js/components/controller.js';
import { getLanguage, getMessages, saveLanguage, serverText, setLanguage } from '/js/i18n.js';
import { PairingState, controllerName, describeController, isConnected, isKnownState, nextStep } from '/js/status.js';
import { PairingMethod, WsCommand, isPrivateIPv4, isValidIPv4, pairingAddressField, usesPairingCode, isValidPairingCode } from '/js/consts.js';

window.mitty = mitt()

const FALLBACK_LEFT = '#28c8f5'
const FALLBACK_RIGHT = '#ff5b4d'

class App extends Component {
    constructor(props) {
        super()

        this.state = {
            connection: null,
            // Code in use, kept apart because the game shows a new one every time
            code: '',
            // true: incomplete. 'refused': the game did not accept it
            codeError: false,
            // The code comes from an earlier match and has probably changed
            codeIsOld: false,
            games: {scanning: false, count: (window.CONNECTIONS || []).length},
            controllers: [],
            hasList: false,
            isOnline: true,
            // {key} of i18n.js or {text} from the server
            notice: null,
            announcement: '',
        }
        // Websocket settings
        this.reconnectDelay = 2000;
        this.reconnectTimer = null;
        this.socket = null;

        this.connectWs = this.connectWs.bind(this)
        this.sendRequest = this.sendRequest.bind(this)
        this.requestGetControllerList = this.requestGetControllerList.bind(this)
        this.requestConnectController = this.requestConnectController.bind(this)
        this.requestDisconnectController = this.requestDisconnectController.bind(this)
        this.handleConnectionSelect = this.handleConnectionSelect.bind(this)
        this.handleSearchInput = this.handleSearchInput.bind(this)
        this.handleToggleRumble = this.handleToggleRumble.bind(this)
        this.setCode = this.setCode.bind(this)
        this.changeLanguage = this.changeLanguage.bind(this)
        this.refreshEmptyList = this.refreshEmptyList.bind(this)
        // Controllers removed on this page, which need no explanation
        this.removing = new Set()

        window.mitty.on('req_' + WsCommand.GET_CONTROLLER_LIST, this.requestGetControllerList)
        window.mitty.on('req_' + WsCommand.CONNECT_CONTROLLER, this.requestConnectController)
        window.mitty.on('resp_' + WsCommand.CONNECT_CONTROLLER, data => {
            if (data.error) this.setState({notice: {text: data.error}})
        })
        window.mitty.on('req_' + WsCommand.DISCONNECT_CONTROLLER, this.requestDisconnectController)
        window.mitty.on('req_' + WsCommand.REMOVE_CONTROLLER, serial => {
            this.removing.add(serial)
            this.sendRequest(WsCommand.REMOVE_CONTROLLER, {controller_serial: serial})
        })
        window.mitty.on('req_' + WsCommand.SEARCH_INPUT, this.handleSearchInput)
        window.mitty.on('req_' + WsCommand.SELECT_SONG, data => this.sendRequest(WsCommand.SELECT_SONG, data))
        window.mitty.on('req_' + WsCommand.RENAME_PLAYER, data => this.sendRequest(WsCommand.RENAME_PLAYER, data))
        window.mitty.on('req_' + WsCommand.TOGGLE_RUMBLE, this.handleToggleRumble)
        window.mitty.on('req_' + WsCommand.SAVE_CONTROLLER_SETTINGS, data => {
            if (!this.sendRequest(WsCommand.SAVE_CONTROLLER_SETTINGS, data)) window.mitty.emit('ws_disconnected')
        })
        window.mitty.on('req_' + WsCommand.CAPTURE_BUTTON, data => {
            if (!this.sendRequest(WsCommand.CAPTURE_BUTTON, data) && data.enabled) window.mitty.emit('ws_disconnected')
        })
    }

    sendRequest(cmd, data = {}) {
        if (!this.socket || this.socket.readyState !== WebSocket.OPEN) {
            console.error('WebSocket is not connected');
            return false;
        }
        
        const msg = {
            cmd: cmd,
            data: data
        };
        console.log('Sending WebSocket message:', [WsCommand.SEARCH_INPUT, WsCommand.RENAME_PLAYER].includes(cmd) ? {cmd} : msg);
        this.socket.send(JSON.stringify(msg));
        return true;
    }

    requestGetControllerList() {
        if (!this.sendRequest(WsCommand.GET_CONTROLLER_LIST)) {
            window.mitty.emit('ws_disconnected');
        }
    }

    handleSearchInput(data) {
        this.sendRequest(WsCommand.SEARCH_INPUT, data);
    }

    handleToggleRumble(data) {
        this.sendRequest(WsCommand.TOGGLE_RUMBLE, data);
    }

    requestConnectController(controller) {
        const {serial, guest} = typeof controller === 'string' ? {serial: controller} : controller
        const connection = this.state.connection
        if (!connection) {
            this.setState({notice: {key: 'error_no_connection'}})
            return
        }
        const {pairing_method, console_ip_addr, console_url} = connection
        const pairing_code = this.state.code
        const host_ip_addr = isPrivateIPv4(window.location.hostname) ? window.location.hostname : connection.host_ip_addr
        const addressField = pairingAddressField(pairing_method)
        const address = addressField === 'host_ip_addr' ? host_ip_addr : console_ip_addr
        if (addressField && !isValidIPv4(address)) {
            this.setState({notice: {key: 'error_ip'}})
            window.mitty.emit('edit_connection_address')
            return
        }

        if (usesPairingCode(pairing_method)) {
            if (!isValidPairingCode(pairing_code, pairing_method)) {
                this.setState({notice: null, codeError: true}, () => document.getElementById('tvCode')?.focus())
                return
            }
        }

        this.setState({notice: null, codeError: false})
        this.sendRequest(WsCommand.CONNECT_CONTROLLER, {
            pairing_method,
            host_ip_addr,
            console_ip_addr,
            pairing_code,
            controller_serial: serial,
            ...(pairing_method === PairingMethod.JDNOW && guest !== undefined ? {jdnow_guest: guest} : {}),
            ...(console_url ? {console_url} : {}),
        })
    }

    requestDisconnectController(serial) {
        this.sendRequest(WsCommand.DISCONNECT_CONTROLLER, {
            controller_serial: serial,
        })
    }

    connectWs() {
        if (this.socket && this.socket.readyState !== WebSocket.CLOSED) {
            return;
        }
        clearTimeout(this.reconnectTimer);
        this.reconnectTimer = null;
        window.mitty.emit('ws_reconnecting');
        const that = this
        const socket = new WebSocket('ws://' + window.location.host + '/ws')
        this.socket = socket

        socket.onopen = (event) => {
            if (this.socket !== socket) return;
            console.log('[open] Connection established')
            that.requestGetControllerList()
            that.sendRequest(WsCommand.GET_CONNECTIONS)
            window.mitty.emit('ws_connected');
            that.setState({isOnline: true})
        }

        socket.onmessage = (event) => {
            if (this.socket !== socket) return;
            const msg = JSON.parse(event.data)
            const cmd = msg['cmd']
            const shortCmd = msg['cmd'].slice(5)  // Remove "resp_" prefix
            console.log('Received WebSocket message:', shortCmd === WsCommand.RENAME_PLAYER ? {cmd} : msg)

            switch (shortCmd) {
                case WsCommand.GET_CONTROLLER_LIST:
                    that.setState({
                        controllers: msg['data'],
                        hasList: true,
                    })
                    window.mitty.emit(cmd, msg['data'])
                    break
                case WsCommand.REMOVE_CONTROLLER:
                    if (msg.data.error) that.setState({notice: {text: msg.data.error}})
                    else that.removeController(msg.data.serial)
                    break
                case WsCommand.UPDATE_CONTROLLER_STATE:
                    that.updateController(msg['data'])
                    window.mitty.emit(cmd, msg['data'])
                    break
                case WsCommand.SHOW_SEARCH:
                    console.log('SHOW_SEARCH', msg['data'])
                    window.mitty.emit('show_search', msg['data'])
                    break
                case WsCommand.HIDE_SEARCH:
                    console.log('HIDE_SEARCH', msg['data'])
                    window.mitty.emit('hide_search', msg['data'])
                    break
                default:
                    window.mitty.emit(cmd, msg['data'])
            }
        }

        socket.onclose = (event) => {
            if (this.socket !== socket) return;
            this.socket = null;
            if (event.wasClean) {
                console.log(`[close] Connection closed cleanly, code=${event.code} reason=${event.reason}`);
            } else {
                console.log('[close] Connection died');
            }
            window.mitty.emit('ws_disconnected');
            this.setState({isOnline: false})
            this.scheduleReconnect();
        }

        socket.onerror = (error) => {
            if (this.socket !== socket) return;
            console.log(`[error] ${error.message}`);
            window.mitty.emit('ws_disconnected');
        }
    }

    scheduleReconnect() {
        if (this.reconnectTimer !== null) return;
        console.log(`Reconnecting in ${this.reconnectDelay / 1000} seconds...`);
        this.reconnectTimer = setTimeout(() => {
            this.reconnectTimer = null;
            this.connectWs();
        }, this.reconnectDelay);
    }

    removeController(serial) {
        const wasAsked = this.removing.delete(serial)
        this.setState(({ controllers, notice }) => {
            const removed = controllers.find(controller => controller.serial === serial)
            return {
                controllers: controllers.filter(controller => controller !== removed),
                // The server gives up after some time without the controller
                notice: removed?.pc_reconnecting && !wasAsked ? {key: 'notice_removed', name: controllerName(removed, controllers)} : notice,
            }
        })
    }

    // Coming back from the Bluetooth settings must be enough to see a new controller
    refreshEmptyList() {
        if (this.state.hasList && !this.state.controllers.length && this.socket?.readyState === WebSocket.OPEN) this.requestGetControllerList()
    }

    // Each row keeps its own live state. This copy feeds the artwork, the counter and the announcements.
    updateController(data) {
        if (!isKnownState(data.state) && typeof data.pc_reconnecting !== 'boolean') return
        this.setState(({ controllers, announcement, code }) => {
            const old = controllers.find(item => item.serial === data.serial)
            if (!old) return null
            const updated = { ...old, ...data }
            const isRefused = data.state === PairingState.ERROR_INVALID_PAIRING_CODE && old.state !== data.state
                && Boolean(code) && data.pairing_code === code
            const list = controllers.map(item => item === old ? updated : item)
            const { text, detail = '' } = describeController(updated)
            const before = describeController(old)
            const isNews = text !== before.text || detail !== (before.detail ?? '')
            return {
                controllers: list,
                ...(isRefused ? { code: '', codeError: 'refused', codeIsOld: false } : {}),
                announcement: isNews ? `${controllerName(updated, list)}: ${[text, detail].filter(Boolean).join('. ')}` : announcement,
            }
        })
    }

    // Only a code found on the network or just typed is the current one
    handleConnectionSelect(connection, code = connection?.pairing_code ?? '', codeIsOld = Boolean(connection?.id)) {
        this.setState({connection, code, codeIsOld, codeError: false, notice: null})
    }

    setCode(code) {
        this.setState({code, codeError: false, codeIsOld: false})
    }

    changeLanguage(lang) {
        saveLanguage(lang)
        setLanguage(lang)
        document.documentElement.lang = lang
        this.setState({announcement: ''})
    }

    componentDidMount() {
        document.documentElement.lang = getLanguage()
        window.addEventListener('focus', this.refreshEmptyList)
        this.connectWs()
    }

    componentWillUnmount() {
        window.removeEventListener('focus', this.refreshEmptyList)
        clearTimeout(this.reconnectTimer);
        this.reconnectTimer = null;
        const socket = this.socket;
        this.socket = null;
        if (socket) socket.close();
    }

    render(props, { connection, code, codeError, codeIsOld, games, controllers, hasList, isOnline, notice, announcement }) {
        const t = getMessages()
        const method = connection?.pairing_method
        const hasConnected = controllers.some(isConnected)
        const colorOf = type => controllers.find(item => item.controller_type === type)?.color
        const leftColor = colorOf('joycon_left') || FALLBACK_LEFT
        const rightColor = colorOf('joycon_right') || FALLBACK_RIGHT
        const canEditAddress = Boolean(connection && pairingAddressField(method))
        const step = nextStep({ controllers, connection, loaded: hasList, offline: !isOnline })
        // While someone plays, another controller may still need the code
        const showCode = connection && usesPairingCode(method) && step.id === 'connected'
            && controllers.some(item => !item.pc_reconnecting && !item.connection_requested && !isConnected(item))
        // When no controllers are paired and we are online with no notice, Stage already shows the steps and Search button
        const showControllers = !hasList || controllers.length > 0 || !isOnline || Boolean(notice)

        return html`
            <div class="app-shell ${hasConnected ? 'has-connected' : ''}" style=${{'--joy-left': leftColor, '--joy-right': rightColor}}>
                <div class="page">
                    <header class="hero">
                        <div class="hero-copy">
                            <${BrandMark}>
                                <${WebSocketStatusIndicator} onClick=${this.connectWs} />
                            <//>
                            ${!connection && html`<p class="tagline">${t.tagline}</p>`}
                        </div>
                        <${LanguagePicker} onChange=${this.changeLanguage} />
                    </header>

                    <div role="alert">
                        ${!isOnline && html`
                            <p class="offline"><${AlertIcon} /><span>${t.offline}</span></p>
                        `}
                    </div>

                    <main class="main-stack">
                        <${SearchInputField} key="keyboard" controllers=${controllers} />
                        <${Stage} key="stage" controllers=${controllers} connection=${connection} loaded=${hasList} offline=${!isOnline}
                            leftColor=${leftColor} rightColor=${rightColor} games=${games} canEditAddress=${canEditAddress}
                            code=${code} codeError=${codeError} codeIsOld=${codeIsOld} onCode=${this.setCode} />
                        <${Connections} key="connections" config=${window.CONFIG} selected=${connection} code=${code}
                            setupInStage=${step.id === 'choose_game'} onSelect=${this.handleConnectionSelect} onGames=${games => this.setState({games})} />
                        ${showCode && html`
                            <${CodeCard} key="code" method=${method} value=${code} error=${codeError} isOld=${codeIsOld} onInput=${this.setCode} />
                        `}
                        ${showControllers && html`
                            <${Controllers} key="controllers"
                                staged
                                controllers=${controllers}
                                loaded=${hasList}
                                offline=${!isOnline}
                                jdnow=${method === PairingMethod.JDNOW}
                                canEditAddress=${canEditAddress}
                                notice=${notice && (notice.name ? t[notice.key]({name: notice.name}) : notice.key ? t[notice.key] : serverText(notice.text))}
                            />
                        `}
                    </main>

                    <p class="visually-hidden" role="status">${announcement}</p>

                    <footer class="footer">
                        <p class="footer-note">${t.disclaimer}</p>
                        <div class="footer-links">
                            <a href="https://github.com/kzvdar42/joydance" target="_blank" rel="noopener">JoyDance ${window.VERSION}</a>
                            <span class="footer-sep" aria-hidden="true">·</span>
                            <a href="https://github.com/kzvdar42/joydance/issues/new/choose" target="_blank" rel="noopener">${t.report_bug}</a>
                        </div>
                    </footer>
                </div>
            </div>
        `
    }
}

render(html`<${App} />`, document.body)
