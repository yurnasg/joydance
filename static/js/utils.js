import { h } from '/js/preact.module.js';
import htm from '/js/htm.module.js';

// Initialize htm with Preact
export const html = htm.bind(h);

// The browser writes its own validation messages in the browser's language, not in the page's
export const localizeInvalid = message => event => {
    const field = event.target
    field.setCustomValidity('')
    if (!field.validity.valid) field.setCustomValidity(message)
}
