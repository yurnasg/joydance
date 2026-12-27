"""Ready-made button layouts, one JSON file each. See static/layouts/README.md."""

import json
import logging
from pathlib import Path

from .buttons import changed_buttons
from .pycon.constants import JOYCON_L_PRODUCT_ID, JOYCON_PRO_PRODUCT_ID, JOYCON_R_PRODUCT_ID

logger = logging.getLogger("joydance")

LAYOUTS_FOLDER = Path(__file__).resolve().parents[3] / "static" / "layouts"
CONTROLLER_TYPES = {
    "joycon_left": JOYCON_L_PRODUCT_ID,
    "joycon_right": JOYCON_R_PRODUCT_ID,
    "pro_controller": JOYCON_PRO_PRODUCT_ID,
}


def _read_text(data, key, required=False):
    value = data.get(key)
    if value is None and not required:
        return ""
    texts = value.values() if isinstance(value, dict) else [value]
    if not texts or any(not isinstance(text, str) or not text.strip() for text in texts):
        raise ValueError(f'"{key}" must be a text, or one text for each language.')
    if isinstance(value, dict) and "en" not in value:
        raise ValueError(f'"{key}" needs an English text ("en").')
    return value


def read_layout(path):
    data = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(data, dict):
        raise ValueError("The file must contain an object.")
    if unknown := data.keys() - {"name", "description", "author", "buttons"}:
        raise ValueError(f"Unknown field: {', '.join(sorted(unknown))}.")
    controllers = data.get("buttons")
    if not isinstance(controllers, dict) or not controllers:
        raise ValueError('"buttons" must list at least one controller.')
    buttons = {}
    for controller_type, changes in controllers.items():
        if controller_type not in CONTROLLER_TYPES:
            raise ValueError(f"Unknown controller: {controller_type}.")
        product_id = CONTROLLER_TYPES[controller_type]
        try:
            buttons[controller_type] = changed_buttons(product_id, changes)
        except ValueError as error:
            raise ValueError(f"{controller_type}: {error}") from error
        if not buttons[controller_type]:
            raise ValueError(f"{controller_type}: The layout does not change any button.")
    return {
        "id": path.stem,
        "name": _read_text(data, "name", required=True),
        "description": _read_text(data, "description", required=True),
        "author": _read_text(data, "author"),
        "buttons": buttons,
    }


def load_layouts(folder=LAYOUTS_FOLDER):
    """Read every valid layout. A broken file is reported and skipped."""
    layouts = []
    for path in sorted(folder.glob("*.json")):
        try:
            layouts.append(read_layout(path))
        except (ValueError, OSError) as error:
            logger.warning("Skipping the button layout %s: %s", path.name, error)
    return layouts
