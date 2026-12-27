// The texts are in /js/locales, one file for each language, in the i18next JSON format:
// {{name}} is a value, "_one" and "_other" are plurals, and {{names, list}} joins several values.
// English is the source. A text that is missing in another language appears in English.
const STORAGE_KEY = 'joydance_lang'

// Every language in the picker, by its own name. To add one: list it here and add its file.
export const LANGUAGES = {
    en: {name: 'English', short: 'EN'},
    'pt-BR': {name: 'Português (Brasil)', short: 'PT'},
}

const load = async lang => (await fetch(`/js/locales/${lang}.json`)).json()

const withSource = (source, texts) => Object.fromEntries(Object.entries({...source, ...texts}).map(([key, text]) =>
    [key, text && typeof text === 'object' && !Array.isArray(text) ? withSource(source[key], text) : text || source[key]]))

const fill = (text, values, lang) => text.replace(/{{(\w+)(, list)?}}/g, (_, name, list) =>
    list ? new Intl.ListFormat(lang).format(values[name]) : values[name])

// Texts with values become functions: t.used_code({code}), t.songs_found({count})
function compile(texts, lang) {
    const plurals = new Intl.PluralRules(lang)
    const messages = {}
    for (const [key, text] of Object.entries(texts)) {
        const [, plural] = /^(.+)_(?:zero|one|two|few|many|other)$/.exec(key) || []
        if (plural) {
            messages[plural] = values =>
                fill(texts[`${plural}_${plurals.select(values.count)}`] || texts[plural + '_other'], values, lang)
        } else if (typeof text === 'string') {
            messages[key] = text.includes('{{') ? values => fill(text, values, lang) : text
        } else messages[key] = Array.isArray(text) ? text : compile(text, lang)
    }
    return messages
}

const codes = Object.keys(LANGUAGES)
const files = await Promise.all(codes.map(load))
const source = files[codes.indexOf('en')]
const MESSAGES = Object.fromEntries(codes.map((code, i) => [code, compile(withSource(source, files[i]), code)]))

// The server writes its messages in English. Most are the same as a text under "server".
const SERVER_KEYS = new Map(Object.entries(source.server).map(([key, text]) => [text, key]))

// The others have values or several forms.
const SERVER_PATTERNS = {
    handshake_timeout: /^The game did not finish the handshake within (?<seconds>\d+) seconds\.$/,
    websocket_rejected: /^The game rejected the WebSocket connection \(HTTP (?<code>\d+)\)\.$/,
    controller_rejected: /^The game rejected this controller \(code (?<code>\d+)\): (?<reason>.*)\.$/s,
    connection_closed: /^The game closed the connection \(code (?<code>.*?)\): (?<reason>.*)\.$/s,
    protocol_unsupported: /^Unsupported game protocol version: (?<version>.*?)\. JoyDance supports versions through (?<max>\d+)\.$/,
    authentication_failed: /^Pairing authentication failed \(HTTP (?<code>\d+)\)\.$/,
    pairing_rejected: /^(?:JDMO p|P)airing service rejected the request \(HTTP (?<code>\d+)\)\.$/,
    console_request_rejected: /^The pairing service could not request a console connection \(HTTP (?<code>\d+)\)\.$/,
    console_request_failed: /^Could not request the console connection: (?<cause>.*)\.$/s,
    jdmo_failed: /^JDMO pairing request failed: (?<cause>.*)\.$/s,
    jd23_removed: /^JD23\+ refused or removed this controller: (?<reason>.*)\.$/s,
    ubisoft_rejected: /^JD23\+ .* failed \((?<code>HTTP .*)\)\.$/,
    jdn_join_rejected: /^JDN rejected the Dance Room join.*Check the room number and try again\.$/s,
    jdn_request_failed: /^JDN (?:service|song data) request failed \(HTTP (?<code>\d+)\)\.$/,
    jdn_jumped: /^Jumped to (?<name>.*) in All Songs\. Press A to select\.$/s,
    player_name_length: /^Player name must contain 1–(?<max>\d+) characters.*$/,
    player_name_saved: /^Player name saved\. (?<rest>.*)$/s,
    invalid_code: /^Invalid pairing code \(must be 6 digits\).*$/s,
    invalid_jd23_code: /^Invalid JD23\+ pairing code.*$/s,
    invalid_room: /^Invalid Just Dance Now Dance Room number.*$/s,
    invalid_address: /^Invalid (?:host|console) IP address: (?<ip>.*)$/s,
    invalid_method: /^Invalid pairing method: .*$/s,
    jdn_unexpected_data: /^(?:Invalid|Truncated|Missing|Unexpected|Unsupported|Too many|Non-finite)\b.*(?:JDN|JSON|compress)/,
    jd23_unexpected_data: /^(?:Invalid|Truncated|Missing|Unexpected|Unsupported)\b.*(?:JD23\+|Harbour|Ubisoft)|^The Harbour|^Ubisoft (?:did not supply|supplied)/,
}

// Values that are also texts
function serverValue(name, value) {
    const { server } = getMessages()
    if (name === 'reason' && value === source.server.no_reason) return server.no_reason
    if (name === 'cause' && value === source.server.timed_out) return server.timed_out
    if (name === 'ip' && !value) return server.empty_value
    return name === 'rest' ? serverText(value) : value
}

export function getInitialLanguage() {
    try {
        const saved = localStorage.getItem(STORAGE_KEY)
        if (Object.hasOwn(MESSAGES, saved)) {
            return saved
        }
    } catch (e) {
        // Storage may be blocked; use the browser's language
    }

    const preferred = globalThis.navigator?.language?.toLowerCase().split('-')[0]
    return Object.keys(LANGUAGES).find(code => code.split('-')[0] === preferred) || 'en'
}

let language = getInitialLanguage()

export const getLanguage = () => language

// The page must be rendered again after this
export function setLanguage(lang) {
    language = lang
}

export function saveLanguage(lang) {
    try {
        localStorage.setItem(STORAGE_KEY, lang)
    } catch (e) {
        // The choice only lasts until the page is reloaded
    }
}

export const getMessages = (lang = language) => MESSAGES[lang]

// Unknown messages stay in English: they still help someone reporting a problem.
export function serverText(message) {
    if (typeof message !== 'string' || !message) return message
    const t = getMessages()
    if (/failed to fetch|networkerror|load failed/i.test(message)) return t.request_failed
    const text = message.replace(/^Configuration validation failed: /, '')
    if (language === 'en') return text
    if (SERVER_KEYS.has(text)) return t.server[SERVER_KEYS.get(text)]
    for (const [key, pattern] of Object.entries(SERVER_PATTERNS)) {
        const match = pattern.exec(text)
        if (!match) continue
        const translated = t.server[key]
        if (typeof translated === 'string') return translated
        return translated(Object.fromEntries(Object.entries(match.groups).map(([name, value]) => [name, serverValue(name, value)])))
    }
    return text
}

// The server numbers the saved guests in English: "Guest 1 · Name", "Ubisoft profile 2 · Name"
export const guestLabel = (name) => name.replace(/^(Guest|Ubisoft profile) (\d+)(?= ·|$)/, (_, kind, number) =>
    kind === 'Guest' ? getMessages().guest_name({number}) : getMessages().guest_ubisoft({number}))
