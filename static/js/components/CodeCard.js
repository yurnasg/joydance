import { Component } from '/js/preact.module.js';
import { html } from '/js/utils.js';
import { PairingMethod, isValidPairingCode, pairingCodeCharacters, pairingCodeRule } from '/js/consts.js';
import { getMessages } from '/js/i18n.js';
import { CheckIcon } from '/js/components/Art.js';

// Quick entry for the code of the selected connection: the game shows a new one every time
export default class CodeCard extends Component {
    constructor(props) {
        super(props)
        this.state = { isFocused: false }
        this.onInput = this.onInput.bind(this)
    }

    onInput(event) {
        const rule = pairingCodeRule(this.props.method)
        const characters = new RegExp(pairingCodeCharacters(rule), 'u')
        let value = rule.uppercase ? event.target.value.toUpperCase() : event.target.value
        value = Array.from(value).filter(character => characters.test(character)).slice(0, rule.max_length).join('')
        event.target.value = value
        this.props.onInput(value)
    }

    renderSlots(value, length, isFocused) {
        const digits = Array.from(value)
        const activeIndex = Math.min(digits.length, length - 1)
        const half = length / 2
        return html`
            <div class="code-slots" aria-hidden="true">
                ${[0, 1].map(group => html`
                    <div key=${group} class="code-group" style=${`--slots: ${half}`}>
                        ${Array.from({ length: half }, (_, position) => {
                            const index = group * half + position
                            const digit = digits[index] || ''
                            const isActive = isFocused && index === activeIndex
                            return html`
                                <span key=${index} class="code-slot ${digit ? 'is-filled' : ''} ${isActive ? 'is-active' : ''}">
                                    ${digit || html`<span class="code-placeholder-dot"></span>`}
                                </span>
                            `
                        })}
                    </div>
                `)}
            </div>
        `
    }

    // Typing must replace the code of an earlier match
    selectOld(event) {
        if (this.props.isOld) event.target.select()
    }

    render({ method, value, error, isOld, inStage }, { isFocused }) {
        const t = getMessages()
        const rule = pairingCodeRule(method)
        const isRoom = method === PairingMethod.JDNOW
        const suffix = method === PairingMethod.JD23 ? '_jd23' : isRoom ? '_jdnow' : ''
        const isReady = isValidPairingCode(value, method) && !isOld
        const note = error === 'refused' ? t.code_refused : error ? t['code_error' + suffix]
            : isOld && value ? (isRoom ? t.code_old_jdnow : t.code_old) : t['code_hint' + suffix]
        return html`
            <section class=${inStage ? 'code-card' : 'card code-card'} aria-labelledby="code-title">
                <div class="code-header">
                    <div>
                        <label id="code-title" class="section-title" for="tvCode">${isRoom ? t.code_title_jdnow : t.code_title}</label>
                        <p id="tvCode-note" class=${error ? 'field-error' : 'hint'}>${note}</p>
                    </div>
                    ${isReady && !error && html`
                        <span class="pill pill-ok"><${CheckIcon} /><span>${isRoom ? t.code_ready_jdnow : t.code_ready}</span></span>
                    `}
                </div>

                <div class="code-control ${isRoom ? 'is-room' : ''} ${rule.uppercase ? 'is-alphanumeric' : ''} ${isFocused ? 'is-focused' : ''} ${error ? 'has-error' : ''} ${isReady && !error ? 'is-ready' : ''}">
                    ${!isRoom && this.renderSlots(value, rule.max_length, isFocused)}
                    <input
                        id="tvCode"
                        class=${isRoom ? 'room-input' : 'code-native-input'}
                        type="text"
                        inputmode=${rule.uppercase ? 'text' : 'numeric'}
                        autocomplete=${isRoom ? 'off' : 'one-time-code'}
                        autocapitalize="characters"
                        spellcheck="false"
                        placeholder=${isRoom ? '34017' : undefined}
                        maxlength=${rule.max_length + 8}
                        aria-label=${isRoom ? undefined : t['code_aria' + suffix]}
                        aria-invalid=${error ? 'true' : 'false'}
                        aria-describedby="tvCode-note"
                        value=${value}
                        onFocus=${event => { this.setState({ isFocused: true }); this.selectOld(event) }}
                        onClick=${event => this.selectOld(event)}
                        onBlur=${() => this.setState({ isFocused: false })}
                        onInput=${this.onInput}
                    />
                </div>
            </section>
        `
    }
}
