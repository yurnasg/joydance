# Credits

JoyDance is released under the [MIT License](LICENSE.md). This page lists who made each part and the license of anything that comes from other projects.

## Project history

[redphx](https://github.com/redphx/joydance) created JoyDance and wrote it up to v0.5.2. [kzvdar42](https://github.com/kzvdar42/joydance) carries it forward.

## Artwork

The controllers and button icons are adapted from [Switch Button Icons and Controls](https://zacksly.itch.io/switch-button-icons-and-controls) by [Zacksly](https://zacksly.itch.io), licensed under [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). They were modified: cropped, recolored to match each controller, simplified, and with the logo and lettering removed from the controllers. See the [license that comes with them](static/licenses/zacksly.txt).

| Drawing | File | Author |
|---------|------|--------|
| Joy-Cons and Pro Controller | [ControllerDrawing.js](static/js/components/ControllerDrawing.js) | Zacksly, modified |
| Button icons | [ButtonIcon.js](static/js/components/ButtonIcon.js) | Zacksly, modified |
| Logo, app icon, and SYNC | [Art.js](static/js/components/Art.js) | Made for JoyDance, MIT License |

The interface icons, such as the gear and the pencil, come from [Phosphor Icons](https://github.com/phosphor-icons/core) under the [MIT License](static/licenses/phosphor-icons.txt). The "rumble off" icon adds a slash to the original.

Versions up to v1.0.0 used Joy-Con drawings adapted from [color-con](https://color-con.kmr.io/). They are no longer part of the page, but remain in the Git history.

## Fonts

| Font | Authors | License | How it is used |
|------|---------|---------|----------------|
| [Archivo](https://github.com/Omnibus-Type/Archivo) | The Archivo Project Authors (Omnibus-Type) | [SIL Open Font License 1.1](static/licenses/archivo.txt) | Pairing codes. Included, with only the characters needed |

## Included JavaScript libraries

| Library | Author | License |
|---------|--------|---------|
| [Preact](https://github.com/preactjs/preact) | Jason Miller | [MIT](static/licenses/preact.txt) |
| [htm](https://github.com/developit/htm) | Google Inc. | [Apache 2.0](static/licenses/htm.txt) |
| [mitt](https://github.com/developit/mitt) | Jason Miller | [MIT](static/licenses/mitt.txt) |

## Python packages

These are installed with JoyDance, not copied into the source.

| Package | License |
|---------|---------|
| [aiohttp](https://github.com/aio-libs/aiohttp) | Apache 2.0 and MIT |
| [aioquic](https://github.com/aiortc/aioquic) | BSD 3-Clause |
| [websockets](https://github.com/python-websockets/websockets) | BSD 3-Clause |
| [hidapi](https://github.com/trezor/cython-hidapi) | Your choice of GPLv3, BSD, or the original HIDAPI license |
| [pywebview](https://github.com/r0x0r/pywebview), optional | BSD 3-Clause |

## Controller research and code

- [dekuNukem/Nintendo_Switch_Reverse_Engineering](https://github.com/dekuNukem/Nintendo_Switch_Reverse_Engineering): how the controllers communicate.
- [tocoteron/joycon-python](https://github.com/tocoteron/joycon-python) by tokoroten-lab, atsukoba, and pbsds: the starting point for the Joy-Con code.
- [Davidobot/BetterJoy](https://github.com/Davidobot/BetterJoy): controller behavior reference.

## Trademarks

JoyDance is an unofficial project. It is not affiliated with or endorsed by Nintendo or Ubisoft. Nintendo Switch and Joy-Con are trademarks of Nintendo. Just Dance is a trademark of Ubisoft.
