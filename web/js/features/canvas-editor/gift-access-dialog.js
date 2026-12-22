// Hộp thoại quyền xem/gửi/đọc quà, tách khỏi vòng đời lưu Canvas Designer.
// Dữ liệu chọn chỉ là đầu vào của API; máy chủ vẫn phải kiểm tra quyền.
import { validGiftPassword } from "../../shared/gift-password.js";
import { cardRsvpEnabled, cardRsvpSchedule } from '../../shared/card-studio/model.js';
import { setText, t } from "../../core/i18n.js";
import { field, node, requiredMark, select, trapDialog } from "./dom.js";
import { createGiftRosterEditor } from './roster/gift-roster-editor.js';

// Giữ các dòng đang soạn khi quay lại hộp thoại, trừ khi đã đổi cách ghi tên hoặc nhập danh sách khác trong Studio.
export function deliveryDraftFor(personalization, previous) {
  const source = JSON.stringify(personalization ?? null);
  if (previous?.source === source) return previous;
  const names = personalization?.mode === 'list' ? personalization.names ?? [] : [];
  return { source, mode: names.length ? 'roster' : 'single',
    rows: names.map(({ name }) => ({ name, displayName: '', password: '' })) };
}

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

// inbox: hộp thư ẩn danh đích ({ displayName }) khi người gửi đi từ /to/:code; null khi gửi thiệp thường.
export function openGiftAccessDialog({ message, signal, dialogs, document: designDocument, assetUrl, deliveryDraft, inbox = null }) {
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
  const selfNote = node('p', { class: 'gift-access-note' }, message('editor.access.selfName'));
  const reviewNote = node('p', { class: 'gift-access-note' }, message('editor.access.reviewNames'));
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
  // Gửi ẩn danh: máy chủ thay tên người gửi trên thiệp bằng bí danh. Thiệp chưa có tên thì luôn ẩn danh.
  const signer = designDocument?.bindings?.senderName?.value?.trim();
  const anonymous = node('input', { type: 'checkbox', checked: Boolean(inbox) || !signer, disabled: !signer });
  const roster = createGiftRosterEditor(deliveryDraft, lifetime.signal, designDocument, assetUrl, anonymous);
  const deliver = node('input', { type: 'checkbox', checked: Boolean(inbox) });
  const inboxBlock = inbox ? node('div', { class: 'gift-access-inbox' },
    node('label', { class: 'gift-access-toggle' }, deliver, node('span', {}, message('inbox.dialog.deliver', { name: inbox.displayName }))),
    node('p', { class: 'gift-access-note' }, message('inbox.dialog.note'))) : null;
  const anonymousBlock = node('div', { class: 'gift-access-anonymous' },
    node('label', { class: 'gift-access-toggle' }, anonymous, node('span', {}, message('inbox.dialog.anonymous'))),
    node('p', { class: 'gift-access-note' }, signer
      ? message('inbox.dialog.anonymousHint', { signer: { format: 'message', key: 'inbox.anonymousSigner' } })
      : message('inbox.dialog.needName')));
  passwordField.id = 'gift-password-field';
  passwordField.hidden = true;
  passwordField.firstElementChild.append(requiredMark());
  const form = node("form", {},
    node("h2", {}, message("editor.access.title")),
    inboxBlock,
    anonymousBlock,
    node('fieldset', { class: 'gift-delivery-mode' }, node('legend', { class: 'visually-hidden' }, message('delivery.title')),
      node('div', {}, ...modes)),
    roster.root,
    rosterNote,
    selfNote,
    reviewNote,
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
    control.addEventListener('invalid', () => {
      control.setCustomValidity(t('editor.access.requiredChoice'));
    }, { signal: lifetime.signal });
    control.addEventListener('change', () => control.setCustomValidity(''), { signal: lifetime.signal });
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
  const modeField = form.querySelector('.gift-delivery-mode');
  const passwordBlock = form.querySelector('.gift-access-password');
  const selfEntry = () => !deliver.checked && deliveryDraft.mode === 'single' && designDocument?.personalization?.mode === 'self';
  const linkOption = read.querySelector('option[value="link"]');
  let receiptScoped = false;
  const updateDelivery = () => {
    // Hộp thư mở thiệp bằng link thường: không chọn danh sách người nhận hay mật khẩu.
    const toInbox = deliver.checked;
    if (toInbox) {
      deliveryDraft.mode = 'single';
      for (const label of modes) label.querySelector('input').checked = label.querySelector('input').value === 'single';
      protect.checked = false;
      passwordField.hidden = password.disabled = true;
      password.value = '';
    }
    modeField.hidden = passwordBlock.hidden = toInbox;
    roster.root.hidden = deliveryDraft.mode !== 'roster';
    roster.preview?.update();
    rosterNote.hidden = roster.root.hidden;
    selfNote.hidden = !selfEntry();
    const scoped = !selfNote.hidden || !roster.root.hidden;
    reviewNote.hidden = !scoped;
    // Khi chuyển sang liên kết chung, không tự mở rộng quyền đọc của từng khách.
    if (receiptScoped && !scoped && read.value === 'link') read.value = '';
    receiptScoped = scoped;
    setText(linkOption, message(scoped ? 'editor.access.sameRecipient' : 'editor.access.anyReader'));
    dialog.classList.toggle('gift-access-dialog--roster', !roster.root.hidden);
    setText(protectionLabel, message(roster.root.hidden ? 'gift.password.optional' : 'delivery.commonPassword'));
  };
  for (const label of modes) {
    const radio = label.querySelector('input');
    radio.addEventListener('change', () => { deliveryDraft.mode = radio.value; updateDelivery(); }, { signal: lifetime.signal });
  }
  deliver.addEventListener('change', updateDelivery, { signal: lifetime.signal });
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
    let reviewing = false;
    form.addEventListener("submit", async event => {
      event.preventDefault();
      validatePassword();
      if (reviewing || !form.reportValidity()) return;
      let rows = deliveryDraft.mode === 'roster' ? roster.read() : null;
      if (deliveryDraft.mode === 'roster' && !rows) return;
      if (rows && roster.preview) {
        reviewing = true;
        const submit = form.querySelector('[type="submit"]');
        submit.disabled = true;
        try {
          if (!await roster.preview.confirm() || closed) return;
        } finally {
          submit.disabled = reviewing = false;
        }
        if (deliveryDraft.mode !== 'roster' || !form.reportValidity()) return;
        // Mật khẩu có thể đã được sửa trong lúc kiểm tra bố cục.
        rows = roster.read();
        if (!rows) return;
      }
      const access = { open: "link", send: send.value, read: read.disabled ? "sender" : read.value };
      // Không truyền delivery để máy chủ dùng chế độ self của bản nháp. Single luôn ép tên thủ công.
      const delivery = { mode: deliveryDraft.mode, ...(rows ? { rows } : {}) };
      result = { access, ...(selfEntry() ? {} : { delivery }),
        ...(protect.checked ? { password: password.value } : {}), anonymous: anonymous.checked, inbox: deliver.checked };
      password.value = '';
      close();
    }, { signal: lifetime.signal });
  });
}
