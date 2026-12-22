import { t } from '../../../../core/i18n.js';
import { html } from '../../render/paint.js';
import { button } from '../controls.js';
import { icon } from '../icons.js';

const copy = key => t('creator.surface.' + key);
const maxBytes = 2 * 1024 * 1024;

function encodedFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(copy('invalidAnimation')));
    reader.onload = () => resolve(String(reader.result).split(',')[1]);
    reader.readAsDataURL(file);
  });
}

export function animationUpload(api, control, change) {
  const input = html('input');
  input.type = 'file';
  input.hidden = true;
  input.accept = 'image/webp,image/gif,.webp,.gif';
  const status = html('div');
  status.setAttribute('role', 'status');
  const pick = button(copy('addAnimation'), () => input.click(), { icon: icon('upload', 17) });
  const group = html('div', 'cs-creator-effect-upload', pick, input, html('small', '', copy('animationHelp')), status);
  group.hidden = true;
  input.addEventListener('change', async () => {
    const file = input.files[0];
    input.value = '';
    if (!file || pick.disabled || api.signal.aborted) return;
    const page = api.pageKey();
    const expected = api.design().backgroundEffect?.assetId;
    const current = () => !api.signal.aborted && control.isConnected && api.pageKey() === page &&
      api.design().backgroundEffect?.assetId === expected;
    pick.disabled = true;
    status.textContent = copy('preparingAnimation');
    try {
      if (file.size > maxBytes) {
        status.textContent = copy('largeAnimation');
        return;
      }
      const client = await api.creatorLibrary;
      const animation = await encodedFile(file);
      if (!client?.personal || !current()) return;
      const result = await client.post('/designs/creator/effects/prepare', { animation }, { signal: api.signal });
      if (!current()) return;
      const bytes = Uint8Array.from(atob(result.png), char => char.charCodeAt(0));
      const id = await api.uploadPhoto(new File([bytes], 'effect.png', { type: 'image/png' }));
      if (!current()) return;
      change(id, result.frameDelays);
      status.textContent = '';
    } catch (error) {
      if (!current()) return;
      status.textContent = error.status === 413 ? copy('largeAnimation')
        : error.status === 422 ? copy('invalidAnimation') : error.message || t('errors.unavailable');
    } finally {
      pick.disabled = false;
      if (!current()) status.textContent = '';
    }
  });
  return { node: group, update(hasAnimation) {
    pick.querySelector('span').textContent = copy(hasAnimation ? 'replaceAnimation' : 'addAnimation');
  } };
}
