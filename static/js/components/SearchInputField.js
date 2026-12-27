import { Component } from '/js/preact.module.js';
import { html } from '/js/utils.js';
import { WsCommand } from '/js/consts.js';
import { getMessages } from '/js/i18n.js';
import { controllerName } from '/js/status.js';

export default class SearchInputField extends Component {
    constructor(props) {
        super(props)
        this.state = {
            text: '',
            controllerSerial: null,
            isPassword: false
        }

        this.handleInput = this.handleInput.bind(this)
        this.handleSubmit = this.handleSubmit.bind(this)

        // Listen for keyboard show/hide events from server
        window.mitty.on('show_search', ({serial, isPassword = false}) => this.setState({
            controllerSerial: serial, text: '', isPassword
        }, () => this.input?.focus()))
        window.mitty.on('hide_search', ({serial}) => this.setState(state => (
            state.controllerSerial === serial ? {controllerSerial: null, text: '', isPassword: false} : null
        )))
    }

    handleInput(e) {
        const text = e.target.value
        this.setState({text})
    }

    handleSubmit(e) {
        e.preventDefault()
        if (!this.state.controllerSerial) return
        window.mitty.emit('req_' + WsCommand.SEARCH_INPUT, {
            text: this.state.text,
            controller_serial: this.state.controllerSerial
        })
        this.setState({text: ''})
    }

    render({ controllers = [] }, state) {
        if (!state.controllerSerial) return null

        const t = getMessages()
        const controller = controllers.find(item => item.serial === state.controllerSerial)
        return html`
            <section class="card search-overlay" aria-labelledby="game-keyboard-title">
                <h2 id="game-keyboard-title" class="section-title">${t.keyboard_title}</h2>
                ${controller && html`<p id="game-keyboard-hint" class="hint">${t.keyboard_hint({name: controllerName(controller, controllers)})}</p>`}
                <form class="inline-form" onSubmit=${this.handleSubmit}>
                    <div class="field">
                        <label for="gameKeyboard">${state.isPassword ? t.keyboard_password : t.keyboard_label}</label>
                        <input
                            id="gameKeyboard"
                            type=${state.isPassword ? 'password' : 'text'}
                            autocomplete="off"
                            aria-describedby=${controller ? 'game-keyboard-hint' : undefined}
                            value=${state.text}
                            ref=${element => this.input = element}
                            onInput=${this.handleInput}
                        />
                    </div>
                    <button type="submit" class="button button-primary">${t.keyboard_send}</button>
                </form>
            </section>
        `
    }
}
