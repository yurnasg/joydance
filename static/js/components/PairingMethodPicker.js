import { Component } from '/js/preact.module.js';
import { html } from '/js/utils.js';
import { PairingMethod } from '/js/consts.js';
import { getMessages } from '/js/i18n.js';

const isNewGame = method => method === PairingMethod.DEFAULT || method === PairingMethod.FAST

const choice = ({ name, value, checked, title, hint, onSelect }) => html`
    <label key=${value} class="choice ${checked ? 'is-checked' : ''}">
        <input type="radio" name=${name} value=${value} checked=${checked} onChange=${() => onSelect(value)} />
        <span class="choice-radio" aria-hidden="true"></span>
        <span class="choice-text">
            <span class="choice-title">${title}</span>
            <span class="hint">${hint}</span>
        </span>
    </label>
`

export default class PairingMethodPicker extends Component {
    constructor(props) {
        super(props)
        // Mode to go back to when "2020 to 2022" is selected again
        this.newGameMethod = isNewGame(props.pairing_method) ? props.pairing_method : PairingMethod.DEFAULT
        this.selectGame = this.selectGame.bind(this)
        this.selectMethod = this.selectMethod.bind(this)
    }

    selectGame(value) {
        this.props.onChange(isNewGame(value) ? this.newGameMethod : value)
    }

    selectMethod(value) {
        this.newGameMethod = value
        this.props.onChange(value)
    }

    render({ pairing_method }) {
        const t = getMessages()
        const game = isNewGame(pairing_method) ? PairingMethod.DEFAULT : pairing_method
        const games = [
            [PairingMethod.JD23, t.game_jd23, t.game_jd23_hint],
            [PairingMethod.DEFAULT, t.game_new, t.game_new_hint],
            [PairingMethod.OLD, t.game_old, t.game_old_hint],
            [PairingMethod.JDNOW, t.game_jdnow, t.game_jdnow_hint],
            [PairingMethod.JDMO, t.game_jdmo, t.game_jdmo_hint],
        ]
        const methods = [
            [PairingMethod.DEFAULT, t.method_default, t.method_default_hint],
            [PairingMethod.FAST, t.method_fast, t.method_fast_hint],
        ]
        return html`
            <div class="pairing-method">
                <fieldset>
                    <legend>${t.game_title}</legend>
                    <div class="choices choices-grid">
                        ${games.map(([value, title, hint]) => choice({
                            name: 'game', value, checked: value === game, title, hint, onSelect: this.selectGame,
                        }))}
                    </div>
                </fieldset>
                ${isNewGame(pairing_method) && html`
                    <fieldset>
                        <legend>${t.pairing_title}</legend>
                        <div class="choices choices-grid">
                            ${methods.map(([value, title, hint]) => choice({
                                name: 'method', value, checked: value === pairing_method, title, hint, onSelect: this.selectMethod,
                            }))}
                        </div>
                    </fieldset>
                `}
            </div>
        `
    }
}
