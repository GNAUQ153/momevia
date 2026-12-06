import { setText } from '../core/i18n.js';
import { controlAttributes, createNode } from './controls.js';

const selectClass = 'app-select';

// Option markup comes from the caller's localized and escaped template.
export function selectMarkup({ class: className, ...attributes }, options = '') {
  const classes = className ? selectClass + ' ' + className : selectClass;
  return `<select ${controlAttributes({ class: classes, ...attributes })}>${options}</select>`;
}

export function setSelectOptions(select, options) {
  select.replaceChildren(...options.map(([value, text]) => {
    const option = select.ownerDocument.createElement('option');
    option.value = String(value);
    setText(option, text);
    return option;
  }));
}

export function selectControl({ label, options = [], value, onChange }) {
  const select = createNode('select', { class: selectClass, 'aria-label': label });
  setSelectOptions(select, options);
  if (value != null) select.value = String(value);
  if (onChange) select.addEventListener('change', () => onChange(select.value, select));
  return select;
}
