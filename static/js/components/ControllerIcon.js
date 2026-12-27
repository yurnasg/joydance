import { html } from '/js/utils.js';
import { CONTROLLER_BOX, ControllerDrawing } from '/js/components/ControllerDrawing.js';

const DEFAULTS = {joycon_left: '#28c8f5', joycon_right: '#ff5b4d', pro_controller: '#4a5a7d'}
const NAMES = {joycon_left: 'left', joycon_right: 'right', pro_controller: 'pro'}

export default function ControllerIcon({ controller_type, color, color_buttons, color_grip_left, color_grip_right }) {
    const name = NAMES[controller_type]
    return html`
        <div class="controller-device" aria-hidden="true">
            <svg class=${`controller-color controller-${name}`} viewBox=${CONTROLLER_BOX[controller_type]}>
                <${ControllerDrawing} type=${controller_type} color=${color || DEFAULTS[controller_type]} buttons=${color_buttons || undefined}
                    gripLeft=${color_grip_left} gripRight=${color_grip_right} />
            </svg>
        </div>
    `
}
