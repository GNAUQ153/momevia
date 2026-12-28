import { createSocialArt } from './social-art.js';
import { loadPosterFonts, renderPoster } from './social-poster.js';

export const storyDefaults = Object.freeze({
  format: 'envelope', layout: 'story', theme: 'rose', name: false, message: false, motion: true, music: false,
});

export function shareSource(slug, url, limited, recipient) {
  const link = new URL(url);
  if (link.search || link.hash || !['https:', 'http:'].includes(link.protocol)) throw new Error('INVALID_SHARE_URL');
  const publicRoute = '/gifts/gifts/' + encodeURIComponent(slug);
  const route = recipient ? publicRoute : '/gifts/gifts/mine/' + encodeURIComponent(slug) + '/cover';
  const statusRoute = recipient ? publicRoute + '/status' + (recipient.statusQuery || '') : route + '/status';
  const preview = '/api' + publicRoute + '/share-preview.jpg';
  return {
    route, statusRoute, url, limited,
    async read(api, signal) {
      if (recipient) {
        // Người nhận đã có bản thiệp công khai; chỉ cần mốc phiên bản để phát hiện thiệp bị thu hồi hoặc sửa sự kiện.
        const status = await api.get(statusRoute, { signal });
        signal.throwIfAborted();
        return { eventVersion: status.eventVersion, recipientMode: 'manual', document: structuredClone(recipient.document) };
      }
      // Protected cards may only use the public preview, even for speculative loads.
      const result = await api.get(limited ? statusRoute : route, { signal, cache: 'no-store' });
      signal.throwIfAborted();
      return limited ? { ...result, limited, preview } : result.cover;
    },
  };
}

export async function loadPoster(load, options) {
  const [art] = await Promise.all([load(options), loadPosterFonts()]);
  return art;
}

export async function posterFile(canvas, format) {
  const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
  if (!blob?.size || blob.type !== 'image/png') throw new Error('NO_PNG');
  return new File([blob], 'momevia-' + format + '.png', { type: blob.type });
}

// Keep one default poster in memory for the current success page. Never
// persist it or treat it as proof that the publication is still active.
const pending = new WeakMap();

async function prepare(source, api, signal) {
  const cover = await source.read(api, signal);
  const load = createSocialArt(cover, '/api' + source.route, source.url, signal);
  const art = await loadPoster(load, storyDefaults);
  signal.throwIfAborted();
  const canvas = document.createElement('canvas');
  renderPoster(canvas, art, storyDefaults);
  const file = await posterFile(canvas, storyDefaults.format);
  signal.throwIfAborted();
  return { cover, file, canvas };
}

// Nút Đăng Story ẩn tới khi ảnh tạo xong. Tạo trước lỗi hoặc quá 8 giây thì vẫn hiện nút,
// khi bấm hộp thoại sẽ tự vẽ lại ảnh.
const REVEAL_AFTER = 8000;
export function prepareStory(button, api, signal) {
  if (signal.aborted || !button.isConnected) return;
  if (button.disabled || pending.has(button)) {
    button.hidden = false;
    return;
  }
  const source = shareSource(button.dataset.id, button.dataset.value, button.hasAttribute('data-protected'));
  // A failed preload should fall back to the regular on-demand renderer.
  const result = prepare(source, api, signal).catch(() => null);
  pending.set(button, { source, result });
  signal.addEventListener('abort', () => pending.delete(button), { once: true });
  const timer = setTimeout(() => { button.hidden = false; }, REVEAL_AFTER);
  void result.then(() => {
    clearTimeout(timer);
    if (!signal.aborted) button.hidden = false;
  });
  return result;
}

export function takeStory(button, { route, url, limited }) {
  const entry = pending.get(button);
  pending.delete(button);
  if (entry && entry.source.route === route && entry.source.url === url && entry.source.limited === limited) {
    return entry.result;
  }
}
