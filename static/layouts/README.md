# Button layouts

Each `.json` file in this folder is a ready-made layout. It appears in the controller’s **Settings**, under **Buttons**.

## Add a layout

1. Set up the buttons on the page and select **Export layout**, or copy one of the files here.
2. Save it in this folder with a short name, such as `my-layout.json`.
3. Reload the page to try it. If the layout is missing, the JoyDance window explains why.
4. Run `uv run --locked python -m unittest discover -s tests -p test_button_settings.py`, then open a pull request.

```json
{
    "name": {"en": "Confirm on ZR", "pt-BR": "Confirmar no ZR"},
    "description": {"en": "ZR confirms, with your thumb still on the stick.", "pt-BR": "ZR confirma, sem tirar o polegar do analógico."},
    "author": "your-name",
    "buttons": {
        "joycon_right": {"confirm": "zr", "next": "a"}
    }
}
```

- Use a short `name` that says what changes and where, such as "Confirm on ZR". `name` and `description` can also be plain text, used in every language. Keep `description` to one short sentence; the page shows it under the list. `author` is optional.
- `buttons` has one entry for each supported controller: `joycon_left`, `joycon_right`, or `pro_controller`. A layout only appears for the controllers it lists.
- List only the actions that change, as `"action": "button"`. A button can only have one action. When you take a button that another action uses, give that action a new one too, as `next` in the example, or use `null` to leave it without a button.

## Actions and default buttons

| Action | `joycon_left` | `joycon_right` | `pro_controller` |
|--------|---------------|----------------|------------------|
| `confirm` | `right` | `a` | `a` |
| `back` | `down` | `b` | `b` |
| `back_2` | | | `minus` |
| `pause` | `minus` | `plus` | `plus` |
| `favorite` | `up` | `x` | `x` |
| `search` | `left` | `y` | `y` |
| `previous` | `l` | `r` | `l` |
| `previous_2` | | | `zl` |
| `next` | `zl` | `zr` | `r` |
| `next_2` | | | `zr` |
| `extra` | `stick_l_btn` | `stick_r_btn` | `stick_r_btn` |
| `extra_2` | | | `stick_l_btn` |
| `left` | | | `left` |
| `right` | | | `right` |
| `up` | | | `up` |
| `down` | | | `down` |

The stick moves through menus. Add `"stick": false` next to the actions to use only buttons for that. On a Joy-Con, `left`, `right`, `up` and `down` have no button by default, and a layout can choose one for them. See `button-navigation.json`.

Buttons without a default action:

- `joycon_left`: `capture`, `left_sl`, `left_sr`
- `joycon_right`: `home`, `right_sl`, `right_sr`
- `pro_controller`: `capture`, `home`
