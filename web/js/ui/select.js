import { setText } from '../core/i18n.js';
import { controlAttributes, createNode } from './controls.js';

const selectClass = 'app-select';

// Option markup comes from the caller's localized and escaped template.
export function selectMarkup({ class: className, ...attributes }, options = '') {
  const classes = className ? selectClass + ' ' + className : selectClass;
  return `<select ${controlAttributes({ class: classes, ...attributes })}>${options}</select>`;
}

// Phần tử thứ ba (nếu có) là tên nhóm: các lựa chọn liền nhau cùng tên nhóm gom vào một <optgroup>.
export function setSelectOptions(select, options) {
  const doc = select.ownerDocument;
  const nodes = [];
  let group = null;
  for (const [value, text, groupLabel] of options) {
    const option = doc.createElement('option');
    option.value = String(value);
    setText(option, text);
    if (!groupLabel) {
      group = null;
      nodes.push(option);
      continue;
    }
    if (group?.label !== groupLabel) {
      group = doc.createElement('optgroup');
      group.label = groupLabel;
      nodes.push(group);
    }
    group.append(option);
  }
  select.replaceChildren(...nodes);
}

export function selectControl({ label, options = [], value, onChange }) {
  const select = createNode('select', { class: selectClass, 'aria-label': label });
  setSelectOptions(select, options);
  if (value != null) select.value = String(value);
  if (onChange) select.addEventListener('change', () => onChange(select.value, select));
  return select;
}
