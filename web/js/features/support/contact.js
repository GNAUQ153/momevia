import { attr, t, text } from '../../core/i18n.js';
import { buttonMarkup, fieldMarkup, inputMarkup } from '../../ui/controls.js';
import { contextField, publicGiftPath, supportPhotoLimit } from '../../shared/support-context.js';

const formats = ['image/png', 'image/jpeg', 'image/webp'];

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
