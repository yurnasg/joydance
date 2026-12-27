import { Component } from '/js/preact.module.js';
import { html } from '/js/utils.js';
import { WsCommand } from '/js/consts.js';
import { getLanguage, getMessages, serverText } from '/js/i18n.js';
import ButtonIcon from '/js/components/ButtonIcon.js';
import ControllerDiagram from '/js/components/ControllerDiagram.js';

// The order of the functions on the page
const GROUPS = {main: ['confirm', 'back', 'pause'], browse: ['left', 'right', 'up', 'down', 'extra'], shortcuts: ['favorite', 'search', 'next', 'previous']}

const DIRECTIONS = ['left', 'right', 'up', 'down']
const ROUND_BUTTONS = {
    joycon_left: ['left', 'right', 'up', 'down'], joycon_right: ['y', 'a', 'x', 'b'], pro_controller: ['left', 'right', 'up', 'down'],
}
const TOP_BUTTONS = {joycon_left: ['zl', 'l'], joycon_right: ['zr', 'r'], pro_controller: ['zr', 'r']}
const FREE_BUTTONS = {
    joycon_left: ['left_sr', 'left_sl', 'capture'], joycon_right: ['right_sr', 'right_sl', 'home'], pro_controller: ['capture', 'home'],
}
const hasDirections = assigned => DIRECTIONS.some(item => assigned[item])
const sameButtons = (a, b) => Object.keys(a).every(item => a[item] === b[item])

// The round buttons browse. Confirm and Back move to the top, and the rest to the buttons left.
function browseWithButtons(assigned, type) {
    const result = {...assigned}, moved = []
    const take = (item, button) => {
        const other = Object.keys(result).find(name => result[name] === button)
        if (other && other !== item) {
            result[other] = null
            moved.push(other)
        }
        result[item] = button
    }
    DIRECTIONS.forEach((item, i) => take(item, ROUND_BUTTONS[type][i]))
    ;['confirm', 'back'].forEach((item, i) => result[item] || take(item, TOP_BUTTONS[type][i]))
    for (const item of ['favorite', 'search', 'next', 'previous', ...moved]) {
        const free = FREE_BUTTONS[type].find(button => !Object.values(result).includes(button))
        if (moved.includes(item) && !result[item] && free) result[item] = free
    }
    return result
}

// The server only needs what differs from the defaults.
export const changedButtons = (assigned, defaults, stick = true) => ({
    ...(stick ? {} : {stick: false}),
    ...Object.fromEntries(Object.entries(assigned).filter(([action, button]) => defaults[action] !== button)),
})

function actionName(action) {
    const [name, number] = action.split('_')
    return getMessages()['action_' + name] + (number ? ` (${number})` : '')
}

function buttonName(button, type) {
    const t = getMessages()
    if (!button) return t.button_none
    if (button.startsWith('stick_')) {
        if (type !== 'pro_controller') return t.button_stick
        return button === 'stick_l_btn' ? t.button_stick_left : t.button_stick_right
    }
    // Arrows and signs have a name. The others are what is written on them: "left_sl" is SL.
    return t['button_' + button] || button.split('_').at(-1).toUpperCase()
}

// Layout files have one text, or one for each language.
const localized = text => typeof text === 'string' ? text : text[getLanguage()] || text.en

// The icon of a button, or a text when there is none. The name goes to screen readers, unless the parent has it.
const buttonIcon = (button, label) => button ? html`<${ButtonIcon} button=${button} press label=${label} />` : getMessages().button_none

export default class ButtonLayout extends Component {
    constructor(props) {
        super(props)
        // feedback is a function, so that it follows the page language
        this.state = {action: null, feedback: null, hovered: null, selected: null, customPicked: false}
        this.onCaptured = this.onCaptured.bind(this)
        this.onDisconnected = this.onDisconnected.bind(this)
    }

    componentDidMount() {
        window.mitty.on('resp_' + WsCommand.CAPTURE_BUTTON, this.onCaptured)
        window.mitty.on('ws_disconnected', this.onDisconnected)
    }

    componentWillUnmount() {
        this.stop()
        window.mitty.off('resp_' + WsCommand.CAPTURE_BUTTON, this.onCaptured)
        window.mitty.off('ws_disconnected', this.onDisconnected)
    }

    start(action) {
        this.setState({action, feedback: null})
        this.props.onCapture(true)
        window.mitty.emit('req_' + WsCommand.CAPTURE_BUTTON, {controller_serial: this.props.serial, enabled: true})
    }

    stop() {
        if (this.menu?.matches(':popover-open')) this.menu.hidePopover()
        if (!this.state.action) return
        this.finish(null)
        window.mitty.emit('req_' + WsCommand.CAPTURE_BUTTON, {controller_serial: this.props.serial, enabled: false})
    }

    finish(feedback) {
        this.setState({action: null, feedback})
        this.props.onCapture(false)
    }

    onDisconnected() {
        if (this.state.action) this.finish(() => getMessages().buttons_lost)
    }

    onCaptured({controller_serial, button, error}) {
        const { action } = this.state
        const { serial } = this.props
        if (controller_serial !== serial || !action) return
        if (error) return this.finish(() => serverText(error))
        if (!button) return this.finish(() => getMessages().buttons_timeout)
        this.finish(this.assign(action, button))
    }

    actionOf(button) {
        return Object.keys(this.props.assigned).find(action => this.props.assigned[action] === button)
    }

    // Returns the message to show
    assign(action, button) {
        const { assigned, controller: { controller_type: type } } = this.props
        const other = button && this.actionOf(button)
        if (other === action) return null
        const oldButton = assigned[action]
        // A button in use trades places with the old one, if there was any.
        this.props.onChange({...assigned, [action]: button, ...(other ? {[other]: oldButton} : {})}, this.props.stick)
        if (!button) return () => getMessages().buttons_cleared({action: actionName(action)})
        if (other && !oldButton) return () => getMessages().buttons_taken({action: actionName(action), button: buttonName(button, type), other: actionName(other)})
        return () => other
            ? getMessages().buttons_swapped({action: actionName(action), button: buttonName(button, type), other: actionName(other), otherButton: buttonName(oldButton, type)})
            : getMessages().buttons_set({action: actionName(action), button: buttonName(button, type)})
    }

    openMenu(button, element) {
        this.menuButton = element
        this.setState({selected: button, hovered: null}, () => {
            const menu = this.menu
            if (!menu.matches(':popover-open')) menu.showPopover()
            // Beside the button, always inside the window
            const spot = element.getBoundingClientRect(), box = menu.getBoundingClientRect(), gap = 8
            const right = spot.right + gap + box.width <= innerWidth
            const left = right ? spot.right + gap : spot.left - gap - box.width >= 0 ? spot.left - gap - box.width : (innerWidth - box.width) / 2
            const top = Math.min(spot.top - 20, innerHeight - box.height - gap)
            Object.assign(menu.style, {left: `${Math.max(gap, left)}px`, top: `${Math.max(gap, top)}px`})
            menu.querySelector('[aria-pressed="true"], button')?.focus()
        })
    }

    choose(action) {
        const { selected } = this.state
        this.menu.hidePopover()
        this.menuButton.focus()
        const current = this.actionOf(selected)
        this.setState({feedback: action ? this.assign(action, selected) : current ? this.assign(current, null) : null})
    }

    layouts() {
        const { controller, defaults } = this.props
        return (window.BUTTON_LAYOUTS || []).filter(layout => layout.buttons[controller.controller_type])
            .map(layout => {
                const { stick = true, ...buttons } = layout.buttons[controller.controller_type]
                return {...layout, stick, assigned: {...defaults, ...buttons}}
            })
    }

    pickLayout(id, layouts) {
        const { assigned, defaults, stick, onChange } = this.props
        const isCustom = id === 'custom'
        // Back to the last custom buttons, or a copy of the current ones to change
        const layout = isCustom ? this.lastCustom || {assigned, stick} : layouts.find(item => item.id === id) || {assigned: defaults, stick: true}
        onChange({...layout.assigned}, layout.stick)
        this.setState({customPicked: isCustom, feedback: () => {
            const t = getMessages()
            if (isCustom) return t.layout_custom_picked
            return t.layout_picked({name: layout.name ? localized(layout.name) : t.layout_default})
        }})
    }

    setMode(mode) {
        const { assigned, defaults, controller: { controller_type: type }, onChange } = this.props
        let next = assigned
        if (mode === 'stick') {
            next = sameButtons(assigned, browseWithButtons(defaults, type)) && !hasDirections(defaults) ? defaults
                : {...assigned, ...Object.fromEntries(DIRECTIONS.map(item => [item, null]))}
        } else if (!hasDirections(assigned)) next = browseWithButtons(assigned, type)
        onChange({...next}, mode !== 'buttons')
        this.setState({feedback: () => getMessages()['mode_picked_' + mode]})
    }

    exportLayout() {
        const { controller, assigned, defaults, stick } = this.props
        const layout = {name: getMessages().layout_mine, description: getMessages().layout_mine_hint, buttons: {[controller.controller_type]: changedButtons(assigned, defaults, stick)}}
        const url = URL.createObjectURL(new Blob([JSON.stringify(layout, null, 4) + '\n'], {type: 'application/json'}))
        Object.assign(document.createElement('a'), {href: url, download: 'my-layout.json'}).click()
        setTimeout(() => URL.revokeObjectURL(url), 1000)
    }

    render({ serial, controller, name, assigned, defaults, stick, onChange }, { action, feedback, hovered, selected, customPicked }) {
        const t = getMessages()
        const type = controller.controller_type
        const isDefault = Object.keys(changedButtons(assigned, defaults, stick)).length === 0
        const layouts = this.layouts()
        const current = layouts.find(layout => layout.stick === stick && sameButtons(layout.assigned, assigned))
        const isCustom = !isDefault && !current
        if (isCustom) this.lastCustom = {assigned, stick}
        const picked = isCustom || customPicked ? 'custom' : isDefault ? 'default' : current.id
        const mode = !stick ? 'buttons' : hasDirections(assigned) ? 'both' : 'stick'
        const functionName = button => this.actionOf(button) ? actionName(this.actionOf(button)) : t.action_none
        const hint = item => t['hint_' + item?.split('_')[0]]
        const groups = Object.entries(GROUPS).map(([group, names]) =>
            [t['buttons_group_' + group], names.flatMap(name => Object.keys(defaults).filter(item => item.split('_')[0] === name))])
        const missing = ['confirm', 'back', ...(stick ? [] : DIRECTIONS)].filter(item => !assigned[item])
        const select = `button-layout-${serial}`
        const activeTip = hovered && !selected ? {title: functionName(hovered), text: hint(this.actionOf(hovered))} : null
        return html`
            <section class="button-layout" aria-labelledby=${`buttons-title-${serial}`}>
                <h4 id=${`buttons-title-${serial}`}>${t.buttons_title}</h4>
                <p class="controller-setting-description">${t.buttons_hint}</p>
                <div class="button-layout-controls">
                    <div class="button-layout-preset">
                        <div class="field">
                            <label for=${select}>${t.layout_label}</label>
                            <select id=${select} disabled=${Boolean(action)} value=${picked}
                                onChange=${event => this.pickLayout(event.target.value, layouts)}>
                                <option value="default">${t.layout_default}</option>
                                ${layouts.map(layout => html`<option key=${layout.id} value=${layout.id}>${localized(layout.name)}</option>`)}
                                <option value="custom">${t.layout_custom}</option>
                            </select>
                        </div>
                        <p class="controller-setting-description">${picked === 'custom' ? t.layout_custom_hint
                            : picked === 'default' ? t.layout_default_hint : localized(current.description)}
                            ${picked === current?.id && current.author && ` ${t.layout_author({author: localized(current.author)})}`}</p>
                        ${isCustom && html`
                            <button type="button" class="button-link" disabled=${Boolean(action)} onClick=${() => this.exportLayout()}>${t.layout_export}</button>`}
                    </div>
                    <fieldset class="navigation-mode" disabled=${Boolean(action)}>
                        <legend>${t.mode_title}</legend>
                        <div>${['stick', 'both', 'buttons'].map(item => html`
                            <label key=${item}>
                                <input type="radio" name=${`navigation-${serial}`} value=${item} checked=${mode === item} onChange=${() => this.setMode(item)} />
                                <span>${t['mode_' + item]}</span>
                            </label>
                        `)}</div>
                        <p class="controller-setting-description">${t['mode_hint_' + mode]}</p>
                    </fieldset>
                </div>
                <div class=${'button-layout-editor' + (type === 'pro_controller' ? ' is-pro' : '')}>
                    <div class="button-layout-drawing">
                        <${ControllerDiagram} controller=${controller} label=${t.diagram_label({name})} disabled=${Boolean(action)}
                            selected=${selected} custom=${Object.keys(changedButtons(assigned, defaults)).map(item => assigned[item])}
                            used=${Object.values(assigned)}
                            describe=${button => t.diagram_button({button: buttonName(button, type), action: functionName(button)})}
                            onHover=${hovered => this.setState({hovered})} onSelect=${(button, element) => this.openMenu(button, element)} />
                        <div class="diagram-inspector" aria-hidden="true">
                            ${activeTip
                                ? html`<strong>${activeTip.title}</strong>${activeTip.text && html`<span>${activeTip.text}</span>`}`
                                : html`<span class="diagram-inspector-idle">${t.diagram_hover_hint}</span>`}
                        </div>
                        <ul class="button-layout-legend">
                            <li><i></i>${t.legend_used}</li>
                            <li><i class="is-custom"></i>${t.legend_custom}</li>
                            <li><i class="is-free"></i>${t.legend_free}</li>
                        </ul>
                    </div>
                    <div class="button-layout-functions">${groups.map(([title, items]) => html`
                        <h5>${title}</h5>
                        <ul class="button-layout-list">${items.filter(item => mode !== 'stick' || !DIRECTIONS.includes(item)).map(item => html`
                            <li key=${item}>
                                <span title=${hint(item) || undefined}>${actionName(item)}</span>
                                <button type="button" data-action=${item} disabled=${Boolean(action) && action !== item}
                                    class=${'button-layout-key' + (action === item ? ' is-capturing' : assigned[item] !== defaults[item] ? ' is-custom' : '')
                                        + (assigned[item] ? '' : ' is-free')}
                                    aria-label=${action === item ? t.buttons_waiting({action: actionName(item)}) : t.buttons_change({action: actionName(item), button: buttonName(assigned[item], type)})}
                                    onClick=${() => action ? this.stop() : this.start(item)}>
                                    ${action === item ? t.buttons_press : buttonIcon(assigned[item])}
                                </button>
                            </li>
                        `)}</ul>
                    `)}</div>
                </div>
                ${missing.length > 0 && html`<p class="button-layout-warning" role="alert">${t.buttons_missing({actions: missing.map(actionName)})}</p>`}
                <p class="button-layout-status" role="status">${action ? t.buttons_waiting({action: actionName(action)}) : feedback?.()}
                    ${action && html`<button type="button" class="button-link" onClick=${() => this.stop()}>${t.buttons_cancel}</button>`}</p>
                <div popover="auto" class="button-menu" role="dialog" aria-labelledby=${`button-menu-${serial}`}
                    ref=${element => this.menu = element}
                    onToggle=${event => event.newState === 'closed' && this.setState({selected: null})}>
                    ${selected && html`
                        <h5 id=${`button-menu-${serial}`}>${t.menu_title({button: buttonName(selected, type)})}</h5>
                        ${groups.flatMap(([, items]) => items).map(item => html`
                            <button type="button" key=${item} data-choice=${item} aria-pressed=${assigned[item] === selected}
                                onClick=${() => this.choose(item)}>
                                <span>${actionName(item)}${hint(item) && html`<small>${hint(item)}</small>`}</span>
                                ${assigned[item] !== selected && html`<kbd>${buttonIcon(assigned[item], buttonName(assigned[item], type))}</kbd>`}
                            </button>
                        `)}
                        <button type="button" data-choice="" aria-pressed=${!this.actionOf(selected)}
                            onClick=${() => this.choose(null)}><span>${t.action_none}</span></button>
                    `}
                </div>
            </section>
        `
    }
}
