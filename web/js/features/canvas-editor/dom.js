import { icon } from "../../ui/icons.js";
import { createButton, createNode as node, createTextControl } from "../../ui/controls.js";
import { selectControl } from "../../ui/select.js";

export { node };

export const requiredMark = () => node('span', { class: 'editor-required-mark', 'aria-hidden': 'true' }, ' *');

export const button = (text, action, attrs = {}) =>
  createButton({ "data-editor-action": action, ...attrs }, text);
export function iconButton(label, action, symbol, attrs = {}) {
  const { class: className = "", ...attributes } = attrs;
  const control = button("", action, {
    class: `editor-icon-button ${className}`,
    "aria-label": label,
    title: label,
    ...attributes,
  });
  control.innerHTML = icon(symbol, 18);
  return control;
}
export function field(label, input) {
  return node(
    "label",
    { class: "editor-field" },
    node("span", {}, label),
    input,
  );
}
export function input(label, name, value, { type = "text", ...attrs } = {}) {
  return field(
    label,
    createTextControl({
      type,
      "data-editor-field": name,
      value: value ?? "",
      ...attrs,
    }),
  );
}
export function select(label, name, value, options) {
  const control = selectControl({ value: value ?? "", options });
  control.dataset.editorField = name;
  return field(label, control);
}
// Mỗi dialog có vòng đời riêng, không giữ listener đến hết vòng đời Editor.
export function trapDialog(dialog, onClose, { signal, lifetime = new AbortController() } = {}) {
  const previous = document.activeElement;
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    signal?.removeEventListener("abort", close);
    lifetime.abort();
    try {
      if (dialog.open) dialog.close();
      dialog.remove();
      if (!signal?.aborted && previous?.isConnected) previous.focus();
    } finally {
      onClose?.();
    }
  };
  if (signal?.aborted) {
    close();
    return close;
  }
  try {
    dialog.showModal();
    dialog.addEventListener("cancel", (event) => {
      event.preventDefault();
      close();
    }, { signal: lifetime.signal });
    dialog.addEventListener("close", close, { signal: lifetime.signal });
    signal?.addEventListener("abort", close, { once: true });
  } catch (error) {
    close();
    throw error;
  }
  return close;
}
