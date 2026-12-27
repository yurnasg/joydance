# Contributing to JoyDance

[Report a bug](https://github.com/kzvdar42/joydance/issues/new/choose) with steps to reproduce it. For pairing or gameplay issues, include the Just Dance edition, platform, pairing method, and Bluetooth controller model. To share logs, use [safe debug mode](README.md#debug-logs-for-bug-reports) and review the relevant excerpt before posting it.

## Set up the project

Install [uv](https://docs.astral.sh/uv/getting-started/installation/), clone your fork, and run these commands from the project directory. JoyDance uses Python 3.14.

```sh
uv sync --locked
uv run --locked dance.py
```

## Format and lint Python

Run Ruff before opening a pull request. GitHub Actions checks formatting and lint across the project.

```sh
uv run --locked --only-group style ruff format path/to/file.py
uv run --locked --only-group style ruff check
```

## Add a button layout

Ready-made layouts are small JSON files. See [how to add one](static/layouts/README.md).

## Translate the page

The texts are in [`static/js/locales`](static/js/locales), one JSON file for each language, in the [i18next format](https://www.i18next.com/misc/json-format). Translation tools such as Weblate and Crowdin support it. English (`en.json`) is the source.

To add a language:

1. Copy `en.json` to a file named after the language, such as `es.json`, and translate the texts. Do not change the keys.
2. Keep values such as `{{name}}` as they are. `_one` and `_other` are the singular and plural forms; add others, such as `_few`, if the language needs them.
3. Add the language to `LANGUAGES` in [`i18n.js`](static/js/i18n.js).

Texts that are missing or empty appear in English. The texts under `server` are the messages sent by the Python code. When you change one there, change it in `en.json` too.

## Run the tests

```sh
uv run --locked python -m unittest discover -s tests
```

For browser UI changes, also run the JavaScript checks with Node.js.

```sh
node --experimental-vm-modules --test tests/test_ip_address.mjs tests/test_jd23_ui.mjs
```

## Open a pull request

- Create a feature branch from `dev`, push it to your fork, and open a pull request targeting `dev`.
- Keep each PR focused on one change and link the related issue when there is one.
- Describe how you verified the change. For pairing, scoring, or controller changes, include the game editions, platforms, pairing methods, and controllers you tested. List any scenarios that still need hardware testing.
- When dependencies change, include the updated `pyproject.toml` and `uv.lock`.

## Publish a release

GitHub Actions builds `JoyDance.exe` for every pull request and for every push to `main` and `dev`. Download it from the page of the run.

To release a version:

1. Update `JOYDANCE_VERSION` in [`joydance/constants.py`](joydance/constants.py) and `version` in [`pyproject.toml`](pyproject.toml), then run `uv lock`.
2. Push a tag with the same version. Stable versions, such as `v1.1.0`, must be on `main`. Betas, such as `v1.1.0-beta`, must be on `dev` and become pre-releases.
3. Review the draft on the Releases page and publish it.
