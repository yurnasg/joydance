import { Component } from '/js/preact.module.js';
import { html } from '/js/utils.js';
import { getMessages, serverText } from '/js/i18n.js';
import { PairingMethod, WsCommand, formatPairingCode, isPrivateIPv4, pairingAddressField, usesPairingCode } from '/js/consts.js';
import PairingMethodPicker from '/js/components/PairingMethodPicker.js';
import IpAddressField from '/js/components/IpAddressField.js';
import PairingCodeField from '/js/components/PairingCodeField.js';
import ActionIcon from '/js/components/ActionIcon.js';

// Without a custom name, the selected game is the name
const gameName = method => getMessages().method_summary[method].split(' · ')[0];
const connectionName = connection => connection.name || gameName(connection.pairing_method);
const connectionKey = connection => usesPairingCode(connection.pairing_method) ? (connection.pairing_method === PairingMethod.JDNOW ? 'jdnow:' : 'code:') + connection.pairing_code :
    connection.console_url || `${connection.pairing_method === PairingMethod.OLD ? 'ws' : 'wss'}://${connection.console_ip_addr}:8080/smartphone`;
const connectionKeys = connection => connection.console_urls || [connectionKey(connection)];
const selectionKey = connection => connection.id || 'local:' + (connection.title_id || '') + ':' + connectionKey(connection);

function connectionDetails(connection) {
    const { pairing_method, pairing_code } = connection
    const address = connection[pairingAddressField(pairing_method)]
    // The game is already the title of a connection without a name
    const parts = getMessages().method_summary[pairing_method].split(' · ').slice(connection.name ? 0 : 1)
    if (address) parts.push(address)
    return html`
        <span>${parts.join(' · ')}</span>
        ${usesPairingCode(pairing_method) && pairing_code && html`
            <span class="connection-code">
                ${parts.length > 0 && html`<span aria-hidden="true">·</span> `}<span class="connection-code-digits">${formatPairingCode(pairing_code, pairing_method)}</span>
            </span>
        `}
    `
}

export default class Connections extends Component {
    constructor(props) {
        super(props)
        this.state = { saved: window.CONNECTIONS || [], local: [], pickerOpen: null, draft: null, scanning: false, saving: false, error: '', scanStatus: '', scanError: '' }
        this.scan = this.scan.bind(this)
        this.save = this.save.bind(this)
        this.closeEditor = this.closeEditor.bind(this)
        this.editAddress = this.editAddress.bind(this)
        this.scanFromStage = () => this.scan()
        this.addFromStage = () => this.newDraft()
        this.saveFromStage = () => this.props.selected && this.newDraft(this.selectedDraft())
        this.onSavedConnections = this.onSavedConnections.bind(this)
    }

    componentDidMount() {
        window.mitty.on('resp_' + WsCommand.GET_CONNECTIONS, this.onSavedConnections)
        window.mitty.on('edit_connection_address', this.editAddress)
        window.mitty.on('scan_connections', this.scanFromStage)
        window.mitty.on('add_connection', this.addFromStage)
        window.mitty.on('save_selected_connection', this.saveFromStage)
        const { config } = this.props
        const matches = keys => this.state.saved.find(connection => keys.every(key => connection[key] === config[key]))
        const keys = Object.keys(config)
        const exact = matches(keys)
        // A code typed for one match is not saved with the connection, but the server remembers it
        const sameGame = !exact && matches(keys.filter(key => key !== 'pairing_code'))
        if (sameGame && usesPairingCode(config.pairing_method)) this.props.onSelect(sameGame, config.pairing_code)
        else if (this.state.saved.length) this.props.onSelect(exact || this.state.saved[0])
    }

    componentWillUnmount() {
        window.mitty.off('resp_' + WsCommand.GET_CONNECTIONS, this.onSavedConnections)
        window.mitty.off('edit_connection_address', this.editAddress)
        window.mitty.off('scan_connections', this.scanFromStage)
        window.mitty.off('add_connection', this.addFromStage)
        window.mitty.off('save_selected_connection', this.saveFromStage)
        this.scanRequest?.abort()
        this.saveRequest?.abort()
    }

    componentDidUpdate(prevProps, prevState) {
        const { saved, local, scanning } = this.state
        if (saved !== prevState.saved || local !== prevState.local || scanning !== prevState.scanning) {
            this.props.onGames?.({ scanning, count: saved.length + local.length })
        }
    }

    onSavedConnections(saved) {
        // A shared list update must not change the settings selected in this tab.
        this.setState({ saved })
    }

    // The selected connection as the editor must open it, with the code typed on the page
    selectedDraft() {
        const { selected, code } = this.props
        const connection = this.state.saved.find(item => item.id && item.id === selected.id) || {...selected, id: undefined}
        return usesPairingCode(connection.pairing_method) && code ? {...connection, pairing_code: code} : connection
    }

    editAddress() {
        if (this.props.selected) this.newDraft(this.selectedDraft(), 'ipAddr')
    }

    newDraft(connection = {}, focusId = 'connectionName') {
        if (this.state.saving) return
        this.setState({ draft: {
            ...this.props.config, ...connection, name: connection.name || '',
            host_ip_addr: isPrivateIPv4(window.location.hostname) ? window.location.hostname : (connection.host_ip_addr || this.props.config.host_ip_addr),
        }, error: '' }, () => {
            this.editorDialog.showModal()
            document.getElementById(focusId)?.focus()
        })
    }

    closeEditor() {
        if (this.state.saving) return
        this.editorDialog.close()
        this.setState({draft:null, error:''})
        if (document.activeElement === document.body) this.pickerButton?.focus()
    }

    changeDraft(key, value) {
        this.setState(state => {
            const draft = {...state.draft, [key]: value}
            if (value !== state.draft[key] && ['pairing_method', 'console_ip_addr'].includes(key)) delete draft.console_url
            return { draft }
        })
    }

    async save(event) {
        event.preventDefault()
        if (this.state.saving) return
        this.setState({ saving: true, error: '' })
        this.saveRequest = new AbortController()
        try {
            const response = await fetch('/connections', {
                method: 'POST', headers: {'Content-Type':'application/json'},
                body: JSON.stringify(this.state.draft), signal: this.saveRequest.signal,
            })
            const data = await response.json()
            if (!response.ok) throw new Error(data.error || 'Could not save this connection.')
            this.onSavedConnections(data.connections)
            // The code was just checked in the editor
            this.props.onSelect(data.connection, undefined, false)
            // Re-enable the opener before the dialog restores focus.
            this.setState({ saving: false }, this.closeEditor)
        } catch (error) {
            if (error.name !== 'AbortError') this.setState({ error: error.message })
        } finally {
            this.setState({ saving: false })
        }
    }

    async remove(connection) {
        if (this.state.saving) return
        if (!window.confirm(getMessages().delete_confirm({name: connectionName(connection)}))) return
        this.setState({ error: '' })
        try {
            const response = await fetch('/connections/' + encodeURIComponent(connection.id), {method:'DELETE'})
            const data = await response.json()
            if (!response.ok) throw new Error(data.error || 'Could not delete this connection.')
            this.onSavedConnections(data.connections)
            if (this.props.selected?.id === connection.id) {
                this.props.onSelect(null)
                this.setState({pickerOpen: true})
            }
            if (this.state.draft?.id === connection.id) this.setState({draft:null})
        } catch (error) {
            this.setState({ error: error.message })
        }
    }

    async scan(event) {
        if (this.state.scanning) return
        const restoreFocus = Boolean(event) && event.currentTarget === document.activeElement
        this.setState({ scanning: true, pickerOpen: true, local: [], error: '', scanError: '', scanStatus: 'scan_running' })
        this.scanRequest = new AbortController()
        try {
            const response = await fetch('/discovery', {signal:this.scanRequest.signal, cache:'no-store'})
            const data = await response.json()
            if (!response.ok) throw new Error(data.error || 'Could not scan the network.')
            const method = this.props.selected?.pairing_method || this.props.config.pairing_method
            const local = data.consoles.map(console => ({
                ...this.props.config, name: console.name.slice(0, 80),
                pairing_method: console.protocol === 'v1' ? PairingMethod.OLD :
                    (method === PairingMethod.JDMO ? PairingMethod.JDMO : PairingMethod.DEFAULT),
                console_ip_addr: console.console_ip_addr || '', pairing_code: console.pairing_code || '',
                ...(console.console_url ? {console_url:console.console_url} : {}),
                ...(console.console_urls ? {console_urls:console.console_urls} : {}),
                ...(console.title_id ? {title_id:console.title_id} : {}),
            }))
            this.setState({ local, scanStatus: local.length ? 'scan_found' : 'scan_empty' })
            if (local.length === 1 && !this.props.selected) {
                const keys = connectionKeys(local[0])
                this.props.onSelect(this.state.saved.find(item => keys.includes(connectionKey(item))) || local[0], undefined, false)
                this.setState({ pickerOpen: false, scanStatus: '' })
            }
        } catch (error) {
            if (error.name !== 'AbortError') this.setState({ scanStatus: '', scanError: error.message })
        } finally {
            this.setState({ scanning: false }, () => {
                if (restoreFocus && document.activeElement === document.body) {
                    (this.scanButton || this.setupScanButton)?.focus()
                }
            })
        }
    }

    renderPickerActions(isSetup = false) {
        const t = getMessages()
        const { scanning, saving } = this.state
        const scanButtonRef = isSetup ? element => this.setupScanButton = element : element => this.scanButton = element
        return html`
            <div class="connection-actions">
                <button type="button" class="button button-secondary" disabled=${scanning} aria-busy=${scanning}
                    ref=${scanButtonRef} onClick=${this.scan}>
                    <${ActionIcon} name=${scanning ? 'loading' : 'scan'} /><span>${scanning ? t.scanning : t.scan}</span>
                </button>
                <button type="button" class="button button-secondary" disabled=${saving} onClick=${() => this.newDraft()}>
                    <${ActionIcon} name="add" /><span>${isSetup ? t.add_manually : t.add_connection}</span>
                </button>
            </div>
        `
    }

    renderConnectionAction(connection, summary = false) {
        const t = getMessages()
        const isSaved = Boolean(connection.id)
        const name = connectionName(connection)
        const label = summary ? (isSaved ? t.edit_selected : t.save_selected) : (isSaved ? t.edit_named({name}) : t.save_named({name}))
        return html`
            <button type="button" class=${isSaved ? 'button icon-button' : 'button button-secondary'}
                disabled=${this.state.saving} aria-label=${label} title=${isSaved ? t.edit_connection : t.save_connection}
                onClick=${() => this.newDraft(connection)}>
                ${isSaved ? html`<${ActionIcon} name="edit" />` : t.save}
            </button>
        `
    }

    renderConnectionList(label, connections, localKeys) {
        if (!connections.length) return null
        const t = getMessages()
        return html`
            <ul class="connections-list" aria-label=${label}>
                ${connections.map(connection => {
                    const key = selectionKey(connection)
                    const selected = this.props.selected && selectionKey(this.props.selected) === key
                    const name = connectionName(connection)
                    return html`
                        <li key=${key} class=${selected ? 'selected' : ''}>
                            <button type="button" class="connection-choice" aria-current=${selected ? 'true' : undefined}
                                disabled=${this.state.saving} onClick=${() => {
                                    this.props.onSelect(connection)
                                    this.setState({pickerOpen: false, scanStatus: ''}, () => this.pickerButton?.focus())
                                }}>
                                <span class="choice-radio" aria-hidden="true"></span>
                                <span class="connection-choice-text">
                                    <strong>${name}</strong>
                                    ${connection.id && localKeys.has(connectionKey(connection)) && html`
                                        <span class="connection-source">${t.source_found}</span>
                                    `}
                                    <small class="connection-details">${connectionDetails(connection)}</small>
                                </span>
                            </button>
                            <div class="connection-actions">
                                ${this.renderConnectionAction(connection)}
                                ${connection.id && html`
                                    <button type="button" class="button icon-button icon-button-danger" disabled=${this.state.saving}
                                        aria-label=${t.delete_named({name})} title=${t.delete_connection}
                                        onClick=${() => this.remove(connection)}><${ActionIcon} name="delete" /></button>
                                `}
                            </div>
                        </li>
                    `
                })}
            </ul>
        `
    }

    renderEditor(draft) {
        const t = getMessages()
        const { saving, error } = this.state
        const addressField = pairingAddressField(draft.pairing_method)
        return html`
            <dialog class="dialog connection-dialog" aria-labelledby="connection-editor-title"
                ref=${element => this.editorDialog = element}
                onCancel=${event => { event.preventDefault(); this.closeEditor() }}>
                <div class="dialog-heading">
                    <h3 id="connection-editor-title">${draft.id ? t.edit_connection : t.add_connection}</h3>
                    <button type="button" class="button icon-button" disabled=${saving}
                        aria-label=${t.close_editor} title=${t.close} onClick=${this.closeEditor}>
                        <${ActionIcon} name="close" />
                    </button>
                </div>
                <form class="connection-editor" onSubmit=${this.save}>
                    <fieldset class="connection-editor-fields" disabled=${saving}>
                        <div class="field">
                            <label for="connectionName">${t.connection_name}</label>
                            <input id="connectionName" type="text" autocomplete="off" maxlength="80" value=${draft.name}
                                aria-describedby="connectionNameHint" onChange=${event => this.changeDraft('name', event.target.value)} />
                            <p class="hint" id="connectionNameHint">${t.connection_name_hint({name: gameName(draft.pairing_method)})}</p>
                        </div>
                        <${PairingMethodPicker} pairing_method=${draft.pairing_method} onChange=${value => this.changeDraft('pairing_method', value)} />
                        ${addressField && html`
                            <${IpAddressField} key=${addressField} ...${draft} onChange=${value => this.changeDraft(addressField, value)} />
                        `}
                        ${usesPairingCode(draft.pairing_method) && html`
                            <${PairingCodeField} ...${draft} onChange=${value => this.changeDraft('pairing_code', value)} />
                        `}
                        ${error && html`<p class="connection-error" role="alert">${serverText(error)}</p>`}
                        <div class="dialog-actions">
                            <button type="submit" class="button button-primary">${saving ? t.saving : draft.id ? t.save_changes : t.add_connection}</button>
                        </div>
                    </fieldset>
                </form>
            </dialog>
        `
    }

    render({ selected, code, setupInStage }, state) {
        const t = getMessages()
        const selectedSaved = selected?.id && state.saved.find(connection => connection.id === selected.id)
        const savedKeys = new Set(state.saved.map(connectionKey))
        const localKeys = new Set(state.local.flatMap(connectionKeys))
        const selectedSource = selectedSaved ? (localKeys.has(connectionKey(selected)) ? t.source_local : '') :
            selected?.id ? t.source_unsaved : t.source_local
        const unsaved = state.local.filter(connection => connection === selected || !connectionKeys(connection).some(key => savedKeys.has(key)))
        const hasConnections = state.saved.length > 0 || unsaved.length > 0
        const showSetup = !selected && !hasConnections
        const hasFoundGroup = Boolean(unsaved.length || state.scanStatus || state.scanError)
        const groupTitle = state.saved.length ? t.group_saved : hasFoundGroup ? t.group_found : ''
        const pickerOpen = state.pickerOpen ?? !selected
        const addressField = selected && pairingAddressField(selected.pairing_method)
        const foundGroup = hasFoundGroup && html`
            <section class="connection-found" aria-label=${t.group_found}>
                ${(state.saved.length > 0 || showSetup) && html`<h3 class="connection-group-title">${t.group_found}</h3>`}
                <p class="connection-status hint" role="status">${t[state.scanStatus]}</p>
                ${state.scanError && html`<p class="connection-error" role="alert">${serverText(state.scanError)}</p>`}
                ${this.renderConnectionList(t.group_found, unsaved, localKeys)}
                ${unsaved.some(connection => usesPairingCode(connection.pairing_method)) && html`
                    <p class="hint">${t.jdmo_note}</p>
                `}
            </section>
        `
        const hideEmptySetup = showSetup && setupInStage && !hasFoundGroup && !state.error
        if (hideEmptySetup) {
            return state.draft ? this.renderEditor(state.draft) : null
        }
        return html`
            <section class="setup-bar connections ${pickerOpen || showSetup ? 'is-open' : ''}" aria-labelledby="connections-title">
                <h2 id="connections-title" class="visually-hidden">${t.connections_title}</h2>
                ${showSetup ? html`
                    ${!setupInStage && html`
                        <div class="connection-setup">
                            <div class="connection-setup-copy">
                                <h3 class="section-title">${t.setup_title}</h3>
                                <p class="hint">${t.setup_hint}</p>
                            </div>
                            ${this.renderPickerActions(true)}
                        </div>
                    `}
                    ${foundGroup}
                ` : html`
                    <div class="connection-summary">
                        <button type="button" class="connection-toggle" aria-controls="connection-picker" aria-expanded=${pickerOpen}
                            disabled=${state.saving} ref=${element => this.pickerButton = element}
                            onClick=${() => this.setState({pickerOpen: !pickerOpen})}>
                            <span class="connection-summary-info">
                                <strong>${selected ? connectionName(selected) : t.choose_connection}</strong>
                                ${selected && html`
                                    ${selectedSource && html`<span class="connection-source">${selectedSource}</span>`}
                                    <span class="connection-details">${connectionDetails({...selected, pairing_code: code})}</span>
                                    ${addressField && !selected[addressField] && html`<span class="pill pill-warn">${t.needs_address}</span>`}
                                `}
                            </span>
                            <${ActionIcon} name="caret-down" />
                        </button>
                        ${selected && this.renderConnectionAction(this.selectedDraft(), true)}
                    </div>
                `}
                ${state.error && !state.draft && html`<p class="connection-error" role="alert">${serverText(state.error)}</p>`}
                <div id="connection-picker" class="connection-picker" hidden=${!pickerOpen || showSetup}>
                    ${!showSetup && html`
                        <div class="connection-picker-toolbar">
                            ${groupTitle && html`<h3 class="connection-group-title">${groupTitle}</h3>`}
                            ${this.renderPickerActions()}
                        </div>
                        <div class="connection-picker-list">
                            ${!hasConnections && !hasFoundGroup && html`<p class="hint">${t.no_connections}</p>`}
                            ${this.renderConnectionList(t.group_saved, state.saved, localKeys)}
                            ${foundGroup}
                        </div>
                    `}
                </div>
                ${state.draft && this.renderEditor(state.draft)}
            </section>
        `
    }
}
