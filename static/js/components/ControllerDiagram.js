import { html } from '/js/utils.js';
import ButtonIcon from '/js/components/ButtonIcon.js';
import { ControllerDrawing } from '/js/components/ControllerDrawing.js';

// Center, width and height of each button, in the units of the drawing. They are a little larger than
// the real ones, to be easy to click.
const LEFT = {
    zl: [1322, 372, 160, 108], l: [1512, 384, 190, 85],
    minus: [1554, 588, 90, 90], stick_l_btn: [1430, 779, 190, 190],
    up: [1430, 1026, 104, 104], left: [1331, 1122, 104, 104], right: [1529, 1122, 104, 104], down: [1430, 1218, 104, 104],
    capture: [1500, 1357, 92, 92], left_sl: [1742, 800, 150, 77], left_sr: [1742, 1299, 150, 77],
}
const RIGHT = {
    r: [2584, 384, 190, 85], zr: [2774, 372, 160, 108],
    plus: [2540, 588, 90, 90], x: [2669, 684, 104, 104], y: [2570, 780, 104, 104], a: [2768, 780, 104, 104], b: [2669, 876, 104, 104],
    stick_r_btn: [2670, 1122, 190, 190], home: [2602, 1356, 100, 100],
    right_sr: [2354, 800, 150, 77], right_sl: [2354, 1299, 150, 77],
}
const PRO = {
    zl: [1480, 318, 184, 124], l: [1704, 330, 230, 103], r: [2392, 330, 230, 103], zr: [2616, 318, 184, 124],
    minus: [1830, 690, 122, 122], plus: [2266, 690, 122, 122], capture: [1930, 846, 122, 122], home: [2166, 846, 122, 122],
    stick_l_btn: [1562, 839, 214, 214], stick_r_btn: [2290, 1088, 214, 214],
    up: [1784, 984, 122, 122], left: [1684, 1084, 122, 122], right: [1884, 1084, 122, 122], down: [1784, 1184, 122, 122],
    x: [2501, 714, 140, 140], y: [2368, 839, 140, 140], a: [2634, 839, 140, 140], b: [2501, 964, 140, 140],
}
const DIAGRAMS = {
    joycon_left: {buttons: LEFT, box: [1198, 306, 632, 1412], color: '#28c8f5'},
    joycon_right: {buttons: RIGHT, box: [2266, 306, 632, 1412], color: '#ff5b4d'},
    pro_controller: {buttons: PRO, box: [1174, 244, 1748, 1496], color: '#4a5a7d'},
}

export default function ControllerDiagram({ controller, label, selected, custom, used, disabled, describe, onSelect, onHover }) {
    const type = controller.controller_type
    const { buttons, box: [left, top, width, height], color } = DIAGRAMS[type]
    const percent = (value, total) => `${100 * value / total}%`
    return html`
        <div class=${'controller-diagram' + (type === 'pro_controller' ? ' is-pro' : '')} role="group" aria-label=${label}
            style=${{aspectRatio: `${width} / ${height}`}}>
            <svg viewBox=${`${left} ${top} ${width} ${height}`} aria-hidden="true">
                <${ControllerDrawing} type=${type} color=${controller.color || color} controls=${false}
                    gripLeft=${controller.color_grip_left} gripRight=${controller.color_grip_right} />
            </svg>
            ${Object.entries(buttons).map(([button, [x, y, w, h]]) => html`
                <button type="button" key=${button} data-button=${button} disabled=${disabled}
                    class=${'diagram-button' + (custom.includes(button) ? ' is-custom' : '') + (used.includes(button) ? '' : ' is-free') + (selected === button ? ' is-selected' : '')}
                    style=${{left: percent(x - left, width), top: percent(y - top, height), width: percent(w, width), height: percent(h, height)}}
                    aria-label=${describe(button)} aria-haspopup="dialog" aria-expanded=${selected === button}
                    onPointerEnter=${event => event.pointerType !== 'touch' && onHover(button)} onPointerLeave=${() => onHover(null)}
                    onFocus=${event => event.currentTarget.matches(':focus-visible') && onHover(button)} onBlur=${() => onHover(null)}
                    onClick=${event => onSelect(button, event.currentTarget)}><${ButtonIcon} button=${button} /></button>
            `)}
        </div>
    `
}
