import { getMessages, serverText } from '/js/i18n.js';

export const PairingState = {
    IDLE: 0,
    GETTING_TOKEN: 1,
    PAIRING: 2,
    CONNECTING: 3,
    CONNECTED: 4,
    DISCONNECTING: 5,
    DISCONNECTED: 10,

    ERROR_CONTROLLER: 101,
    ERROR_CONNECTION: 102,
    ERROR_INVALID_PAIRING_CODE: 103,
    ERROR_PUNCH_PAIRING: 104,
    ERROR_HOLE_PUNCHING: 105,
    ERROR_CONSOLE_CONNECTION: 106,
}

// kind: how the state looks. text, help: keys of i18n.js
const STATE_INFO = {
    [PairingState.IDLE]: { kind: 'idle', text: 'idle' },
    [PairingState.GETTING_TOKEN]: { kind: 'progress', text: 'getting_token' },
    [PairingState.PAIRING]: { kind: 'progress', text: 'pairing' },
    [PairingState.CONNECTING]: { kind: 'progress', text: 'connecting' },
    [PairingState.CONNECTED]: { kind: 'connected', text: 'connected' },
    [PairingState.DISCONNECTING]: { kind: 'progress', text: 'disconnecting' },
    [PairingState.DISCONNECTED]: { kind: 'idle', text: 'disconnected' },

    [PairingState.ERROR_CONTROLLER]: { kind: 'error', text: 'error_controller', help: 'error_controller_help' },
    [PairingState.ERROR_CONNECTION]: { kind: 'error', text: 'error_token', help: 'error_token_help' },
    [PairingState.ERROR_INVALID_PAIRING_CODE]: { kind: 'error', text: 'error_pairing_code', help: 'error_pairing_code_help' },
    [PairingState.ERROR_PUNCH_PAIRING]: { kind: 'error', text: 'error_punch', help: 'error_punch_help' },
    [PairingState.ERROR_HOLE_PUNCHING]: { kind: 'error', text: 'error_hole', help: 'error_hole_help' },
    [PairingState.ERROR_CONSOLE_CONNECTION]: { kind: 'error', text: 'error_console', help: 'error_console_help_ip' },
}

export const isKnownState = state => Object.hasOwn(STATE_INFO, state)

export const isConnected = controller => !controller.pc_reconnecting && controller.state === PairingState.CONNECTED

// Everything a controller row says about its connection, in the current language
export function describeController(controller) {
    const t = getMessages()
    const { state, pc_reconnecting, game_reconnecting, connection_requested, error_details, pairing_code } = controller

    if (pc_reconnecting) {
        return { kind: 'waiting', text: t.pc_reconnecting, help: t.pc_reconnecting_help }
    }
    if (game_reconnecting && state !== PairingState.CONNECTED) {
        return { kind: 'progress', text: t.game_reconnecting, detail: serverText(error_details) }
    }

    const { kind, text, help } = STATE_INFO[state] || STATE_INFO[PairingState.IDLE]
    if (kind !== 'error') {
        return { kind, text: t[text] }
    }
    return {
        kind,
        text: t[text],
        // The title and the help already say everything about a refused code
        detail: state === PairingState.ERROR_INVALID_PAIRING_CODE ? null : serverText(error_details),
        help: t[help === 'error_console_help_ip' && pairing_code ? 'error_console_help_code' : help],
        retrying: connection_requested ? t.auto_retry : null,
        checkNetwork: state === PairingState.ERROR_HOLE_PUNCHING
            || (state === PairingState.ERROR_CONSOLE_CONNECTION && !pairing_code),
    }
}

// What the page must ask for next. A controller that is playing comes before problems of the others.
export function nextStep({ controllers, connection, loaded = true, offline = false }) {
    if (offline) return { id: 'offline' }
    if (!loaded) return { id: 'loading' }
    if (!controllers.length) return { id: 'no_controllers' }

    const kindOf = controller => describeController(controller).kind
    const connected = controllers.filter(isConnected)
    const waiting = controllers.filter(controller => controller.pc_reconnecting)
    const lost = waiting.find(controller => controller.connection_requested || controller.state === PairingState.CONNECTED)
    if (lost) return { id: 'lost', controller: lost }
    if (connected.length) {
        return { id: 'connected', pending: controllers.filter(controller => !connected.includes(controller)
            && (controller.connection_requested || kindOf(controller) === 'error')) }
    }
    if (waiting.length === controllers.length) return { id: 'lost', controller: waiting[0] }

    const progress = controllers.find(controller => kindOf(controller) === 'progress')
    if (progress) return { id: 'progress', controller: progress }
    if (!connection) return { id: 'choose_game' }

    const errors = controllers.filter(controller => kindOf(controller) === 'error')
    if (errors.length) {
        return { id: 'error', controller: errors[0], failed: errors.filter(controller => !controller.connection_requested) }
    }
    return { id: 'ready', ready: controllers.filter(controller => !controller.pc_reconnecting) }
}

export function controllerName(controller, controllers = [controller]) {
    const t = getMessages()
    const { controller_type: type } = controller
    const name = { joycon_left: t.left, joycon_right: t.right, pro_controller: t.pro }[type] || controller.name
    const same = controllers.filter(item => item.controller_type === type)
    return same.length > 1 ? `${name} ${same.findIndex(item => item.serial === controller.serial) + 1}` : name
}
