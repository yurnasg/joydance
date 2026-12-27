"""Which physical button triggers each action.

An action stands for the commands that its default button has in the game mappings.
A button has one action at most, and an action can have no button (None). The stick moves
through menus unless the changes have "stick": False, and buttons can do it as well.
"""

from joydance.constants import BUTTON_MAPPING, PRO_BUTTON_MAPPING, Command, JoyConButton

from .pycon.constants import JOYCON_L_PRODUCT_ID, JOYCON_PRO_PRODUCT_ID, JOYCON_R_PRODUCT_ID

DEFAULT_BUTTONS = {
    JOYCON_L_PRODUCT_ID: {
        "confirm": JoyConButton.RIGHT,
        "back": JoyConButton.DOWN,
        "pause": JoyConButton.MINUS,
        "favorite": JoyConButton.UP,
        "search": JoyConButton.LEFT,
        "previous": JoyConButton.L,
        "next": JoyConButton.ZL,
        "extra": JoyConButton.LEFT_STICK,
        "left": None,
        "right": None,
        "up": None,
        "down": None,
    },
    JOYCON_R_PRODUCT_ID: {
        "confirm": JoyConButton.A,
        "back": JoyConButton.B,
        "pause": JoyConButton.PLUS,
        "favorite": JoyConButton.X,
        "search": JoyConButton.Y,
        "previous": JoyConButton.R,
        "next": JoyConButton.ZR,
        "extra": JoyConButton.RIGHT_STICK,
        "left": None,
        "right": None,
        "up": None,
        "down": None,
    },
    JOYCON_PRO_PRODUCT_ID: {
        "confirm": JoyConButton.A,
        "back": JoyConButton.B,
        "back_2": JoyConButton.MINUS,
        "pause": JoyConButton.PLUS,
        "favorite": JoyConButton.X,
        "search": JoyConButton.Y,
        "previous": JoyConButton.L,
        "previous_2": JoyConButton.ZL,
        "next": JoyConButton.R,
        "next_2": JoyConButton.ZR,
        "extra": JoyConButton.RIGHT_STICK,
        "extra_2": JoyConButton.LEFT_STICK,
        "up": JoyConButton.UP,
        "down": JoyConButton.DOWN,
        "left": JoyConButton.LEFT,
        "right": JoyConButton.RIGHT,
    },
}

DIRECTIONS = {"left": Command.LEFT, "right": Command.RIGHT, "up": Command.UP, "down": Command.DOWN}

# Buttons without a default action, which can still be chosen
SPARE_BUTTONS = {
    JOYCON_L_PRODUCT_ID: (JoyConButton.CAPTURE, JoyConButton.LEFT_SL, JoyConButton.LEFT_SR),
    JOYCON_R_PRODUCT_ID: (JoyConButton.HOME, JoyConButton.RIGHT_SL, JoyConButton.RIGHT_SR),
    JOYCON_PRO_PRODUCT_ID: (JoyConButton.CAPTURE, JoyConButton.HOME),
}


def available_buttons(product_id):
    return (*filter(None, DEFAULT_BUTTONS[product_id].values()), *SPARE_BUTTONS[product_id])


def stick_navigates(changes):
    enabled = changes.get("stick", True)
    if not isinstance(enabled, bool):
        raise ValueError('"stick" must be true or false.')
    return enabled


def assign_buttons(product_id, changes):
    """Return the button of every action, given the ones that differ from the defaults."""
    defaults = DEFAULT_BUTTONS[product_id]
    if not isinstance(changes, dict):
        raise ValueError("Invalid button settings.")
    stick_navigates(changes)
    changes = {action: button for action, button in changes.items() if action != "stick"}
    if any(button is not None and not isinstance(button, str) for button in changes.values()):
        raise ValueError("Invalid button settings.")
    if unknown := changes.keys() - defaults.keys():
        raise ValueError(f"Unknown action: {', '.join(sorted(map(str, unknown)))}.")
    if unknown := set(changes.values()) - {None} - set(available_buttons(product_id)):
        raise ValueError(f"Unknown button: {', '.join(sorted(unknown))}.")
    assigned = {action: button and JoyConButton(button) for action, button in {**defaults, **changes}.items()}
    actions = {}
    for action, button in assigned.items():
        if button is None:
            continue
        if button in actions:
            raise ValueError(f"Each action needs its own button, but {actions[button]} and {action} use {button}.")
        actions[button] = action
    return assigned


def changed_buttons(product_id, changes):
    """Validate the changes and leave out the ones that match the defaults."""
    assigned = assign_buttons(product_id, changes)
    defaults = DEFAULT_BUTTONS[product_id]
    stick = {} if stick_navigates(changes) else {"stick": False}
    return stick | {action: button and str(button) for action, button in assigned.items() if button != defaults[action]}


def command_mapping(product_id, assigned):
    commands = PRO_BUTTON_MAPPING if product_id == JOYCON_PRO_PRODUCT_ID else BUTTON_MAPPING
    defaults = DEFAULT_BUTTONS[product_id]
    return {
        button: [DIRECTIONS[action]] if action in DIRECTIONS else commands[defaults[action]]
        for action, button in assigned.items()
        if button is not None
    }
