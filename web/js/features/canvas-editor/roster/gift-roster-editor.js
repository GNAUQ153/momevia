import { message, setText, t } from '../../../core/i18n.js';
import { createRosterPreview } from './roster-preview.js';
import { rosterIssues } from '../../../shared/delivery/gift-delivery.js';
import { RECIPIENT_LIMIT } from '../../../shared/delivery/recipient-naming.js';
import { readRecipientFile, recipientFileAccept } from '../../gifts/recipient-import.js';
import { field, node, requiredMark } from '../dom.js';
import { createButton, createTextControl } from '../../../ui/controls.js';

const columns = [
  ['name', 'delivery.openingName', 60],
  ['displayName', 'delivery.displayName', 60],
  ['password', 'delivery.privatePassword', 128],
];

export function createGiftRosterEditor(draft, signal, designDocument, assetUrl, anonymous) {
  const list = node('div', { class: 'gift-roster__rows' });
  const heading = node('div', { class: 'gift-roster__head', 'aria-hidden': 'true' },
    ...columns.map(([key, label]) => node('span', {}, message(label), key === 'name' ? requiredMark() : null)));
  const status = node('p', { class: 'gift-roster__status', role: 'status' });
  const fileStatus = node('p', { class: 'gift-roster__status', role: 'status' });
  const file = node('input', { type: 'file', accept: recipientFileAccept, hidden: true });
  const upload = createButton({ class: 'btn btn--outline', 'aria-describedby': 'gift-roster-file-help' }, message('delivery.upload'));
  const add = createButton({ class: 'btn btn--outline', 'data-roster-add': '' }, message('delivery.add'));
  const template = node('a', { href: '/assets/recipient-template.xlsx', download: 'momevia-nguoi-nhan.xlsx' }, message('delivery.template'));
  const root = node('section', { class: 'gift-roster', hidden: true },
    // Hai nút cùng cấp đứng cạnh nhau; link tải mẫu nằm chung dòng gợi ý định dạng file.
    node('div', { class: 'gift-roster__tools' }, file, add, upload),
    node('p', { class: 'gift-roster__help' }, template, ' · ',
      node('span', { id: 'gift-roster-file-help' }, message('delivery.fileHelp'))),
    fileStatus, node('div', { class: 'gift-roster__grid' }, heading, list), status);
  const rows = draft.rows;
  const preview = createRosterPreview(designDocument, assetUrl, rows, signal, anonymous);
  if (preview) root.append(preview.root);
  const rendered = [];
  let reading = false;

  function validate({ showEmpty = false, layoutChanged = true } = {}) {
    const issues = rosterIssues(rows);
    for (const [index, view] of rendered.entries()) {
      const row = rows[index];
      const issue = !showEmpty && !row.name && !row.displayName && !row.password && !view.touched ? '' : issues[index];
      if (view.issue === issue) continue;
      view.issue = issue;
      const invalidFields = issue === 'gift.password.length' ? ['password']
        : ['delivery.duplicate', 'delivery.ambiguousName'].includes(issue) ? ['name'] : issue ? ['name', 'displayName'] : [];
      for (const [key, input] of Object.entries(view.inputs)) {
        input.setAttribute('aria-invalid', String(invalidFields.includes(key)));
      }
      view.root.classList.toggle('has-error', Boolean(issue));
      view.feedback.hidden = !issue;
      setText(view.feedback, issue ? message(issue) : '');
    }
    const duplicates = issues.filter(issue => issue === 'delivery.duplicate').length;
    const ambiguous = issues.filter(issue => issue === 'delivery.ambiguousName').length;
    setText(status, ambiguous ? message('delivery.nameConflictCount', { count: ambiguous + duplicates })
      : duplicates ? message('delivery.duplicateCount', { count: duplicates }) : '');
    if (!showEmpty && layoutChanged) preview?.update();
    add.disabled = rows.length >= RECIPIENT_LIMIT;
    return issues.findIndex(Boolean);
  }

  function renderRow(row) {
    const inputs = {};
    const feedback = node('p', { id: `gift-roster-error-${crypto.randomUUID()}`, class: 'recipient-field-error', hidden: true });
    const view = { inputs, feedback, touched: false };
    const controls = columns.map(([key, label, max]) => {
      const input = createTextControl({ type: key === 'password' ? 'password' : 'text',
        value: row[key], maxlength: max, autocomplete: key === 'password' ? 'new-password' : 'off',
        'aria-required': key === 'name' ? 'true' : null,
        'aria-describedby': feedback.id });
      input.addEventListener('input', () => { row[key] = input.value; validate({ layoutChanged: key !== 'password' }); }, { signal });
      input.addEventListener('blur', () => { view.touched = true; validate({ layoutChanged: false }); }, { signal });
      inputs[key] = input;
      const control = field(message(label), input);
      if (key === 'name') control.firstElementChild.append(requiredMark());
      return control;
    });
    const remove = node('button', { type: 'button', class: 'btn btn--outline' }, message('delivery.remove'));
    remove.addEventListener('click', () => {
      const index = rows.indexOf(row);
      rows.splice(index, 1);
      rendered.splice(index, 1);
      view.root.remove();
      (rendered[index]?.inputs.name || rendered[index - 1]?.inputs.name || add).focus();
      validate();
    }, { signal });
    view.root = node('div', { class: 'gift-roster__row' }, ...controls, remove, feedback);
    rendered.push(view);
    list.append(view.root);
    return view;
  }
  rows.forEach(renderRow);
  add.addEventListener('click', () => {
    const row = { name: '', displayName: '', password: '' };
    rows.push(row);
    renderRow(row).inputs.name.focus();
    validate();
  }, { signal });
  upload.addEventListener('click', () => file.click(), { signal });
  file.addEventListener('change', async () => {
    const selected = file.files[0];
    if (!selected) return;
    reading = file.disabled = upload.disabled = true;
    fileStatus.classList.add('visually-hidden');
    setText(fileStatus, message('recipient.reading'));
    try {
      const imported = await readRecipientFile(selected);
      if (signal.aborted) return;
      if (rows.length + imported.length > RECIPIENT_LIMIT) throw new Error('recipient.error.rows');
      rows.push(...imported);
      for (const row of imported) renderRow(row).touched = true;
      validate();
      setText(fileStatus, message('delivery.imported', { count: imported.length }));
    } catch (error) {
      if (!signal.aborted) {
        fileStatus.classList.remove('visually-hidden');
        setText(fileStatus, message(/^(recipient\.error\.|delivery\.file(?:Header|Error)$)/u.test(error.message) ? error.message : 'delivery.fileError'));
      }
    } finally {
      reading = file.disabled = upload.disabled = false;
      file.value = '';
    }
  }, { signal });
  validate();

  return { root, preview, read() {
    if (reading) return null;
    if (!rows.length) {
      setText(status, message('delivery.empty'));
      add.focus();
      return null;
    }
    const index = validate({ showEmpty: true });
    if (index < 0) return rows.map(row => ({ ...row }));
    const view = rendered[index];
    const field = view.root.querySelector('[aria-invalid="true"]');
    field?.focus();
    if (!field) setText(status, t('recipient.error.list'));
    return null;
  } };
}
