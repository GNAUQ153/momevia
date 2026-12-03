// Hộp thoại quyền xem/gửi/đọc quà, tách khỏi vòng đời lưu Canvas Designer.
// Dữ liệu chọn chỉ là đầu vào của API; máy chủ vẫn phải kiểm tra quyền.
import { giftLinkDescriptionKeys } from "../../shared/gift-permissions.js";
import { validGiftPassword } from "../../shared/gift-password.js";
import { t } from "../../core/i18n.js";
import { node, select, trapDialog } from "./dom.js";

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

export function openGiftAccessDialog({ message, signal, dialogs, document: designDocument }) {
  // Khi route đã đóng, không mở modal hoặc giữ Promise chưa giải quyết.
  if (signal?.aborted) return Promise.resolve(null);
  const lifetime = new AbortController();
  const choose = ["", message("editor.access.choose")];
  const link = ["link", message("editor.access.link")];
  const invite = ["invite", message("editor.access.invite")];
  const descriptions = node("div");
  const linkDetails = node("details", { class: "gift-access-details", hidden: true },
    node("summary", {}, message("editor.access.compareLinks")), descriptions);
  const invitation = Boolean(designDocument?.invitation);
  const attendance = invitation && ['self', 'list'].includes(designDocument?.personalization?.mode);
  const protect = node('input', { type: 'checkbox', 'aria-controls': 'gift-password-field' });
  const password = node('input', {
    id: 'gift-password-field', type: 'password', autocomplete: 'new-password', required: '', spellcheck: 'false',
    'aria-label': message('gift.password.setupLabel'), placeholder: message('gift.password.placeholder'), disabled: true, hidden: true,
  });
  const form = node("form", {},
    node("h2", {}, message("editor.access.title")),
    node("div", { class: "gift-access-permissions" },
      select(message("editor.access.open"), "open", "", [choose, link, invite]),
      select(message(attendance ? "recipient.publish.sendBoth" : "editor.access.send"), "send", "", [choose, link, invite,
        ["disabled", message(attendance ? "recipient.publish.disableBoth" : "editor.access.disabled")]]),
      select(message("editor.access.read"), "read", "", [choose, link, invite, ["sender", message("editor.access.sender")]])),
    invitation && !attendance ? node("p", { class: "gift-access-note" }, message('recipient.publish.noRsvp')) : null,
    node("div", { class: "gift-access-password" },
      node("label", { class: "gift-access-toggle" }, protect, message('gift.password.optional')), password),
    linkDetails,
    node("div", { class: "gift-access-actions" },
      node("button", { type: "button" }, message("editor.actions.back")),
      node("button", { type: "submit", class: "editor-primary" }, message("editor.access.publish"))),
  );
  const controls = [...form.querySelectorAll("select")];
  for (const control of controls) {
    const caption = control.closest('label').querySelector('span');
    caption.id = `gift-access-label-${control.dataset.editorField}`;
    control.setAttribute('aria-labelledby', caption.id);
    control.required = true;
  }
  const validatePassword = () => password.setCustomValidity(
    password.value && !validGiftPassword(password.value) ? t('gift.password.length') : ''
  );
  protect.addEventListener('change', () => {
    password.hidden = password.disabled = !protect.checked;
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
    form.querySelector('button[type="button"]').addEventListener("click", close, { signal: lifetime.signal });
    form.addEventListener("submit", event => {
      event.preventDefault();
      validatePassword();
      if (!password.reportValidity()) return;
      const access = selection();
      if (!isValidGiftAccess(access)) return;
      result = { access, ...(protect.checked ? { password: password.value } : {}) };
      password.value = '';
      close();
    }, { signal: lifetime.signal });
  });
}
