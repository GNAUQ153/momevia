// Hộp thoại quyền xem/gửi/đọc quà, tách khỏi vòng đời lưu Canvas Designer.
// Dữ liệu chọn chỉ là đầu vào của API; máy chủ vẫn phải kiểm tra quyền.
import { giftLinkDescriptionKeys } from "../../shared/gift-permissions.js";
import { validGiftPassword } from "../../shared/gift-password.js";
import { setText, t } from "../../core/i18n.js";
import { field, node, requiredMark, select, trapDialog } from "./dom.js";
import { createGiftRosterEditor } from './gift-roster-editor.js';

const options = {
  open: new Set(["link", "invite"]),
  send: new Set(["link", "invite", "disabled"]),
  read: new Set(["link", "invite", "sender"]),
};

export function isValidGiftAccess(value) {
  return Boolean(value && typeof value === "object" &&
    Object.keys(value).length === 3 &&
    Object.entries(options).every(([key, allowed]) => allowed.has(value[key])));
}

export function giftAccessDescriptions(access, passwordProtected = false) {
  if (!isValidGiftAccess(access)) return [];
  const descriptions = [{
    key: "editor.interface.normalLink",
    description: { format: "sentences", keys: giftLinkDescriptionKeys(access, false, passwordProtected) },
  }];
  if (Object.values(access).includes("invite")) {
    descriptions.push({
      key: "editor.interface.inviteLink",
      description: { format: "sentences", keys: giftLinkDescriptionKeys(access, true, passwordProtected) },
    });
  }
  return descriptions;
}

export function openGiftAccessDialog({ message, signal, dialogs, document: designDocument, deliveryDraft }) {
  // Khi route đã đóng, không mở modal hoặc giữ Promise chưa giải quyết.
  if (signal?.aborted) return Promise.resolve(null);
  const lifetime = new AbortController();
  const choose = ["", message("editor.access.choose")];
  const link = ["link", message("editor.access.link")];
  const invite = ["invite", message("editor.access.invite")];
  const descriptions = node("div");
  const linkDetails = node("details", { class: "gift-access-details", hidden: true },
    node("summary", {}, message("editor.access.compareLinks")), descriptions);
  const attendance = Boolean(designDocument?.invitation);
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
    node("div", { class: "gift-access-permissions" },
      select(message("editor.access.open"), "open", "", [choose, link, invite]),
      select(message(attendance ? "recipient.publish.sendBoth" : "editor.access.send"), "send", "", [choose, link, invite,
        ["disabled", message(attendance ? "recipient.publish.disableBoth" : "editor.access.disabled")]]),
      select(message("editor.access.read"), "read", "", [choose, link, invite, ["sender", message("editor.access.sender")]])),
    node("div", { class: "gift-access-password" },
      node("label", { class: "gift-access-toggle" }, protect, protectionLabel), passwordField),
    linkDetails,
    node("div", { class: "gift-access-actions" },
      node("button", { type: "button", 'data-access-back': '' }, message("editor.actions.back")),
      node("button", { type: "submit", class: "editor-primary" }, message("editor.access.publish"))),
  );
  const controls = [...form.querySelectorAll("select")];
  for (const control of controls) {
    const caption = control.closest('label').querySelector('span');
    caption.id = `gift-access-label-${control.dataset.editorField}`;
    caption.append(requiredMark());
    control.setAttribute('aria-labelledby', caption.id);
    control.required = true;
  }
  const validatePassword = () => password.setCustomValidity(
    password.value && !validGiftPassword(password.value) ? t('gift.password.length') : ''
  );
  protect.addEventListener('change', () => {
    passwordField.hidden = password.disabled = !protect.checked;
    if (!protect.checked) password.value = '';
    validatePassword();
  }, { signal: lifetime.signal });
  password.addEventListener('input', validatePassword, { signal: lifetime.signal });
  const selection = () => Object.fromEntries(controls.map(control => [control.dataset.editorField, control.value]));
  form.addEventListener("change", () => {
    const access = selection();
    linkDetails.hidden = !isValidGiftAccess(access) || !Object.values(access).includes('invite');
    if (linkDetails.hidden) { linkDetails.open = false; return; }
    descriptions.replaceChildren(...giftAccessDescriptions(access, protect.checked).map(item =>
      node("p", {}, message(item.key, { description: item.description }))));
  }, { signal: lifetime.signal });
  const dialog = node("dialog", {
    class: "editor-preview-dialog gift-access-dialog",
    "aria-label": message("editor.access.title"),
  }, form);
  const updateDelivery = () => {
    roster.root.hidden = deliveryDraft.mode !== 'roster';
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
      if (!password.reportValidity()) return;
      const access = selection();
      if (!isValidGiftAccess(access)) return;
      const rows = deliveryDraft.mode === 'roster' ? roster.read() : null;
      if (deliveryDraft.mode === 'roster' && !rows) return;
      result = { access, delivery: { mode: deliveryDraft.mode, ...(rows ? { rows } : {}) },
        ...(protect.checked ? { password: password.value } : {}) };
      password.value = '';
      close();
    }, { signal: lifetime.signal });
  });
}
