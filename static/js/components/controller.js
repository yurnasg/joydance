import { Component } from '/js/preact.module.js';
import { html } from '/js/utils.js';
import { WsCommand, formatPairingCode } from '/js/consts.js';
import ControllerIcon from '/js/components/ControllerIcon.js';
import { getMessages, guestLabel, serverText } from '/js/i18n.js';
import { PairingState, controllerName, describeController, isConnected, isKnownState } from '/js/status.js';
import ActionIcon from '/js/components/ActionIcon.js';
import { AlertIcon, Battery, StatusIndicator, SyncIllustration } from '/js/components/Art.js';
import ControllerSettings from '/js/components/ControllerSettings.js';

class Controller extends Component {
    constructor(props) {
        super(props)

        this.connect = this.connect.bind(this)
        this.disconnect = this.disconnect.bind(this)
        this.remove = this.remove.bind(this)
        this.onStateUpdated = this.onStateUpdated.bind(this)
        this.onPlayerRenamed = this.onPlayerRenamed.bind(this)
        this.toggleRumble = this.toggleRumble.bind(this)
        // The row knows the profile chosen for this controller
        this.onConnectRequested = serials => {
            if (serials.includes(this.props.controller.serial) && !this.state.signingIn) this.connect()
        }

        this.state = {
            controller: props.controller,
            guestChoice: null,
            playerName: null,
            songQuery: '',
            showSongResults: false,
            signingIn: false,
            signInFeedback: null,
        }
    }

    componentDidMount() {
        window.mitty.on('resp_' + WsCommand.UPDATE_CONTROLLER_STATE, this.onStateUpdated)
        window.mitty.on('resp_' + WsCommand.RENAME_PLAYER, this.onPlayerRenamed)
        window.mitty.on('connect_controllers', this.onConnectRequested)
    }

    componentDidUpdate(prevProps) {
        if (prevProps.controller !== this.props.controller) {
            this.setState({ controller: this.props.controller })
        }
    }

    componentWillUnmount() {
        window.mitty.off('resp_' + WsCommand.UPDATE_CONTROLLER_STATE, this.onStateUpdated)
        window.mitty.off('resp_' + WsCommand.RENAME_PLAYER, this.onPlayerRenamed)
        window.mitty.off('connect_controllers', this.onConnectRequested)
    }

    selectedGuest() {
        const { controller, guestChoice } = this.state
        if (guestChoice === 'new' || controller.jdnow_guests?.some(guest => guest.key === guestChoice)) {
            return guestChoice
        }
        return controller.jdnow_guest ?? 'new'
    }

    connect() {
        const serial = this.props.controller.serial
        window.mitty.emit('req_' + WsCommand.CONNECT_CONTROLLER,
            this.props.jdnow ? {serial, guest: this.selectedGuest()} : serial)
        this.setState({guestChoice: null, playerName: null, showSongResults: false})
    }

    disconnect() {
        window.mitty.emit('req_' + WsCommand.DISCONNECT_CONTROLLER, this.props.controller.serial)
    }

    remove() {
        window.mitty.emit('req_' + WsCommand.REMOVE_CONTROLLER, this.props.controller.serial)
    }

    async signIn() {
        this.setState({signingIn: true, signInFeedback: null})
        try {
            const response = await fetch('/jdnow/sign-in', {method: 'POST'})
            const data = await response.json()
            this.setState({signInFeedback: response.ok
                ? {key: 'sign_in_done'}
                : {text: data.error, error: true}})
        } catch {
            this.setState({signInFeedback: {key: 'sign_in_failed', error: true}})
        } finally {
            this.setState({signingIn: false})
        }
    }

    toggleRumble() {
        const newState = !this.state.controller.rumble_enabled
        window.mitty.emit('req_' + WsCommand.TOGGLE_RUMBLE, {
            controller_serial: this.props.controller.serial,
            enabled: newState
        })
    }

    onStateUpdated(data) {
        if (data['serial'] != this.props.controller.serial) {
            return
        }

        const state = data['state']
        if (isKnownState(state) || typeof data.pc_reconnecting === 'boolean') {
            this.setState(({ controller }) => ({
                controller: { ...controller, ...data },
            }))
        }
    }

    onPlayerRenamed({serial, submitted_name}) {
        if (serial === this.props.controller.serial) {
            this.setState(({playerName}) => playerName === submitted_name ? {playerName: null} : null)
        }
    }

    renderActions(name, status) {
        const t = getMessages()
        const { controller, signingIn } = this.state
        const { state, pc_reconnecting, connection_requested, rumble_enabled } = controller
        const connected = state === PairingState.CONNECTED

        if (pc_reconnecting) {
            return html`
                <div class="controller-actions">
                    <button type="button" class="button button-ghost" aria-label=${`${t.remove}: ${name}`} onClick=${this.remove}>${t.remove}</button>
                </div>
            `
        }
        const connectText = status.kind === 'error' ? t.retry : t.connect
        const stopText = connected ? t.disconnect : t.stop
        return html`
            <div class="controller-actions">
                ${connected || connection_requested ? html`
                    <button type="button" key="stop" class="button button-ghost" aria-label=${`${stopText}: ${name}`}
                        onClick=${this.disconnect}>${stopText}</button>
                ` : html`
                    <button type="button" key="connect" class="button ${this.props.staged ? 'button-ghost' : 'button-primary'} controller-connect-button"
                        aria-label=${`${connectText}: ${name}`} disabled=${signingIn || this.props.offline}
                        onClick=${this.connect}>${connectText}</button>
                `}
                <div class="controller-utility-actions">
                    <button type="button" onClick=${this.toggleRumble}
                        class="button icon-button controller-rumble-button"
                        aria-label=${t.rumble_aria({name})} aria-pressed=${Boolean(rumble_enabled)} title=${rumble_enabled ? t.rumble_on : t.rumble_off}>
                        <${ActionIcon} name=${rumble_enabled ? 'rumble' : 'rumble-off'} />
                    </button>
                    ${controller.motion_settings && html`
                        <button type="button" class="button icon-button controller-settings-button" aria-haspopup="dialog"
                            aria-label=${t.settings_named({name})} title=${t.settings}
                            onClick=${() => this.settings.open()}><${ActionIcon} name="settings" /></button>
                    `}
                </div>
            </div>
        `
    }

    renderPlayer() {
        const t = getMessages()
        const { player_name, player_id, player_color, additional_message, is_main_player, state } = this.state.controller
        if (!player_name && !additional_message) return null
        return html`
            <div class="player-info">
                ${player_name && html`
                    <span class="player-chip">
                        ${Array.isArray(player_color) && player_color.length === 4 && html`
                            <span class="player-color" style="background-color: rgba(${player_color[0]}, ${player_color[1]}, ${player_color[2]}, ${player_color[3]})"></span>
                        `}
                        <span>P${player_id}: ${player_name}</span>
                    </span>
                    ${state === PairingState.CONNECTED && is_main_player && html`<span class="player-role">${t.main_player}</span>`}
                `}
                ${additional_message && html`<span class="controller-message">${serverText(additional_message)}</span>`}
            </div>
        `
    }

    renderProfile() {
        const t = getMessages()
        const { controller, signingIn, signInFeedback } = this.state
        const id = `jdnow-profile-${controller.serial}`
        return html`
            <div class="controller-tools">
                <div class="field">
                    <label for=${id}>${t.profile_label}</label>
                    <select id=${id} value=${this.selectedGuest()} disabled=${signingIn} aria-busy=${signingIn}
                        onChange=${event => {
                            if (event.target.value === 'sign-in') {
                                event.target.value = this.selectedGuest()
                                return this.signIn()
                            }
                            this.setState({guestChoice: event.target.value})
                        }}>
                        ${(controller.jdnow_guests || []).map(guest => {
                            const others = guest.controllers.filter(serial => serial !== controller.serial)
                            const label = guestLabel(guest.name)
                            return html`<option value=${guest.key}>${others.length ? t.guest_saved_for({name: label, controllers: others.join(', ')}) : label}</option>`
                        })}
                        <option value="new">${t.guest_new}</option>
                        ${['localhost', '127.0.0.1'].includes(window.location.hostname) && html`
                            <option value="sign-in">${t.sign_in}</option>
                        `}
                    </select>
                </div>
                ${signingIn && html`<p class="controller-field-status" role="status">${t.sign_in_pending}</p>`}
                ${signInFeedback && html`
                    <p class="controller-field-status" role=${signInFeedback.error ? 'alert' : 'status'}>${signInFeedback.key ? t[signInFeedback.key] : serverText(signInFeedback.text)}</p>
                `}
            </div>
        `
    }

    renderRename(canRename) {
        const t = getMessages()
        const { controller, playerName } = this.state
        const feedback = controller.player_rename_feedback
        const id = `player-name-${controller.serial}`
        return html`
            <section class="controller-tools" aria-label=${t.rename_section}>
                ${canRename && html`<form class="inline-form" onSubmit=${event => {
                    event.preventDefault()
                    window.mitty.emit('req_' + WsCommand.RENAME_PLAYER, {
                        controller_serial: controller.serial, name: playerName ?? controller.player_name ?? ''
                    })
                }}>
                    <div class="field">
                        <label for=${id}>${t.player_name}</label>
                        <input id=${id} type="text" maxlength="20" required autocomplete="off" value=${playerName ?? controller.player_name ?? ''}
                            onInput=${event => this.setState({playerName: event.target.value})} />
                    </div>
                    <button type="submit" class="button button-ghost">${t.rename}</button>
                </form>`}
                ${feedback && html`
                    <p class="controller-field-status" role=${feedback.error ? 'alert' : 'status'}>${serverText(feedback.text)}</p>
                `}
            </section>
        `
    }

    renderSongSearch() {
        const t = getMessages()
        const { controller, songQuery, showSongResults } = this.state
        const songs = showSongResults ? controller.song_search_results || [] : []
        const total = showSongResults ? controller.song_search_total : null
        const feedback = showSongResults && controller.song_search_feedback
        const id = `song-query-${controller.serial}`
        let searchStatus = ''
        if (total === 0) {
            searchStatus = t.songs_none
        } else if (total > songs.length) {
            searchStatus = t.songs_partial({shown: songs.length, total})
        } else if (total > 0) {
            searchStatus = t.songs_found({count: total})
        }
        return html`
            <section class="controller-tools" aria-label=${t.search_section}>
                <form class="inline-form" onSubmit=${event => {
                    event.preventDefault()
                    if (!controller.song_search_enabled) return
                    const text = songQuery.trim()
                    if (!text) {
                        const field = event.currentTarget.elements.songQuery
                        field.setCustomValidity(t.song_query_required)
                        field.reportValidity()
                        return
                    }
                    this.setState({showSongResults: true})
                    if (this.songResults) this.songResults.scrollTop = 0
                    window.mitty.emit('req_' + WsCommand.SEARCH_INPUT, {
                        controller_serial: controller.serial, text
                    })
                }}>
                    <div class="field">
                        <label for=${id}>${t.song_query}</label>
                        <input id=${id} type="search" name="songQuery" maxlength="100" aria-required="true" value=${songQuery}
                            disabled=${!controller.song_search_enabled}
                            onInput=${event => {
                                event.target.setCustomValidity('')
                                const text = event.target.value
                                const cleared = !text.trim()
                                this.setState({songQuery: text, showSongResults: showSongResults && !cleared})
                                if (cleared && showSongResults && controller.song_search_enabled) {
                                    window.mitty.emit('req_' + WsCommand.SEARCH_INPUT, {
                                        controller_serial: controller.serial, text: ''
                                    })
                                }
                            }} />
                    </div>
                    <button type="submit" class="button button-primary"
                        disabled=${!controller.song_search_enabled}>${t.song_search}</button>
                </form>
                ${feedback && html`
                    <p class="controller-field-status" role=${feedback.error ? 'alert' : 'status'}>${serverText(feedback.text)}</p>
                `}
                <p class="controller-field-status" role="status">${searchStatus}</p>
                ${songs.length > 0 && html`
                    <div class="controller-song-results-panel">
                        <ul class="controller-song-results" aria-label=${t.songs_results}
                            ref=${element => this.songResults = element}>
                            ${songs.map(song => html`
                                <li key=${song.id}>
                                    <button type="button" class="controller-song-result" disabled=${!controller.song_search_enabled}
                                        title=${t.song_show}
                                        onClick=${() => window.mitty.emit('req_' + WsCommand.SELECT_SONG, {
                                            controller_serial: controller.serial, song: song.id
                                        })}>
                                        <span class="controller-song-details">
                                            <span class="controller-song-title">${song.name}</span>
                                            ${song.artist && html`<span class="controller-song-artist">${song.artist}</span>`}
                                        </span>
                                        <${ActionIcon} name="caret-right" class="controller-song-arrow" />
                                    </button>
                                </li>
                            `)}
                        </ul>
                    </div>
                `}
            </section>
        `
    }

    render(props, { controller }) {
        const t = getMessages()
        const { state, pc_reconnecting, connection_requested, pairing_code, battery_level } = controller
        const name = props.name || controllerName(controller)
        // Without the server, the last state says nothing about now
        const status = props.offline ? { kind: 'idle', text: t.no_news } : describeController(controller)
        const connected = isConnected(controller)
        const canRename = connected && controller.supports_player_rename
        const showRename = canRename || controller.player_rename_feedback?.error

        return html`
            <li class="controller is-${status.kind}">
                <div class="controller-row">
                    <${ControllerIcon} ...${controller} />
                    <div class="controller-info">
                        <div class="controller-name">
                            <h3>${name}</h3>
                            ${!pc_reconnecting && t.battery[battery_level] && html`
                                <${Battery} level=${battery_level} label=${t.battery[battery_level]} lowNote=${t.battery_low_note} />
                            `}
                        </div>
                        <p class="controller-state" data-status=${status.kind}>
                            <${StatusIndicator} kind=${status.kind} />
                            <span>${status.text}</span>
                        </p>
                        ${status.detail && html`<p class="controller-detail">${status.detail}</p>`}
                        ${status.help && html`<p class="controller-help">${status.help}</p>`}
                        ${status.retrying && html`<p class="controller-help">${status.retrying}</p>`}
                        ${status.checkNetwork && props.canEditAddress && html`
                            <button type="button" class="button-link" onClick=${() => window.mitty.emit('edit_connection_address')}>${t.check_network_action}</button>
                        `}
                        ${!pc_reconnecting && this.renderPlayer()}
                        ${!pc_reconnecting && status.kind !== 'idle' && pairing_code && html`
                            <span class="code-chip">${t.used_code({code: formatPairingCode(pairing_code, props.jdnow ? 'jdnow' : '')})}</span>
                        `}
                    </div>
                    ${this.renderActions(name, status)}
                </div>
                ${!pc_reconnecting && controller.motion_settings && html`
                    <${ControllerSettings} controller=${controller} name=${name} ref=${settings => this.settings = settings} />
                `}
                ${!pc_reconnecting && props.jdnow && !connection_requested && state !== PairingState.CONNECTED && this.renderProfile()}
                ${!pc_reconnecting && showRename && this.renderRename(canRename)}
                ${connected && controller.supports_song_search && this.renderSongSearch()}
            </li>
        `
    }
}

function SkeletonRows() {
    return html`
        <ul class="controllers-list" aria-hidden="true">
            ${[0, 1].map((i) => html`
                <li key=${i} class="controller skeleton-row">
                    <div class="controller-row">
                        <div class="skeleton skeleton-icon"></div>
                        <div class="controller-info">
                            <div class="skeleton skeleton-line skeleton-title"></div>
                            <div class="skeleton skeleton-line skeleton-sub"></div>
                        </div>
                        <div class="skeleton skeleton-btn"></div>
                    </div>
                </li>
            `)}
        </ul>
    `
}

export class Controllers extends Component {
    constructor() {
        super()
        this.state = {
            isRefreshing: false,
        }

        this.refreshControllerList = this.refreshControllerList.bind(this)
        this.finishRefresh = this.finishRefresh.bind(this)
    }

    refreshControllerList() {
        this.setState({
            isRefreshing: true,
        })
        window.mitty.emit('req_' + WsCommand.GET_CONTROLLER_LIST)
    }

    finishRefresh() {
        this.setState({ isRefreshing: false })
    }

    componentDidMount() {
        window.mitty.on('ws_disconnected', this.finishRefresh)
        window.mitty.on('resp_' + WsCommand.GET_CONTROLLER_LIST, this.finishRefresh)
    }

    componentWillUnmount() {
        window.mitty.off('ws_disconnected', this.finishRefresh)
        window.mitty.off('resp_' + WsCommand.GET_CONTROLLER_LIST, this.finishRefresh)
    }

    renderRefresh(style, label) {
        const t = getMessages()
        const { isRefreshing } = this.state
        return html`
            <button type="button" disabled=${isRefreshing} aria-busy=${isRefreshing}
                class="button ${style} btn-refresh" aria-label=${t.refresh_aria}
                onClick=${this.refreshControllerList}>
                <${ActionIcon} name=${isRefreshing ? 'loading' : 'refresh'} />
                <span>${isRefreshing ? t.refreshing : label}</span>
            </button>
        `
    }

    // staged: the card above the list already shows the next step
    render({ controllers, jdnow, canEditAddress, notice, offline, staged = false, loaded = true }) {
        const t = getMessages()
        const connectedCount = controllers.filter(isConnected).length
        const isEmpty = loaded && controllers.length === 0
        const badge = offline ? null : connectedCount > 0 ? t.connected_count({count: connectedCount}) :
            controllers.length > 0 ? t.ready_count({count: controllers.length}) : null
        return html`
            <section class="card controllers" aria-labelledby="controllers-title">
                <div class="section-heading">
                    <div class="section-heading-group">
                        <h2 id="controllers-title" class="section-title">${t.controllers_title}</h2>
                        ${badge && html`<span class="section-count ${connectedCount > 0 ? 'is-ok' : ''}">${badge}</span>`}
                    </div>
                    ${(!isEmpty || staged) && this.renderRefresh('button-secondary', t.refresh)}
                </div>

                <div class="notice-region" role="alert">
                    ${notice && html`<p class="notice"><${AlertIcon} /><span>${notice}</span></p>`}
                </div>

                ${controllers.length > 0 && html`
                    ${!staged && html`<p class="hint controllers-tip">${jdnow ? t.game_tip_jdnow : t.game_tip}</p>`}
                    <ul class="controllers-list">
                        ${controllers.map(item => html`
                            <${Controller} controller=${item} name=${controllerName(item, controllers)} jdnow=${jdnow}
                                canEditAddress=${canEditAddress} offline=${offline} staged=${staged} key=${item.serial} />
                        `)}
                    </ul>
                `}

                ${!loaded && html`
                    <p class="visually-hidden">${t.searching}</p>
                    <${SkeletonRows} />
                `}

                ${isEmpty && staged && html`<p class="hint controllers-tip">${t.empty_title}.</p>`}
                ${isEmpty && !staged && html`
                    <div class="empty">
                        <${SyncIllustration} />
                        <div class="empty-copy">
                            <h3>${t.empty_title}</h3>
                            <ol>${t.empty_steps.map((step, i) => html`<li key=${i}>${step}</li>`)}</ol>
                            ${this.renderRefresh('button-primary', t.empty_cta)}
                        </div>
                    </div>
                `}
            </section>
        `
    }
}
