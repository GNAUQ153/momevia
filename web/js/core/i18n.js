import { currency, defaultLocale, displayCopy, isLocale, translateUi as translate, vi } from '../shared/locale.js';
import { markupBindings, textBindingMarker } from '../shared/markup-i18n.js';

const storageKey = 'momevia-locale';
const dictionaries = new Map([[defaultLocale, vi]]);
const pending = new Map();
const bindings = new WeakMap();
const listeners = new Set();
const messageType = Symbol('message');
let locale = defaultLocale;
let requestId = 0;
let selectedLocale = locale;

export const currentLocale = () => locale;
export const localeSelection = () => selectedLocale;
export const t = (key, params) => translate(dictionaries.get(locale), locale, key, params);
export function captureTranslator() {
  const capturedLocale = locale, dictionary = dictionaries.get(locale);
  return (key, params) => translate(dictionary, capturedLocale, key, params);
}
export const message = (key, params) => ({ [messageType]: true, key, params });
export const isMessage = value => Boolean(value?.[messageType]);
export function formatCurrency(value) {
  return currency(locale, value);
}

export function priceText(value) {
  return Number(value) === 0
    ? text('common.price.free') : text('common.price.value', { amount: { format: 'currency', value } });
}

// Financial totals keep zero distinct from a free product or missing data.
export function moneyText(value) {
  const numeric = typeof value === 'number' || (typeof value === 'string' && value.trim() !== '');
  return numeric && Number.isFinite(Number(value))
    ? text('common.price.value', { amount: { format: 'currency', value: Number(value) } })
    : text('common.values.noData');
}

export const { text, attr } = markupBindings(t);

function bind(node, name, value) {
  const entries = bindings.get(node) ?? new Map();
  if (isMessage(value)) entries.set(name, [value.key, value.params]);
  else entries.delete(name);
  if (entries.size) bindings.set(node, entries);
  else bindings.delete(node);
  return isMessage(value) ? t(value.key, value.params) : value;
}

export function setText(node, value) {
  node.textContent = displayCopy(bind(node, 'text', value));
}

export function setAttr(node, name, value) {
  node.removeAttribute(`data-i18n-${name}`);
  node.setAttribute(name, bind(node, name, value));
}

function applyBinding(node, name, key, params) {
  const translated = t(key, params);
  if (name === 'text') {
    const visible = displayCopy(translated);
    if (node.textContent !== visible) node.textContent = visible;
  } else if (node.getAttribute(name) !== translated) node.setAttribute(name, translated);
}

function updateDocument() {
  document.documentElement.lang = locale;
  const walker = document.createTreeWalker(document.documentElement, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_COMMENT | NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (node.nodeType === Node.COMMENT_NODE) {
      if (!node.data.startsWith(textBindingMarker)) continue;
      const [key, params] = JSON.parse(decodeURIComponent(node.data.slice(textBindingMarker.length)));
      const translated = displayCopy(t(key, params));
      if (node.nextSibling?.nodeType === Node.TEXT_NODE) node.nextSibling.data = translated;
      else node.after(document.createTextNode(translated));
      continue;
    }
    for (const { name, value } of node.attributes ?? []) {
      if (name === 'data-i18n') applyBinding(node, 'text', value);
      else if (name.startsWith('data-i18n-')) {
        const [key, params] = value.startsWith('%5B') ? JSON.parse(decodeURIComponent(value)) : [value];
        applyBinding(node, name.slice('data-i18n-'.length), key, params);
      }
    }
    for (const [name, [key, params]] of bindings.get(node) ?? []) applyBinding(node, name, key, params);
  }
  syncControls();
  for (const callback of listeners) callback();
}

async function loadDictionary(value) {
  if (dictionaries.has(value)) return;
  if (!pending.has(value)) pending.set(value, (async () => {
    const response = await fetch(`/assets/locales/${value}.json`, { cache: 'no-cache' });
    if (!response.ok) throw new Error(`Locale ${value}: HTTP ${response.status}`);
    const dictionary = await response.json();
    if (!dictionary || Array.isArray(dictionary) || typeof dictionary !== 'object')
      throw new Error(`Locale ${value}: expected a dictionary`);
    dictionaries.set(value, dictionary);
  })().finally(() => pending.delete(value)));
  await pending.get(value);
}

function syncControls(failed = false) {
  const select = document.querySelector('[data-locale-select]');
  if (!select) return;
  if (select.value !== selectedLocale) select.value = selectedLocale;
  select.closest('.locale-control').querySelector('[data-locale-error]').textContent =
    failed ? t('common.preferences.loadFailed') : '';
}

// Ngôn ngữ người dùng đã chọn, giữ cả trong bộ nhớ vì localStorage có thể bị chặn.
let preferred;

function rememberLocale(value) {
  preferred = value;
  try { localStorage.setItem(storageKey, value); } catch { /* Storage may be blocked. */ }
}

function storedLocale() {
  let stored;
  try { stored = localStorage.getItem(storageKey); } catch { /* Storage may be blocked. */ }
  return isLocale(stored) ? stored : undefined;
}

/** Ngôn ngữ người dùng chọn (không tính ngôn ngữ cố định của trang SEO đang xem). */
export function preferredLocale() {
  return storedLocale() ?? preferred ?? defaultLocale;
}

/** Ghi nhận lựa chọn ngôn ngữ rõ ràng (vd. bấm liên kết "English" trên trang SEO) mà không đổi giao diện ngay. */
export function preferLocale(value) {
  if (isLocale(value)) rememberLocale(value);
}

export async function selectLocale(value, { persist = true, isCurrent = () => true } = {}) {
  if (!isLocale(value)) return false;
  const id = ++requestId;
  selectedLocale = value;
  syncControls();
  try {
    await loadDictionary(value);
  } catch {
    if (id === requestId) {
      selectedLocale = locale;
      syncControls(isCurrent());
    }
    return false;
  }
  if (id !== requestId) return false;
  if (!isCurrent()) {
    selectedLocale = locale;
    syncControls();
    return false;
  }
  locale = value;
  if (persist) rememberLocale(value);
  updateDocument();
  return true;
}

export function onLocaleChange(callback) {
  listeners.add(callback);
  return () => listeners.delete(callback);
}

export function initializeLocale({ routeLocale = () => undefined, localeDestination = () => undefined } = {}) {
  document.addEventListener('change', event => {
    if (!event.target.matches('[data-locale-select]') || !isLocale(event.target.value)) return;
    const value = event.target.value;
    const destination = localeDestination(value);
    if (destination) {
      rememberLocale(value);
      location.assign(destination);
    } else if (!routeLocale()) void selectLocale(value);
  });
  window.addEventListener('storage', event => {
    if (!routeLocale() && (event.key === storageKey || event.key === null)) {
      void selectLocale(event.newValue ?? defaultLocale, { persist: false });
    }
  });
  // Khách mới vào thẳng trang SEO một ngôn ngữ (chưa từng chọn) thì giữ ngôn ngữ đó trong phiên, không lưu lại.
  preferred = storedLocale() ?? routeLocale();
  return selectLocale(routeLocale() ?? preferredLocale(), { persist: false });
}
