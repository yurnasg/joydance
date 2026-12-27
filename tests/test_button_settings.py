import asyncio
import json
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

import dance
from joydance import app_keys
from joydance.config_handler import ConfigHandler
from joydance.constants import BUTTON_MAPPING, PRO_BUTTON_MAPPING, Command, WsCommand
from joydance.controllers.base import update_controllers_list
from joydance.controllers.joycon.buttons import (
    DEFAULT_BUTTONS,
    SPARE_BUTTONS,
    assign_buttons,
    changed_buttons,
    command_mapping,
)
from joydance.controllers.joycon.joycon_wrapper import JoyConWrapper
from joydance.controllers.joycon.layouts import CONTROLLER_TYPES, LAYOUTS_FOLDER, load_layouts, read_layout
from joydance.controllers.joycon.pycon.constants import (
    JOYCON_L_PRODUCT_ID,
    JOYCON_PRO_PRODUCT_ID,
    JOYCON_R_PRODUCT_ID,
    JOYCON_VENDOR_ID,
)


def report(*bits):
    """Input report with (byte, bit) buttons held."""
    data = bytearray(49)
    data[0] = 0x30
    for byte, bit in bits:
        data[byte] |= 1 << bit
    return bytes(data)


A, B, HOME, STICK = (3, 3), (3, 2), (4, 4), (4, 2)


class ButtonSettingsTests(unittest.IsolatedAsyncioTestCase):
    def make(self, product_id=JOYCON_R_PRODUCT_ID):
        controller = JoyConWrapper(JOYCON_VENDOR_ID, product_id, "serial")
        controller.joycon.is_connected.set()
        self.addCleanup(controller.close)
        return controller

    def hold(self, controller, *buttons):
        joycon = controller.joycon
        joycon._input_report = report(*buttons)
        for hook in joycon._input_hooks:
            hook(joycon)

    def test_defaults_match_the_game_mappings(self):
        for product_id, defaults in DEFAULT_BUTTONS.items():
            mapping = PRO_BUTTON_MAPPING if product_id == JOYCON_PRO_PRODUCT_ID else BUTTON_MAPPING
            commands = command_mapping(product_id, assign_buttons(product_id, {}))
            self.assertEqual(commands, {button: mapping[button] for button in filter(None, defaults.values())})
            joycon = self.make(product_id).joycon
            for button in (*filter(None, defaults.values()), *SPARE_BUTTONS[product_id]):
                self.assertTrue(hasattr(joycon, button), button)
        self.assertEqual(set(DEFAULT_BUTTONS[JOYCON_PRO_PRODUCT_ID].values()), set(PRO_BUTTON_MAPPING))

    def test_invalid_layouts_are_rejected(self):
        for changes in (
            None,
            [],
            {"jump": "a"},
            {"confirm": "zl"},
            {"confirm": 1},
            {"confirm": ["a"]},
            {"confirm": "b"},
            {"stick": "off"},
        ):
            with self.subTest(changes=changes), self.assertRaises(ValueError):
                assign_buttons(JOYCON_R_PRODUCT_ID, changes)

    async def test_custom_buttons_replace_the_defaults(self):
        controller = self.make()
        controller.configure_buttons({"confirm": "b", "back": "a", "pause": "home"})
        for button, command in ((A, Command.BACK), (B, Command.ACCEPT), (HOME, Command.PAUSE)):
            self.hold(controller, button)
            self.assertEqual(controller.get_latest_command(), command)
            self.hold(controller)
        self.hold(controller, B)
        self.assertTrue(controller.is_command_pressed(Command.ACCEPT))
        self.assertFalse(controller.is_command_pressed(Command.BACK))
        with patch.object(controller, "battery_level", AsyncMock(return_value=4)):
            state = await controller.get_state()
        self.assertEqual(state["buttons"]["assigned"]["confirm"], "b")
        self.assertEqual(state["buttons"]["defaults"]["confirm"], "a")
        json.dumps(state["buttons"])

    def test_buttons_can_navigate_and_actions_can_have_no_button(self):
        layout = read_layout(LAYOUTS_FOLDER / "button-navigation.json")["buttons"]
        controller = self.make()
        controller.configure_buttons(layout["joycon_right"])
        for button, command in (
            ((3, 0), Command.LEFT),  # Y
            (A, Command.RIGHT),
            ((3, 1), Command.UP),  # X
            (B, Command.DOWN),
            ((3, 7), Command.ACCEPT),  # ZR
            ((3, 6), Command.BACK),  # R
        ):
            with self.subTest(command=command):
                self.hold(controller, button)
                self.assertEqual(controller.get_latest_command(), command)
                self.hold(controller)
        self.assertIsNone(controller._state["buttons"]["assigned"]["previous"])
        self.assertIsNone(controller._state["buttons"]["defaults"]["left"])
        saved = json.loads(json.dumps(layout["joycon_right"]))
        self.assertEqual(changed_buttons(JOYCON_R_PRODUCT_ID, saved), saved)

    def test_stick_navigation_can_be_turned_off(self):
        controller = self.make()
        with patch.object(type(controller.joycon), "stick_r", (0.9, 0), create=True):
            self.assertEqual(controller.get_joystick_command(), Command.RIGHT)
            controller.configure_buttons({"stick": False})
            self.assertIsNone(controller.get_joystick_command())
            self.assertFalse(controller._state["buttons"]["stick"])
            controller.configure_buttons({"stick": True})
            self.assertEqual(controller.get_joystick_command(), Command.RIGHT)
        self.assertEqual(changed_buttons(JOYCON_R_PRODUCT_ID, {"stick": False, "confirm": "a"}), {"stick": False})
        self.assertEqual(changed_buttons(JOYCON_R_PRODUCT_ID, {"stick": True}), {})

    def test_stick_click_is_read(self):
        controller = self.make()
        controller.available_shortcuts = {Command.TOGGLE_AUTOSCROLLING}
        self.hold(controller, STICK)
        self.assertEqual(controller.get_latest_command(), Command.TOGGLE_AUTOSCROLLING)

    async def test_capture_ignores_held_buttons_and_keeps_presses_from_the_game(self):
        controller = self.make()
        self.hold(controller, B)
        capture = asyncio.create_task(controller.capture_button())
        await asyncio.sleep(0.03)
        self.assertFalse(capture.done())
        self.hold(controller, B, A)
        await asyncio.sleep(0.03)
        self.assertIsNone(controller.get_latest_command())
        self.assertFalse(controller.is_command_pressed(Command.ACCEPT))
        self.assertFalse(capture.done())
        self.hold(controller)
        self.assertEqual(await asyncio.wait_for(capture, 1), "a")
        self.assertIsNone(controller.get_latest_command())
        self.hold(controller, A)
        self.assertEqual(controller.get_latest_command(), Command.ACCEPT)

    async def test_capture_ends_by_timeout_cancellation_or_disconnection(self):
        controller = self.make()
        self.assertIsNone(await controller.capture_button(timeout=0.02))
        capture = asyncio.create_task(controller.capture_button())
        await asyncio.sleep(0.02)
        capture.cancel()
        await asyncio.gather(capture, return_exceptions=True)
        self.hold(controller, A)
        self.assertEqual(controller.get_latest_command(), Command.ACCEPT)
        controller.joycon.is_connected.clear()
        with self.assertRaises(OSError):
            await controller.capture_button()

    async def test_saving_applies_persists_and_restores_defaults(self):
        with tempfile.TemporaryDirectory() as folder:
            path = str(Path(folder) / "config.cfg")
            config = ConfigHandler(path)
            controller = self.make()
            app = dance.web.Application()
            app[app_keys.CONFIG_HANDLER] = config
            app[app_keys.CONTROLLERS] = {"serial": controller}
            app[app_keys.CONTROLLERS_INFO] = dance.defaultdict(dict)
            app[app_keys.CONNECTION_LOCKS] = dance.defaultdict(asyncio.Lock)
            app[app_keys.GAME_CONNECTIONS] = {}
            app[app_keys.WEBSOCKETS] = set()
            settings = {"idle_imu_shutdown": True, "gyro_shutdown": True}
            data = {"controller_serial": "serial", "settings": settings}
            with (
                patch.object(controller, "apply_motion_settings", AsyncMock()),
                patch.object(controller, "battery_level", AsyncMock(return_value=4)),
            ):
                await dance.save_controller_settings(app, {**data, "buttons": {"confirm": "b", "back": "a"}})
                self.assertIn(Command.ACCEPT, controller.button_mapping["b"])
                saved = ConfigHandler(path).get_controller_buttons("serial")
                self.assertEqual(saved, {"confirm": "b", "back": "a"})
                with self.assertRaises(ValueError):
                    await dance.save_controller_settings(app, {**data, "buttons": {"confirm": "b"}})
                await dance.save_controller_settings(app, data)
                self.assertEqual(ConfigHandler(path).get_controller_buttons("serial"), saved)
                with patch.object(config, "save_data", side_effect=[True, False]), self.assertRaises(OSError):
                    await dance.save_controller_settings(app, {**data, "buttons": {}})
                self.assertEqual(config.get_controller_buttons("serial"), saved)
                self.assertIn(Command.ACCEPT, controller.button_mapping["b"])
                await dance.save_controller_settings(app, {**data, "buttons": {}})
            self.assertEqual(ConfigHandler(path).get_controller_buttons("serial"), {})
            self.assertIn(Command.ACCEPT, controller.button_mapping["a"])

    async def test_discovery_applies_saved_buttons_and_survives_invalid_ones(self):
        device = {"vendor_id": JOYCON_VENDOR_ID, "product_id": JOYCON_L_PRODUCT_ID, "serial": "left"}
        for saved, button in (({"confirm": "zl", "next": "right"}, "zl"), ({"confirm": "a"}, "right")):
            with (
                self.subTest(saved=saved),
                patch("joydance.controllers.base.get_device_ids", AsyncMock(return_value=[device])),
                patch.object(JoyConWrapper, "connect", AsyncMock()),
                patch.object(JoyConWrapper, "set_player_led", AsyncMock()),
            ):
                controllers = await update_controllers_list(get_controller_buttons=lambda serial, saved=saved: saved)
                self.assertIn(Command.ACCEPT, controllers["left"].button_mapping[button])

    async def test_browser_receives_the_captured_button_or_the_reason(self):
        ws = SimpleNamespace(closed=False, send_json=AsyncMock())
        controller = SimpleNamespace(capture_button=AsyncMock(return_value="x"))
        app = {app_keys.CONTROLLERS: {"serial": controller}}
        await dance.capture_button(app, ws, "serial")
        await dance.capture_button(app, ws, "missing")
        await dance.capture_button(app, ws, ["bad"])
        replies = [call.args[0] for call in ws.send_json.await_args_list]
        self.assertEqual({reply["cmd"] for reply in replies}, {"resp_" + WsCommand.CAPTURE_BUTTON})
        self.assertEqual(replies[0]["data"], {"controller_serial": "serial", "button": "x"})
        self.assertEqual([reply["data"].get("error") for reply in replies[1:]], ["Unknown controller."] * 2)


class ButtonLayoutFileTests(unittest.TestCase):
    def test_bundled_layouts_are_valid(self):
        for path in sorted(LAYOUTS_FOLDER.glob("*.json")):
            with self.subTest(layout=path.name):
                read_layout(path)
        self.assertEqual(len(load_layouts()), len(list(LAYOUTS_FOLDER.glob("*.json"))))

    def test_guide_lists_the_default_and_spare_buttons(self):
        guide = (LAYOUTS_FOLDER / "README.md").read_text(encoding="utf-8")
        for column, (name, product_id) in enumerate(CONTROLLER_TYPES.items(), start=1):
            for action, button in DEFAULT_BUTTONS[product_id].items():
                rows = [
                    line for line in guide.splitlines() if line.startswith("|") and f"`{action}`" in line.split("|")[1]
                ]
                self.assertIn(f"`{button}`" if button else " ", rows[0].split("|")[column + 1], f"{name} {action}")
            spare = next(line for line in guide.splitlines() if line.startswith(f"- `{name}`"))
            self.assertEqual(
                {part.strip(" `") for part in spare.split(":")[1].split(",")}, set(SPARE_BUTTONS[product_id])
            )

    def test_broken_layouts_are_explained_and_skipped(self):
        good = {"name": "Good", "description": "Short.", "buttons": {"joycon_right": {"pause": "home"}}}
        cases = {
            "text": ("not json", "Expecting value"),
            "list": ([], "must contain an object"),
            "typo": ({**good, "button": {}}, "Unknown field: button"),
            "unnamed": ({"buttons": good["buttons"]}, '"name" must be'),
            "undescribed": ({"name": "Good", "buttons": good["buttons"]}, '"description" must be'),
            "language": ({**good, "name": {"pt-BR": "Bom"}}, "English"),
            "empty": ({**good, "buttons": {}}, "at least one controller"),
            "controller": ({**good, "buttons": {"wiimote": {}}}, "Unknown controller: wiimote"),
            "action": ({**good, "buttons": {"joycon_right": {"jump": "a"}}}, "Unknown action: jump"),
            "button": ({**good, "buttons": {"joycon_right": {"pause": "capture"}}}, "Unknown button: capture"),
            "repeated": ({**good, "buttons": {"joycon_right": {"confirm": "b"}}}, "confirm and back use b"),
            "same": ({**good, "buttons": {"joycon_right": {"confirm": "a"}}}, "does not change"),
        }
        with tempfile.TemporaryDirectory() as folder:
            folder = Path(folder)
            (folder / "good.json").write_text(json.dumps(good), encoding="utf-8")
            for name, (content, message) in cases.items():
                path = folder / f"{name}.json"
                path.write_text(content if isinstance(content, str) else json.dumps(content), encoding="utf-8")
                with self.subTest(name=name), self.assertRaises(ValueError) as caught:
                    read_layout(path)
                self.assertIn(message, str(caught.exception))
            with self.assertLogs("joydance", "WARNING") as logs:
                layouts = load_layouts(folder)
        self.assertEqual([layout["id"] for layout in layouts], ["good"])
        self.assertEqual(len(logs.output), len(cases))


if __name__ == "__main__":
    unittest.main()
