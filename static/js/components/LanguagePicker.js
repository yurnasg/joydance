import { html } from '/js/utils.js';
import ActionIcon from '/js/components/ActionIcon.js';
import { LANGUAGES, getLanguage, getMessages } from '/js/i18n.js';

// A native list covers the short label: phones show their own picker and more languages need no extra room.
export default function LanguagePicker({ onChange }) {
    const { name, short } = LANGUAGES[getLanguage()]
    return html`
        <div class="language-picker">
            <${ActionIcon} name="globe" class="language-globe" />
            <span class="language-name" aria-hidden="true">${name}</span>
            <span class="language-short" aria-hidden="true">${short}</span>
            <${ActionIcon} name="caret-down" />
            <select aria-label=${getMessages().language_label} title=${getMessages().language_label}
                value=${getLanguage()} onChange=${event => onChange(event.target.value)}>
                ${Object.entries(LANGUAGES).map(([code, language]) => html`
                    <option key=${code} value=${code} lang=${code}>${language.name}</option>
                `)}
            </select>
        </div>
    `
}
