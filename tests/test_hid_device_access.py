import sys
import threading
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).parents[1]))

from joydance.config_handler import get_config_paths, get_datadir
from joydance.controllers.joycon.pycon import joycon as joycon_module
from joydance.controllers.joycon.pycon.constants import JOYCON_L_PRODUCT_ID, JOYCON_VENDOR_ID


class HIDException(Exception):
    pass


class BlockingDevice:
    def __init__(self):
        self.started = threading.Event()
        self.release = threading.Event()
        self.busy = False
        self.closed_while_busy = None

    def _use(self):
        self.busy = True
        self.started.set()
        self.release.wait(2)
        self.busy = False

    def read(self, max_length, timeout_ms=0):
        self._use()
        return [0x30] + [1] * (max_length - 1)

    def write(self, data):
        self._use()
        return len(data)

    def close(self):
        self.closed_while_busy = self.busy


class HidDeviceAccessTests(unittest.TestCase):
    def make_joycon(self, device):
        controller = joycon_module.JoyCon(JOYCON_VENDOR_ID, JOYCON_L_PRODUCT_ID, "test-serial")
        controller._joycon_device = device
        return controller

    def test_close_waits_for_the_current_read_or_write(self):
        for name, use in (
            ("read", lambda controller: controller._read_input_report()),
            ("write", lambda controller: controller._write_output_report(b"\x01", b"\x30", b"\x01")),
        ):
            for close in ("close", "_close"):
                with self.subTest(use=name, close=close):
                    device = BlockingDevice()
                    controller = self.make_joycon(device)
                    user = threading.Thread(target=use, args=(controller,), daemon=True)
                    user.start()
                    self.assertTrue(device.started.wait(1))
                    closer = threading.Thread(target=getattr(controller, close), daemon=True)
                    closer.start()
                    closer.join(0.05)
                    self.assertTrue(closer.is_alive())
                    device.release.set()
                    closer.join(1)
                    user.join(1)
                    self.assertFalse(closer.is_alive() or user.is_alive())
                    self.assertIs(device.closed_while_busy, False)
                    self.assertIsNone(controller._read_input_report())

    def test_hid_package_reads_and_errors_are_supported(self):
        class Device:
            def read(self, size, timeout=None):
                return bytes(size)

        class FailingDevice:
            def read(self, size, timeout=None):
                raise HIDException("gone")

            def write(self, data):
                raise HIDException("gone")

        controller = self.make_joycon(Device())
        with (
            patch.object(joycon_module, "hid", SimpleNamespace(Device=Device)),
            patch.object(joycon_module, "_HID_ERRORS", (OSError, HIDException)),
        ):
            self.assertEqual(len(controller._read_input_report()), controller._INPUT_REPORT_SIZE)
            controller._joycon_device = FailingDevice()
            with self.assertRaises(OSError):
                controller._read_input_report()
            with self.assertRaises(OSError):
                controller._write_output_report(b"\x01", b"\x30", b"\x01")

    def test_installed_package_keeps_its_configuration_outside_site_packages(self):
        script = Path("env") / "site-packages" / "dance.py"
        self.assertEqual(get_config_paths(str(script)), [str(Path(get_datadir()) / "config.cfg")])


if __name__ == "__main__":
    unittest.main()
