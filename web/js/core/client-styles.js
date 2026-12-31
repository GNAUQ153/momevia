import { message } from './i18n.js';
let pending;
export function readerStylesActive(link = document.getElementById('app-fonts')) {
    return Boolean(link?.dataset.readerCss && !link.disabled && link.getAttribute('href') === link.dataset.readerCss);
}

export function ensureFullStyles({ reader = false, home = false } = {}) {
    const initial = document.getElementById('app-fonts'), full = initial?.dataset.fullCss;
    if (!full || initial.getAttribute('href') === full || document.querySelector('[data-full-styles-ready]')) return Promise.resolve();
    if (home && initial.getAttribute('href') === initial.dataset.homeCss) return Promise.resolve();
    if (reader && readerStylesActive(initial)) {
        try {
            if (initial.sheet?.cssRules.length) return Promise.resolve();
        } catch { /* A failed load can expose a stylesheet whose rules are inaccessible. */ }
    }
    return pending ??= new Promise((resolve, reject) => {
        const link = document.createElement('link'); link.rel = 'stylesheet'; link.href = full;
        link.addEventListener('load', () => {
            link.dataset.fullStylesReady = '';
            if (readerStylesActive(initial)) initial.disabled = true;
            resolve();
        }, { once: true });
        link.addEventListener('error', () => { link.remove(); pending = null; reject(Object.assign(new Error('Unable to load page styles'), { translation: message('system.error.request') })); }, { once: true }); document.head.append(link);
    });
}
