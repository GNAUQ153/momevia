import { attr, isMessage, setAttr, setText } from '../core/i18n.js';
import { escapeHtml } from '../shared/locale.js';

const controlClass = (base, extra) => extra ? base + ' ' + extra : base;

export function controlAttributes(attributes) {
  return Object.entries(attributes).flatMap(([name, value]) => {
    if (value == null || value === false) return [];
    if (value === true) return [name];
    return [isMessage(value) ? attr(name, value.key, value.params) : `${name}="${escapeHtml(value)}"`];
  }).join(' ');
}

// Content is the caller's localized or escaped markup. Attribute values are escaped here.
export function buttonMarkup({ class: className, type = 'button', ...attrs }, content) {
  return `<button ${controlAttributes({ class: controlClass('app-button', className), type, ...attrs })}>${content}</button>`;
}

export function inputMarkup({ class: className, ...attrs }) {
  return `<input ${controlAttributes({ class: controlClass('app-input', className), ...attrs })}>`;
}

export function textareaMarkup({ class: className, ...attrs }, value = '') {
  return `<textarea ${controlAttributes({ class: controlClass('app-input', className), ...attrs })}>${escapeHtml(value)}</textarea>`;
}

export function fieldMarkup(label, control) {
  return `<label class="field"><span>${label}</span>${control}</label>`;
}

export function createNode(tag, { ownerDocument = globalThis.document, ...attrs } = {}, ...children) {
  const element = ownerDocument.createElement(tag);
  for (const [name, value] of Object.entries(attrs)) {
    if (name === 'class') element.className = value;
    else if (name === 'text') setText(element, value);
    else if (name === 'value') element.value = value;
    else if (['checked', 'disabled', 'hidden'].includes(name)) element[name] = Boolean(value);
    else if (value != null) setAttr(element, name, value);
  }
  for (const child of children) {
    if (isMessage(child)) {
      const label = ownerDocument.createTextNode('');
      setText(label, child);
      element.append(label);
    } else if (child != null) element.append(child);
  }
  return element;
}

export function createButton({ class: className, type = 'button', ...attrs }, ...children) {
  return createNode('button', { class: controlClass('app-button', className), type, ...attrs }, ...children);
}

export function createTextControl({ class: className, multiline, ...attrs }) {
  return createNode(multiline ? 'textarea' : 'input', { class: controlClass('app-input', className), ...attrs });
}
