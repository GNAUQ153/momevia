import { setText } from '../../core/i18n.js';

const errorFields = {
  'errors.auth.passwordBlocked': 'password',
  'errors.auth.passwordLength': 'password',
  'errors.auth.passwordTooLong': 'password',
  'errors.auth.passwordComposition': 'password',
  'errors.auth.passwordUnchanged': 'password',
  'errors.auth.currentPassword': 'currentPassword',
  'auth.password.mismatch': 'confirmPassword',
  'errors.invalidRecoveryCode': 'code',
  'errors.auth.invalidEmail': 'email',
  'errors.auth.emailRequired': 'email',
};

export const authErrorField = error => errorFields[error.messageKey];

function describe(field, id, add) {
  const ids = new Set((field.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean));
  if (add) ids.add(id);
  else ids.delete(id);
  if (ids.size) field.setAttribute('aria-describedby', [...ids].join(' '));
  else field.removeAttribute('aria-describedby');
}

export function clearAuthFieldError(form) {
  const field = form.querySelector('[data-auth-api-invalid]');
  if (!field) return;
  const id = field.dataset.authApiInvalid;
  delete field.dataset.authApiInvalid;
  describe(field, id, false);
  form.querySelector(`#${id}`)?.remove();
  const hasOtherError = (field.getAttribute('aria-describedby') || '').split(/\s+/).some(description =>
    field.ownerDocument.getElementById(description)?.matches('.auth-field-error:not([hidden])'));
  if (!hasOtherError) field.removeAttribute('aria-invalid');
}

export function showAuthFieldError(form, name, content) {
  const field = name && form.elements.namedItem(name);
  const group = field?.closest('.auth-field, .field, label');
  if (!group) return false;
  clearAuthFieldError(form);
  const node = form.ownerDocument.createElement('p');
  node.className = 'auth-field-error';
  node.id = `${form.id}-${name}-api-error`;
  node.tabIndex = -1;
  setText(node, content);
  group.after(node);
  field.dataset.authApiInvalid = node.id;
  field.setAttribute('aria-invalid', 'true');
  describe(field, node.id, true);
  (field === form.ownerDocument.activeElement ? node : field).focus();
  return true;
}
