import { message } from '../../../core/i18n.js';
import { field, node, trapDialog } from '../../canvas-editor/dom.js';
import { selectControl } from '../../../ui/select.js';

export function chooseSetPublishReason(title, reasons, signal) {
  const copy = key => message('admin.studioCatalog.' + key);
  const reason = selectControl({ label: copy('reason'), options: [['', ''], ...reasons.map(code => [code, copy('reason.' + code)])] });
  reason.name = 'reason';
  reason.required = true;
  const cancel = node('button', { class: 'btn btn--outline', type: 'button' }, message('common.actions.close'));
  const form = node('form', {}, node('h2', { id: 'set-publish-title' }, copy('publishTemplate')), node('p', {}, title),
    field(copy('reason'), reason), node('div', { class: 'catalog-entry-actions' }, cancel,
      node('button', { class: 'btn btn--dark', type: 'submit' }, copy('publishTemplate'))));
  const dialog = node('dialog', { class: 'catalog-command-dialog', 'aria-labelledby': 'set-publish-title' }, form);
  document.body.append(dialog);
  return new Promise(resolve => {
    let selected = null;
    const close = trapDialog(dialog, () => resolve(selected), { signal });
    form.addEventListener('submit', event => { event.preventDefault(); selected = reason.value; close(); });
    cancel.addEventListener('click', close);
    reason.focus();
  });
}
