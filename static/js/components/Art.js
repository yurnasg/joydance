import { html } from '/js/utils.js';
import ActionIcon from '/js/components/ActionIcon.js';

const BATTERY_ICONS = ['battery-empty', 'battery-low', 'battery-medium', 'battery-high', 'battery-full']

export function BrandMark({ children }) {
    return html`
        <div class="brand">
            <svg class="brand-emblem" viewBox="0 0 64 64" aria-hidden="true">
                <g transform="translate(-1 0)">
                    <!-- Wrist-strap cord linking the bottom of the J loop to the rail eyelet -->
                    <path d="M 19.2 51.0 C 23.6 55.6, 31.8 54.6, 35.6 46.8"
                        fill="none" stroke="#9aa2b2" stroke-width="3.4" stroke-linecap="round" />

                    <!-- Continuous monochrome J loop (strap) -->
                    <path d="M 21.4 39.2 L 21.4 17.0 C 21.4 12.2, 27.4 12.2, 27.4 17.0 L 27.4 37.8 C 27.4 47.4, 20.0 52.8, 12.8 49.0 C 8.4 46.7, 9.0 40.2, 13.8 41.2 C 18.0 42.1, 21.4 45.2, 21.4 39.2 Z"
                        fill="none" stroke="#e4e7ee" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" />

                    <!-- Joy-Con strap rail -->
                    <path d="M 38.6 13.2 H 35.8 C 33.9 13.2, 32.6 14.8, 32.6 16.6 V 47.4 C 32.6 49.2, 33.9 50.8, 35.8 50.8 H 38.6 Z" fill="#7f8796" />
                    <circle cx="35.6" cy="46.8" r="1.5" fill="#121316" />

                    <!-- Right Joy-Con body forming the D -->
                    <path d="M 40.4 13.2 H 44.6 C 53 13.2, 57.8 19, 57.8 27.4 V 36.6 C 57.8 45, 53 50.8, 44.6 50.8 H 40.4 Z" fill="#e6e9ef" />
                    <!-- Face buttons (diamond layout) -->
                    <circle cx="48.3" cy="21.4" r="1.85" fill="#14161a" />
                    <circle cx="48.3" cy="29.6" r="1.85" fill="#14161a" />
                    <circle cx="44.2" cy="25.5" r="1.85" fill="#14161a" />
                    <circle cx="52.4" cy="25.5" r="1.85" fill="#14161a" />
                    <!-- Analog stick -->
                    <circle cx="48.3" cy="39.8" r="4.5" fill="#14161a" />
                    <circle cx="48.3" cy="39.8" r="2.7" fill="none" stroke="#6f7685" stroke-width="1.05" />
                </g>
            </svg>
            <h1 class="wordmark">JoyDance</h1>
            ${children}
        </div>
    `
}

export function CheckIcon() {
    return html`<${ActionIcon} name="check" class="icon-sm" />`
}

export function AlertIcon() {
    return html`<${ActionIcon} name="warning" class="icon-sm" />`
}

export function SyncIllustration() {
    return html`
        <svg class="sync-illustration" viewBox="0 0 96 64" aria-hidden="true">
            <rect x="28" y="8" width="40" height="48" rx="12" fill="rgba(255,255,255,0.04)" stroke="rgba(255,255,255,0.28)" stroke-width="1.5" />
            <line x1="68" y1="16" x2="68" y2="48" stroke="rgba(255,255,255,0.45)" stroke-width="2" />
            <circle class="sync-dot" cx="68" cy="32" r="5" fill="#f2c94c" />
            <circle class="sync-pulse" cx="68" cy="32" r="9" fill="none" stroke="#f2c94c" stroke-width="1.5" />
            <circle cx="48" cy="24" r="6" fill="rgba(255,255,255,0.16)" />
            <circle cx="48" cy="40" r="2.2" fill="rgba(255,255,255,0.24)" />
            <circle cx="42" cy="40" r="2.2" fill="rgba(255,255,255,0.24)" />
            <circle cx="54" cy="40" r="2.2" fill="rgba(255,255,255,0.24)" />
        </svg>
    `
}

export function Battery({ level, label, lowNote }) {
    const isLow = level <= 2
    return html`
        <span class="battery-wrap level-${level}">
            <span class="battery" role="img" aria-label=${label} title=${label}>
                <${ActionIcon} name=${BATTERY_ICONS[level] || 'battery-empty'} />
            </span>
            ${isLow && html`<span class="battery-low-text">${lowNote}</span>`}
        </span>
    `
}

export function StatusIndicator({ kind }) {
    if (kind == 'connected') {
        return html`<span class="status-badge status-connected" aria-hidden="true"><${CheckIcon} /></span>`
    }
    if (kind == 'progress' || kind == 'waiting') {
        return html`<span class="status-spinner" aria-hidden="true"></span>`
    }
    if (kind == 'error') {
        return html`<span class="status-badge status-error" aria-hidden="true"><${AlertIcon} /></span>`
    }
    return html`<span class="status-dot" aria-hidden="true"></span>`
}
