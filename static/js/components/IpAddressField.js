import { Component } from '/js/preact.module.js';
import { html, localizeInvalid } from '/js/utils.js';
import { IpAddressRegex, PairingMethod, isPrivateIPv4, pairingAddressField, usesHostAddress } from '/js/consts.js';
import { getMessages } from '/js/i18n.js';

export default class IpAddressField extends Component {
    constructor(props) {
        super(props)

        this.state = {
            lock_host: isPrivateIPv4(window.location.hostname),
        }

        this.onInput = this.onInput.bind(this)
        this.onChange = this.onChange.bind(this)
    }

    onInput(e) {
        // Decimal keyboards show a comma instead of a dot in some languages
        const value = e.target.value.replace(/,/g, '.').replace(/[^0-9.]/g, '')
        if (value !== e.target.value) e.target.value = value
        e.target.setCustomValidity('')
    }

    onChange(e) {
        const value = e.target.value
        this.props.onChange(value)
    }

    componentDidMount() {
        const field = pairingAddressField(this.props.pairing_method)
        if (field) {
            const locked = usesHostAddress(this.props.pairing_method) && this.state.lock_host
            this.props.onChange(locked ? window.location.hostname : this.props[field])
        }
    }

    render(props, state) {
        const field = pairingAddressField(props.pairing_method)
        if (!field) return null
        const t = getMessages()
        const hostAddress = usesHostAddress(props.pairing_method)
        const locked = hostAddress && state.lock_host
        const isOld = props.pairing_method === PairingMethod.OLD
        const hint = hostAddress ? (locked ? t.ip_host_locked_hint : t.ip_host_hint) : t.ip_game_hint
        const canUseHost = isOld && isPrivateIPv4(props.host_ip_addr) && props.console_ip_addr !== props.host_ip_addr
        return html`
            <div class="field">
                <label for="ipAddr">${hostAddress ? t.ip_host : isOld ? t.ip_game : t.ip_console}</label>
                <input key=${field} id="ipAddr" type="text" inputmode="decimal" size="15" maxlength="15" autocomplete="off"
                    required=${!locked} readonly=${locked} placeholder="192.168.0.10"
                    pattern=${IpAddressRegex.HTML_PATTERN} value=${props[field]} aria-describedby="ipAddr-note"
                    onInvalid=${localizeInvalid(t.error_ip)} onInput=${this.onInput} onChange=${this.onChange} />
                <p id="ipAddr-note" class="hint">${hint}</p>
                ${canUseHost && html`
                    <button type="button" class="button-link" onClick=${() => props.onChange(props.host_ip_addr)}>${t.ip_same_pc({ip: props.host_ip_addr})}</button>
                `}
            </div>
        `
    }
}
