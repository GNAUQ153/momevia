import { createTextControl } from "../../ui/controls.js";
import { button, iconButton, node, trapDialog } from "../../ui/editor-dom.js";
import { selectControl } from "../../ui/select.js";

export { button, iconButton, node, trapDialog };

export const requiredMark = () => node('span', { class: 'editor-required-mark', 'aria-hidden': 'true' }, ' *');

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
