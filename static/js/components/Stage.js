import { Component } from '/js/preact.module.js';
import { html } from '/js/utils.js';
import { PairingMethod, WsCommand, usesPairingCode } from '/js/consts.js';
import { getMessages, serverText } from '/js/i18n.js';
import { PairingState, controllerName, describeController, nextStep } from '/js/status.js';
import { AlertIcon, CheckIcon } from '/js/components/Art.js';
import ActionIcon from '/js/components/ActionIcon.js';
import CodeCard from '/js/components/CodeCard.js';

const MAX_CONTROLLERS = 6

// Always shows the next thing to do as a compact action strip.
export default class Stage extends Component {
    constructor(props) {
        super(props)
        this.state = { isRefreshing: false }
        this.hadFocus = false
        this.onFocus = event => { this.hadFocus = Boolean(this.element?.contains(event.target)) }
        this.refresh = this.refresh.bind(this)
        this.finishRefresh = this.finishRefresh.bind(this)
    }

    componentDidMount() {
        document.addEventListener('focusin', this.onFocus)
        window.mitty.on('ws_disconnected', this.finishRefresh)
        window.mitty.on('resp_' + WsCommand.GET_CONTROLLER_LIST, this.finishRefresh)
    }

    componentWillUnmount() {
        document.removeEventListener('focusin', this.onFocus)
        window.mitty.off('ws_disconnected', this.finishRefresh)
        window.mitty.off('resp_' + WsCommand.GET_CONTROLLER_LIST, this.finishRefresh)
    }

    componentDidUpdate() {
        const isNewStep = this.step !== this.lastStep
        this.lastStep = this.step
        // The button of the previous step is gone: continue from the title of the new one
        if (isNewStep && this.hadFocus && document.activeElement === document.body) this.title.focus()
    }

    refresh() {
        this.setState({ isRefreshing: true })
        window.mitty.emit('req_' + WsCommand.GET_CONTROLLER_LIST)
    }

    finishRefresh() {
        this.setState({ isRefreshing: false })
    }

    renderSave() {
        const { connection } = this.props
        return connection && !connection.id && html`
            <button type="button" class="button-link" onClick=${() => window.mitty.emit('save_selected_connection')}>${getMessages().stage_save}</button>
        `
    }

    renderIcon(stepId) {
        if (stepId === 'connected') {
            return html`<span class="stage-icon stage-icon-ok" aria-hidden="true"><${CheckIcon} /></span>`
        }
        if (stepId === 'error' || stepId === 'offline') {
            return html`<span class="stage-icon stage-icon-error" aria-hidden="true"><${AlertIcon} /></span>`
        }
        if (stepId === 'lost') {
            return html`<span class="stage-icon stage-icon-warn" aria-hidden="true"><${AlertIcon} /></span>`
        }
        if (stepId === 'progress' || stepId === 'loading') {
            return html`<span class="status-spinner" aria-hidden="true"></span>`
        }
        return null
    }

    renderConnect(targets, label) {
        const { connection, code, codeError, codeIsOld, onCode } = this.props
        const method = connection?.pairing_method
        return html`
            <form class="stage-form" key="connect" novalidate onSubmit=${event => {
                event.preventDefault()
                if (label) window.mitty.emit('connect_controllers', targets.map(item => item.serial))
            }}>
                ${usesPairingCode(method) && html`
                    <${CodeCard} inStage method=${method} value=${code} error=${codeError} isOld=${codeIsOld} onInput=${onCode} />
                `}
                ${label && html`
                    <div class="stage-form-row">
                        <button type="submit" class="button button-primary">${label}</button>
                        ${this.renderSave()}
                    </div>
                `}
            </form>
        `
    }

    // Returns { title, text, actions, meta, inline }
    content(step) {
        const t = getMessages()
        const { controllers, connection, games } = this.props
        const method = connection?.pairing_method
        const nameOf = controller => controllerName(controller, controllers)

        switch (step.id) {
            case 'offline':
                return { title: t.stage_offline, text: t.stage_offline_text }
            case 'loading':
                return { title: t.searching }
            case 'no_controllers':
                return {
                    title: t.stage_no_controllers,
                    actions: html`
                        <ol class="stage-steps">${t.empty_steps.map((item, i) => html`<li key=${i}>${item}</li>`)}</ol>
                        <button type="button" key="refresh" class="button button-primary btn-refresh" aria-label=${t.refresh_aria}
                            disabled=${this.state.isRefreshing} aria-busy=${this.state.isRefreshing} onClick=${this.refresh}>
                            <${ActionIcon} name=${this.state.isRefreshing ? 'loading' : 'refresh'} />
                            <span>${this.state.isRefreshing ? t.refreshing : t.empty_cta}</span>
                        </button>
                    `,
                }
            case 'lost':
                return { title: t.stage_lost({name: nameOf(step.controller)}), text: t.stage_lost_text }
            case 'connected':
                return {
                    title: t.stage_connected,
                    text: t.stage_connected_text,
                    meta: (step.pending.length > 0 || (connection && !connection.id)) && html`
                        ${step.pending.length > 0 && html`<p class="stage-text">${t.stage_pending({count: step.pending.length})}</p>`}
                        ${this.renderSave()}
                    `,
                }
            case 'progress':
                return {
                    title: describeController(step.controller).text,
                    text: method === PairingMethod.JDNOW ? t.game_tip_jdnow : t.stage_progress_text,
                }
            case 'choose_game':
                return {
                    title: t.stage_choose_game,
                    text: games.count > 0 ? t.stage_choose_listed : t.stage_choose_text,
                    inline: true,
                    actions: html`
                        <button type="button" key="scan" class="button button-primary" disabled=${games.scanning} aria-busy=${games.scanning}
                            onClick=${() => window.mitty.emit('scan_connections')}>
                            <${ActionIcon} name=${games.scanning ? 'loading' : 'scan'} />
                            <span>${games.scanning ? t.scanning : t.stage_scan}</span>
                        </button>
                        <button type="button" key="add" class="button button-secondary" onClick=${() => window.mitty.emit('add_connection')}>${t.add_manually}</button>
                    `,
                    meta: html`<p class="hint">${t.stage_choose_note}</p>`,
                }
            case 'error': {
                const { text, detail, help, retrying, checkNetwork } = describeController(step.controller)
                const failed = step.failed
                // The code field explains a refused code
                const isCode = step.controller.state === PairingState.ERROR_INVALID_PAIRING_CODE && usesPairingCode(method)
                return {
                    title: text,
                    text: isCode ? null : help,
                    actions: html`
                        ${detail && html`<p class="stage-text">${serverText(detail)}</p>`}
                        ${retrying && html`<p class="stage-text">${retrying}</p>`}
                        ${failed.length > 0 && this.renderConnect(failed, t.retry)}
                        ${checkNetwork && this.props.canEditAddress && html`
                            <button type="button" key="network" class="button-link" onClick=${() => window.mitty.emit('edit_connection_address')}>${t.check_network_action}</button>
                        `}
                    `,
                }
            }
            default: {
                const { ready } = step
                // JD23+ accepts one controller per computer, so the choice stays in the list
                const mustChoose = method === PairingMethod.JD23 && ready.length > 1
                const count = Math.min(ready.length, MAX_CONTROLLERS)
                const hasCode = usesPairingCode(method)
                const title = method === PairingMethod.JDNOW ? t.stage_room : hasCode ? t.stage_code : t.stage_ready
                const text = mustChoose ? t.stage_one_controller : hasCode ? null : t.stage_ready_text
                const label = !mustChoose && t.connect_count({count})
                const saveLink = this.renderSave()
                const singleHint = ready.length > 1 && !mustChoose && html`<p class="hint">${t.stage_single_hint}</p>`
                if (!hasCode && !mustChoose) {
                    return {
                        title,
                        text,
                        inline: true,
                        actions: label && html`
                            <form key="connect" novalidate onSubmit=${event => {
                                event.preventDefault()
                                window.mitty.emit('connect_controllers', ready.slice(0, MAX_CONTROLLERS).map(item => item.serial))
                            }}>
                                <button type="submit" class="button button-primary">${label}</button>
                            </form>
                        `,
                        meta: (singleHint || saveLink) && html`${singleHint}${saveLink}`,
                    }
                }
                return {
                    title,
                    text,
                    actions: html`
                        ${this.renderConnect(ready.slice(0, MAX_CONTROLLERS), label)}
                        ${mustChoose && saveLink}
                    `,
                    meta: !mustChoose && singleHint,
                }
            }
        }
    }

    render({ controllers, connection, loaded, offline }) {
        const step = nextStep({ controllers, connection, loaded, offline })
        this.step = step.id
        const { title, text, actions, meta, inline = false } = this.content(step)
        const icon = this.renderIcon(step.id)
        return html`
            <section class="card stage is-${step.id} ${inline ? 'has-inline-actions' : ''}" aria-labelledby="stage-title" ref=${element => this.element = element}>
                <div class="stage-copy">
                    <div class="stage-heading">
                        ${icon}
                        <h2 id="stage-title" tabindex="-1" ref=${element => this.title = element}>${title}</h2>
                    </div>
                    ${text && html`<p class="stage-text">${text}</p>`}
                </div>
                ${actions && html`<div class="stage-actions" key=${step.id}>${actions}</div>`}
                ${meta && html`<div class="stage-meta">${meta}</div>`}
            </section>
        `
    }
}
