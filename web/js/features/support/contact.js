import { attr, t, text } from '../../core/i18n.js';
import { escapeHtml } from '../../core/api.js';
import { icon } from '../../ui/icons.js';
import { buttonMarkup, fieldMarkup, inputMarkup } from '../../ui/controls.js';
import { contextField, publicGiftPath, supportPhotoLimit } from '../../shared/support-context.js';

const formats = ['image/png', 'image/jpeg', 'image/webp'];

// Retain the original DOM so that editing the address also preserves the selected file.
export function confirmContact(form, email, account, { emailEnabled, automaticReceipts }, phone) {
  const original = form.closest('.support-modal');
  const dialog = original.closest('.dialog');
  const heading = dialog.getAttribute('aria-labelledby');
  const panel = document.createElement('div');
  const different = account && email !== account.email?.trim().toLowerCase();
  panel.className = 'support-modal support-confirm';
  panel.innerHTML = `<span class="support-confirm__icon">${icon('mail', 26)}</span>
    <h2 id="support-confirm-title" tabindex="-1">${text(phone ? 'support.confirm.contact' : 'support.confirm.title')}</h2>
    <strong class="support-confirm__address" dir="ltr">${escapeHtml(email)}</strong>
    ${phone ? `<strong class="support-confirm__phone" dir="ltr">${escapeHtml(phone)}</strong>` : ''}
    ${account || emailEnabled ? `<p>${text(different ? 'support.confirm.alternate' : account ? 'support.confirm.account' : 'support.confirm.guest')}</p>` : ''}
    ${automaticReceipts ? '' : `<p class="support-confirm__warning">${text(emailEnabled || account ? 'support.confirm.manual' : 'support.confirm.off')}</p>`}
    <div class="support-confirm__actions">
      ${buttonMarkup({ class: 'btn btn--dark', 'data-support-accept': true },
        text(automaticReceipts ? 'support.confirm.send' : 'support.confirm.saveOnly'))}
      ${buttonMarkup({ class: 'btn btn--outline', 'data-support-edit': true },
        text(phone ? 'support.confirm.editContact' : form.elements.email.readOnly ? 'support.confirm.back' : 'support.confirm.edit'))}
    </div>`;
  original.hidden = true;
  dialog.append(panel);
  dialog.setAttribute('aria-labelledby', 'support-confirm-title');
  dialog.scrollTop = 0;
  panel.querySelector('h2').focus();
  return new Promise(resolve => {
    const finish = accepted => {
      dialog.setAttribute('aria-labelledby', heading);
      panel.remove();
      original.hidden = false;
      if (!accepted) {
        const target = form.elements.email.readOnly && form.elements.phone ? form.elements.phone : form.elements.email;
        target.focus();
      }
      resolve(accepted);
    };
    panel.querySelector('[data-support-edit]').onclick = () => finish(false);
    panel.querySelector('[data-support-accept]').onclick = () => finish(true);
  });
}

export function receiptMarkup(status, email) {
  const key = { accepted: 'support.receipt.accepted', limited: 'support.receipt.limited',
    off: 'support.receipt.off', unknown: 'support.receipt.unknown' }[status];
  return `<p class="support-receipt" role="status">${text(key || 'support.receipt.unknown', { email })}</p>`;
}

export function contactFields() {
  return `<div data-support-reference hidden></div>
    <div class="support-attachment">
      ${fieldMarkup(text('support.photo'), inputMarkup({ type: 'file', accept: formats.join(','), 'data-support-photo': true }))}
      <small>${text('support.photoHint')}</small>
      <div data-support-preview hidden>
        <img ${attr('alt', 'support.photoAlt')}>
        ${buttonMarkup({ class: 'support-link', 'data-support-remove': true }, text('support.removePhoto'))}
      </div>
    </div>`;
}

export function mountContact(form) {
  const reference = form.querySelector('[data-support-reference]');
  const topic = form.elements.topic;
  const photo = form.querySelector('[data-support-photo]');
  const preview = form.querySelector('[data-support-preview]');
  const error = form.querySelector('[role="alert"]');
  let reader;
  function updateReference() {
    const field = contextField(topic.value);
    reference.hidden = !field;
    reference.innerHTML = !field ? '' : field === 'orderCode'
      ? fieldMarkup(text('support.orderCode'), inputMarkup({ name: field, maxlength: 64, autocomplete: 'off' }))
      : fieldMarkup(text('support.giftPath'), inputMarkup({ name: field, type: 'url', maxlength: 2048, autocomplete: 'off' }));
  }
  function resetPreview() {
    reader?.abort();
    reader = null;
    preview.querySelector('img').removeAttribute('src');
    preview.hidden = true;
  }
  function updatePhoto() {
    resetPreview();
    error.hidden = true;
    const file = photo.files[0];
    if (!file) return;
    if (!formats.includes(file.type) || !file.size || file.size > supportPhotoLimit) {
      photo.value = '';
      error.innerHTML = text('errors.support.photo');
      error.hidden = false;
      return;
    }
    reader = new FileReader();
    reader.onload = () => {
      preview.querySelector('img').src = reader.result;
      preview.hidden = false;
    };
    reader.readAsDataURL(file);
  }
  topic.addEventListener('change', updateReference);
  updateReference();
  photo.addEventListener('change', updatePhoto);
  form.querySelector('[data-support-remove]').addEventListener('click', () => {
    photo.value = '';
    updatePhoto();
    photo.focus();
  });
  return resetPreview;
}

export async function contactData(form, data) {
  if (data.giftPath) {
    data.giftPath = publicGiftPath(data.giftPath, location.origin);
    if (!data.giftPath) throw new Error(t('errors.support.giftPath'));
  }
  const file = form.querySelector('[data-support-photo]')?.files[0];
  if (file) data.photoDataUrl = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error(t('errors.support.photo')));
    reader.readAsDataURL(file);
  });
  return data;
}
