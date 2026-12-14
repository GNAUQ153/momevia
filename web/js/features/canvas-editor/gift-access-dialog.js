// Hộp thoại quyền xem/gửi/đọc quà, tách khỏi vòng đời lưu Canvas Designer.
// Dữ liệu chọn chỉ là đầu vào của API; máy chủ vẫn phải kiểm tra quyền.
import { validGiftPassword } from "../../shared/gift-password.js";
import { cardRsvpEnabled, cardRsvpSchedule } from '../../shared/card-studio/model.js';
import { setText, t } from "../../core/i18n.js";
import { field, node, requiredMark, select, trapDialog } from "./dom.js";
import { createGiftRosterEditor } from './gift-roster-editor.js';

export function replyChoices(design) {
  if (design?.items?.card?.enabled === false) return { send: 'disabled', reason: 'editor.access.noCard' };
  if (design?.mode === 'invitation') {
    if (!cardRsvpEnabled(design)) return { send: 'disabled', reason: 'editor.access.noRsvp' };
    const schedule = cardRsvpSchedule(design);
    if (!schedule) return { send: 'disabled', reason: 'cardStudio.replyCard.dateRequired' };
    if (Date.parse(schedule.eventAt) <= Date.now()) return { send: 'disabled', reason: 'rsvp.closed' };
    return { send: design.replyCard?.enabled ? 'link' : '' };
  }
  const enabled = design?.event?.reply;
  return { send: enabled == null ? '' : enabled ? 'link' : 'disabled' };
}

export function openGiftAccessDialog({ message, signal, dialogs, document: designDocument, deliveryDraft }) {
  // Khi route đã đóng, không mở modal hoặc giữ Promise chưa giải quyết.
  if (signal?.aborted) return Promise.resolve(null);
  const lifetime = new AbortController();
  const choose = ["", message("editor.access.choose")];
  const design = designDocument?.cardStudio;
  const attendance = design?.mode === 'invitation' || Boolean(designDocument?.invitation);
  const choices = replyChoices(design);
  const sendField = select(message(attendance ? "editor.access.attendance" : "editor.access.send"), "send", choices.send, [
    choose, ["link", message("editor.access.enabled")],
    ["disabled", message(attendance ? "editor.access.noAttendance" : "editor.access.disabled")],
  ]);
  const readField = select(message("editor.access.read"), "read", "", [
    choose, ["sender", message("editor.access.sender")], ["link", message("editor.access.anyReader")],
  ]);
  const send = sendField.querySelector("select");
  const read = readField.querySelector("select");
  const replyNote = node('p', { class: 'gift-access-note', role: 'status' });
  const rosterNote = node('p', { class: 'gift-access-note' }, message('editor.access.sharedLink'));
  const roster = createGiftRosterEditor(deliveryDraft, lifetime.signal);
  const modes = ['single', 'roster'].map(mode => {
    const radio = node('input', { type: 'radio', name: 'delivery-mode', value: mode });
    radio.checked = deliveryDraft.mode === mode;
    return node('label', {}, radio, node('span', {}, message(`delivery.${mode}`)));
  });
  const protect = node('input', { type: 'checkbox', 'aria-controls': 'gift-password-field' });
  const protectionLabel = node('span');
  const password = node('input', {
    type: 'password', autocomplete: 'new-password', required: '', spellcheck: 'false',
    placeholder: message('gift.password.placeholder'), disabled: true,
  });
  const passwordField = field(message('gift.password.label'), password);
  passwordField.id = 'gift-password-field';
  passwordField.hidden = true;
  passwordField.firstElementChild.append(requiredMark());
  const form = node("form", {},
    node("h2", {}, message("editor.access.title")),
    node('fieldset', { class: 'gift-delivery-mode' }, node('legend', { class: 'visually-hidden' }, message('delivery.title')),
      node('div', {}, ...modes)),
    roster.root,
    rosterNote,
    node("div", { class: "gift-access-permissions" }, sendField, readField),
    replyNote,
    node("div", { class: "gift-access-password" },
      node("label", { class: "gift-access-toggle" }, protect, protectionLabel), passwordField),
    node("div", { class: "gift-access-actions" },
      node("button", { type: "button", 'data-access-back': '' }, message("editor.actions.back")),
      node("button", { type: "submit", class: "editor-primary" }, message("editor.access.publish"))),
  );
  for (const control of [send, read]) {
    const caption = control.closest('label').querySelector('span');
    caption.id = `gift-access-label-${control.dataset.editorField}`;
    caption.append(requiredMark());
    control.setAttribute('aria-labelledby', caption.id);
    control.options[0].hidden = true;
    control.options[0].disabled = true;
    control.required = true;
  }
  send.disabled = Boolean(choices.reason);
  const updateRead = () => {
    const enabled = !attendance && send.value === "link";
    readField.hidden = !enabled;
    read.disabled = !enabled;
    read.required = enabled;
    const hint = choices.reason ?? (attendance && send.value === 'link' ? 'editor.access.privateRsvp' : null);
    replyNote.hidden = !hint;
    if (hint) setText(replyNote, message(hint));
  };
  send.addEventListener("change", updateRead, { signal: lifetime.signal });
  updateRead();
  const validatePassword = () => password.setCustomValidity(
    password.value && !validGiftPassword(password.value) ? t('gift.password.length') : ''
  );
  protect.addEventListener('change', () => {
    passwordField.hidden = password.disabled = !protect.checked;
    if (!protect.checked) password.value = '';
    validatePassword();
  }, { signal: lifetime.signal });
  password.addEventListener('input', validatePassword, { signal: lifetime.signal });
  const dialog = node("dialog", {
    class: "editor-preview-dialog gift-access-dialog",
    "aria-label": message("editor.access.title"),
  }, form);
  const updateDelivery = () => {
    roster.root.hidden = deliveryDraft.mode !== 'roster';
    rosterNote.hidden = roster.root.hidden;
    dialog.classList.toggle('gift-access-dialog--roster', !roster.root.hidden);
    setText(protectionLabel, message(roster.root.hidden ? 'gift.password.optional' : 'delivery.commonPassword'));
  };
  for (const label of modes) {
    const radio = label.querySelector('input');
    radio.addEventListener('change', () => { deliveryDraft.mode = radio.value; updateDelivery(); }, { signal: lifetime.signal });
  }
  updateDelivery();

  return new Promise(resolve => {
    let result = null;
    let closed = false;
    document.body.append(dialog);
    dialogs.add(dialog);
    const closeDialog = trapDialog(dialog, () => {
      if (closed) return;
      closed = true;
      dialogs.delete(dialog);
      resolve(result);
    }, { signal, lifetime });
    const close = () => {
      if (!closed) closeDialog();
    };
    form.querySelector('[data-access-back]').addEventListener("click", close, { signal: lifetime.signal });
    form.addEventListener("submit", event => {
      event.preventDefault();
      validatePassword();
      if (!form.reportValidity()) return;
      const access = { open: "link", send: send.value, read: read.disabled ? "sender" : read.value };
      const rows = deliveryDraft.mode === 'roster' ? roster.read() : null;
      if (deliveryDraft.mode === 'roster' && !rows) return;
      result = { access, delivery: { mode: deliveryDraft.mode, ...(rows ? { rows } : {}) },
        ...(protect.checked ? { password: password.value } : {}) };
      password.value = '';
      close();
    }, { signal: lifetime.signal });
  });
}
