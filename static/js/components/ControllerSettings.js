import { Component } from '/js/preact.module.js';
import { html } from '/js/utils.js';
import { WsCommand } from '/js/consts.js';
import { getMessages, serverText } from '/js/i18n.js';
import ActionIcon from '/js/components/ActionIcon.js';

export default class ControllerSettings extends Component {
    constructor(props) {
        super(props)
        this.state = {motionSettings: null, savingSettings: false, settingsFeedback: null}
        this.onSettingsSaved = this.onSettingsSaved.bind(this)
        this.onSettingsDisconnected = this.onSettingsDisconnected.bind(this)
    }

    componentDidMount() {
        window.mitty.on('resp_' + WsCommand.SAVE_CONTROLLER_SETTINGS, this.onSettingsSaved)
        window.mitty.on('ws_disconnected', this.onSettingsDisconnected)
    }

    componentWillUnmount() {
        window.mitty.off('resp_' + WsCommand.SAVE_CONTROLLER_SETTINGS, this.onSettingsSaved)
        window.mitty.off('ws_disconnected', this.onSettingsDisconnected)
    }

    onSettingsSaved({controller_serial, error}) {
        if (controller_serial !== this.props.controller.serial) return
        this.setState({savingSettings: false, settingsFeedback: error ? {text: error} : {key: 'settings_saved'},
            ...(error ? {} : {motionSettings: null})})
    }

    onSettingsDisconnected() {
        if (this.state.savingSettings) {
            this.setState({savingSettings: false, settingsFeedback: {key: 'settings_lost'}})
        }
    }

    open() {
        this.settingsDialog.showModal()
    }

    renderSetting(setting, title, description, unavailable = false) {
        const t = getMessages()
        const { serial, motion_settings } = this.props.controller
        const settings = this.state.motionSettings || motion_settings
        const id = `${setting}-${serial}`
        return html`
            <label class=${'controller-setting' + (unavailable ? ' is-unavailable' : '')}>
                <input type="checkbox" name=${setting} aria-labelledby=${`${id}-title`} aria-describedby=${`${id}-description`}
                    disabled=${unavailable} checked=${!unavailable && settings[setting]}
                    onChange=${event => this.setState({motionSettings: {...settings, [setting]: event.target.checked}, settingsFeedback: null})} />
                <span>
                    <span class="controller-setting-title" id=${`${id}-title`}>
                        ${title} <span class="controller-setting-alpha" role="img" aria-label=${t.experimental} title=${t.experimental}>α</span>
                    </span>
                    <span class="controller-setting-description" id=${`${id}-description`}>${description}</span>
                </span>
            </label>
        `
    }

    render({ controller, name = controller.name }, { motionSettings, savingSettings, settingsFeedback }) {
        const t = getMessages()
        // false: the sensor does not allow it. null: the controller did not answer.
        const gyroUnsupported = controller.gyro_shutdown_available === false
        const gyroUnavailable = !gyroUnsupported && controller.motion_settings.gyro_shutdown && !controller.gyro_shutdown_available
            && (motionSettings || controller.motion_settings).gyro_shutdown
        return html`
            <dialog class="dialog controller-settings" aria-labelledby=${`controller-settings-${controller.serial}`}
                ref=${element => this.settingsDialog = element}>
                <div class="dialog-heading controller-settings-heading">
                    <h3 id=${`controller-settings-${controller.serial}`}>${t.settings_named({name})}</h3>
                    <button type="button" class="button icon-button" aria-label=${t.close_settings({name})}
                        title=${t.close} onClick=${() => this.settingsDialog.close()}><${ActionIcon} name="close" /></button>
                </div>
                <form onSubmit=${event => {
                    event.preventDefault()
                    if (savingSettings) return
                    this.setState({savingSettings: true, settingsFeedback: null})
                    window.mitty.emit('req_' + WsCommand.SAVE_CONTROLLER_SETTINGS, {
                        controller_serial: controller.serial,
                        settings: motionSettings || controller.motion_settings,
                    })
                }}>
                    <fieldset disabled=${savingSettings}>
                        ${this.renderSetting('idle_imu_shutdown', t.sensor_sleep, t.sensor_sleep_hint)}
                        ${this.renderSetting('gyro_shutdown', t.accelerometer_only, html`
                            ${gyroUnsupported ? t.accelerometer_only_unsupported : t.accelerometer_only_hint}
                            ${gyroUnavailable && html`<span class="controller-setting-note">${t.gyro_unavailable}</span>`}
                        `, gyroUnsupported)}
                        <div class="controller-settings-actions">
                            <button type="submit" class="button button-primary" disabled=${!motionSettings}>${savingSettings ? t.saving : t.save_changes}</button>
                        </div>
                    </fieldset>
                </form>
                ${settingsFeedback && html`<p class="controller-field-status" role="status">${settingsFeedback.key ? t[settingsFeedback.key] : serverText(settingsFeedback.text)}</p>`}
            </dialog>
        `
    }
}
