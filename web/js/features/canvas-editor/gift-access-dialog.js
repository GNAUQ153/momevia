// Hộp thoại quyền xem/gửi/đọc quà, tách khỏi vòng đời lưu Canvas Designer.
// Dữ liệu chọn chỉ là đầu vào của API; máy chủ vẫn phải kiểm tra quyền.
import { validGiftPassword } from "../../shared/gift-password.js";
import { cardRsvpEnabled, cardRsvpSchedule } from '../../shared/card-studio/model.js';
import { setAttr, setText, t } from "../../core/i18n.js";
import { icon } from "../../ui/icons.js";
import { node, requiredMark, select, trapDialog } from "./dom.js";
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

// Nhóm trong popup theo thứ tự người gửi cần quyết định: Người nhận → Hồi đáp → Bảo mật.
const section = (name, title, ...children) => node('section', { class: `gift-access-section gift-access-section--${name}`,
  'aria-labelledby': `gift-access-${name}` }, node('h3', { id: `gift-access-${name}` }, title), ...children);

// Công tắc bật/tắt vẫn là checkbox gốc cho trình đọc màn hình; CSS chỉ đổi hình dạng.
function toggle(input, label) {
  input.classList.add('gift-access-switch');
  return node('label', { class: 'gift-access-toggle' }, node('span', {}, label), input);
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
  const rosterNote = node('div', { class: 'gift-access-callout' },
    node('p', {}, message('editor.access.sharedLink')), node('p', {}, message('delivery.saveReminder')));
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
    id: 'gift-access-password', type: 'password', autocomplete: 'new-password', required: '', spellcheck: 'false',
    placeholder: message('gift.password.placeholder'), disabled: true, 'aria-describedby': 'gift-password-hint',
  });
  // Nút mắt giống ô mật khẩu ở trang đăng nhập: người gửi xem lại được mật khẩu vừa gõ trước khi chia sẻ.
  const reveal = node('button', { type: 'button', class: 'gift-access-reveal', 'aria-controls': 'gift-access-password' });
  const showPassword = visible => {
    password.type = visible ? 'text' : 'password';
    reveal.setAttribute('aria-pressed', String(visible));
    setAttr(reveal, 'aria-label', message(visible ? 'gift.password.hide' : 'gift.password.show'));
    reveal.innerHTML = icon(visible ? 'eye-off' : 'eye', 20);
  };
  showPassword(false);
  const passwordHint = node('p', { id: 'gift-password-hint', class: 'gift-access-hint' });
  const passwordField = node('div', { id: 'gift-password-field', class: 'gift-access-secret-field', hidden: true },
    node('label', { for: 'gift-access-password' }, message('gift.password.label'), requiredMark()),
    node('div', { class: 'gift-access-secret' }, password, reveal), passwordHint);
  // Gửi ẩn danh: máy chủ thay tên người gửi trên thiệp bằng bí danh. Thiệp chưa có tên thì luôn ẩn danh.
  const signer = designDocument?.bindings?.senderName?.value?.trim();
  const anonymous = node('input', { type: 'checkbox', checked: Boolean(inbox) || !signer, disabled: !signer });
  const roster = createGiftRosterEditor(deliveryDraft, lifetime.signal, designDocument, assetUrl, anonymous);
  const deliver = node('input', { type: 'checkbox', checked: Boolean(inbox) });
  const inboxBlock = inbox ? node('div', { class: 'gift-access-inbox' },
    toggle(deliver, message('inbox.dialog.deliver', { name: inbox.displayName })),
    node('p', { class: 'gift-access-hint' }, message('inbox.dialog.note'))) : null;
  // Lời dặn ẩn danh chỉ hiện khi bật, hoặc khi thiệp chưa có tên nên buộc phải ẩn danh.
  const anonymousHint = node('p', { class: 'gift-access-hint' }, signer
    ? message('inbox.dialog.anonymousHint', { signer: { format: 'message', key: 'inbox.anonymousSigner' } })
    : message('inbox.dialog.needName'));
  const anonymousBlock = node('div', { class: 'gift-access-option gift-access-anonymous' },
    toggle(anonymous, message('inbox.dialog.anonymous')), anonymousHint);
  const updateAnonymous = () => { anonymousHint.hidden = Boolean(signer) && !anonymous.checked; };
  anonymous.addEventListener('change', updateAnonymous, { signal: lifetime.signal });
  updateAnonymous();
  const modeField = node('fieldset', { class: 'gift-delivery-mode' },
    node('legend', { class: 'visually-hidden' }, message('delivery.title')), node('div', {}, ...modes));
  const recipients = section('recipients', message('editor.access.recipients'),
    modeField, selfNote, rosterNote, roster.root, reviewNote);
  const passwordBlock = node('div', { class: 'gift-access-option gift-access-password' },
    toggle(protect, protectionLabel), passwordField);
  const form = node("form", { class: 'gift-access-form' },
    node('header', { class: 'gift-access-head' }, node("h2", {}, message("editor.access.title"))),
    node('div', { class: 'gift-access-body' },
      inboxBlock,
      recipients,
      section('replies', message('editor.access.replies'),
        node("div", { class: "gift-access-permissions" }, sendField, readField), replyNote),
      section('privacy', message('editor.access.privacy'), passwordBlock, anonymousBlock)),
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
    if (!protect.checked) {
      password.value = '';
      showPassword(false);
    } else password.focus();
    validatePassword();
  }, { signal: lifetime.signal });
  reveal.addEventListener('click', () => {
    showPassword(password.type === 'password');
    password.focus();
  }, { signal: lifetime.signal });
  password.addEventListener('input', validatePassword, { signal: lifetime.signal });
  const dialog = node("dialog", {
    class: "editor-preview-dialog gift-access-dialog",
    "aria-label": message("editor.access.title"),
  }, form);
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
      showPassword(false);
    }
    recipients.hidden = passwordBlock.hidden = toInbox;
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
    setText(passwordHint, message(roster.root.hidden ? 'gift.password.hint' : 'delivery.commonPasswordHint'));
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
      showPassword(false);
      close();
    }, { signal: lifetime.signal });
  });
}
