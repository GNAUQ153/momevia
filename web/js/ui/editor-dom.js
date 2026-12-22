import { icon } from "./icons.js";
import { createButton, createNode as node } from "./controls.js";

export { node };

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
