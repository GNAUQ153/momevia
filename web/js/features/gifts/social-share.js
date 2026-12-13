import { attr, text, t } from '../../core/i18n.js';
import { icon } from '../../ui/icons.js';
import { trackGiftAction } from '../analytics/journey.js';
import { createSocialArt } from './social-art.js';
import { renderPoster } from './social-poster.js';
import { recordOpening, videoFormat } from './social-video.js';

const choices = {
  format: { envelope: 'mail', card: 'image', video: 'play' },
  layout: { story: '9:16', post: '4:5', square: '1:1' },
  theme: { rose: '', sage: '', night: '' },
};

function picker(group) {
  return `<fieldset class="social-${group}"><legend>${text('social.' + group)}</legend><div>` +
    Object.entries(choices[group]).map(([key, label]) =>
      `<button type="button" data-${group}="${key}" aria-pressed="false">${group === 'format' ? icon(label, 20) : ''}
        <span>${text('social.' + key)}</span>${group === 'layout' ? `<small>${label}</small>` : ''}</button>`).join('') +
    '</div></fieldset>';
}

function markup(recipient) {
  return `<div class="social-panel${recipient ? ' social-panel--recipient' : ''}">
    <h2>${text(recipient ? 'social.recipientHeading' : 'social.heading')}</h2>
    <div class="social-stage" aria-busy="true">
      <canvas hidden ${attr('aria-label', 'social.preview')}></canvas>
      <video hidden playsinline controls ${attr('aria-label', 'social.preview')}></video>
      <span class="social-status" role="status">${text('social.wait')}</span>
    </div>
    <div class="social-tools">
      ${picker('format')}
      ${picker('layout')}
      <details class="social-custom">
        <summary>${icon('sliders', 18)}${text('social.options')}${icon('chevron-down', 16)}</summary>
        ${picker('theme')}
        <div class="social-checks">${['name', 'message', 'motion', 'music'].map(key =>
          `<label><input type="checkbox" data-toggle="${key}">${text('social.' + key)}</label>`).join('')}</div>
        <p class="social-note">${text('social.privacy')}</p>
      </details>
      <p class="social-limited" hidden>${text('social.limited')}</p>
      ${recipient ? `<p class="social-story-hint">${text('social.storyHint')}</p>` : ''}
      <div class="social-actions">
        <button type="button" data-copy-image class="btn btn--outline" hidden>${icon('copy', 16)}${text('social.copyImage')}</button>
        <button type="button" data-save class="btn btn--dark" disabled>${icon('download', 16)}${text('social.download')}</button>
        <button type="button" data-send class="btn btn--dark" hidden>${icon('send', 16)}${text('social.send')}</button>
        <button type="button" data-prepare class="btn btn--dark" hidden>${icon('play', 16)}${text('social.prepare')}</button>
        <button type="button" data-retry class="btn btn--outline" hidden>${text('social.retry')}</button>
        <button type="button" data-reload class="btn btn--dark" hidden>${text('system.error.reload')}</button>
      </div>
      <p class="social-help" role="status"></p>
    </div>
  </div>`;
}

function canSend(file) {
  try { return Boolean(navigator.share && navigator.canShare?.({ files: [file] })); }
  catch { return false; }
}

function canCopyImage(file) {
  return file.type === 'image/png' && navigator.clipboard?.write && globalThis.ClipboardItem &&
    (!ClipboardItem.supports || ClipboardItem.supports(file.type));
}

// recipient: người nhận chia sẻ thiệp đang xem ({ document, statusQuery }). Dùng API công khai của thiệp
// thay cho API chủ thiệp, không ghi thống kê của người gửi và chép sẵn link để dán vào story.
export function openSocialShare({ openModal, modal, api, slug, id, url, limited, recipient }) {
  const link = new URL(url);
  if (link.search || link.hash || !['https:', 'http:'].includes(link.protocol)) throw new Error('INVALID_SHARE_URL');
  const publicRoute = '/gifts/gifts/' + encodeURIComponent(slug);
  const route = recipient ? publicRoute : '/gifts/gifts/mine/' + encodeURIComponent(slug) + '/cover';
  const statusRoute = recipient ? publicRoute + '/status' + (recipient.statusQuery || '') : route + '/status';
  const preview = '/api' + publicRoute + '/share-preview.jpg';
  const track = recipient ? () => {} : trackGiftAction;
  if (recipient) limited = false;
  openModal(markup(Boolean(recipient)));
  const root = modal.querySelector('.social-panel');
  const get = selector => root.querySelector(selector);
  const canvas = get('canvas'), video = get('video'), send = get('[data-send]'), save = get('[data-save]');
  const prepare = get('[data-prepare]'), status = get('.social-status'), retry = get('[data-retry]');
  const stage = get('.social-stage'), copyImage = get('[data-copy-image]'), help = get('.social-help');
  const controller = new AbortController();
  const { signal } = controller;
  const state = { format: 'envelope', layout: 'story', theme: 'rose', name: false, message: false, motion: true, music: false };
  let cover, load, initializing, art, file, generation = 0, recording, playback;
  const current = token => !signal.aborted && token === generation;

  function releaseMedia() {
    recording?.abort();
    recording = null;
    if (playback) {
      video.pause();
      video.removeAttribute('src');
      video.load();
      URL.revokeObjectURL(playback);
      playback = null;
    }
    file = null;
  }
  function report(key) {
    status.hidden = !key;
    status.textContent = key ? t('social.' + key) : '';
  }
  function busy(value) {
    stage.setAttribute('aria-busy', String(value));
    save.disabled = send.disabled = copyImage.disabled = prepare.disabled = value;
  }
  function fail(key) {
    generation++;
    releaseMedia();
    busy(false);
    canvas.hidden = video.hidden = save.hidden = send.hidden = prepare.hidden = copyImage.hidden = true;
    retry.hidden = key === 'stale';
    help.textContent = '';
    if (key === 'stale') {
      // A revoked or superseded publication cannot be restored by changing format.
      controller.abort();
      art = cover = load = null;
      canvas.width = 0;
      for (const fieldset of root.querySelectorAll('fieldset')) {
        fieldset.disabled = true;
        fieldset.hidden = true;
      }
      get('.social-custom').hidden = true;
      get('.social-limited').hidden = true;
      root.classList.add('social-panel--stale');
      get('[data-reload]').hidden = false;
      get('[data-reload]').focus();
    }
    report(key);
  }
  function controls() {
    const format = state.format;
    const studio = cover?.document?.cardStudio;
    for (const group of Object.keys(choices)) {
      for (const button of root.querySelectorAll('[data-' + group + ']')) {
        button.setAttribute('aria-pressed', String(button.dataset[group] === state[group]));
      }
    }
    get('.social-format').hidden = limited || Boolean(cover && !studio);
    get('.social-format').disabled = !cover;
    get('.social-limited').hidden = !limited;
    const hasBinding = key => studio?.card.elements.some(el => !el.hidden && el.props.binding === key);
    const show = {
      name: studio && Boolean(cover.document.bindings?.recipientName?.value),
      message: format !== 'envelope' && hasBinding('message'),
      motion: format === 'video', music: format === 'video' && !!globalThis.AudioContext && !!videoFormat(true),
    };
    for (const input of root.querySelectorAll('[data-toggle]')) {
      input.closest('label').hidden = !show[input.dataset.toggle];
      input.checked = state[input.dataset.toggle];
    }
    get('.social-note').hidden = !show.name && !hasBinding('message');
    help.textContent = '';
  }
  async function initialize() {
    if (recipient) {
      // Người nhận đã có bản thiệp công khai; chỉ cần mốc phiên bản để phát hiện thiệp bị thu hồi hoặc sửa sự kiện.
      const status = await api.get(statusRoute, { signal });
      signal.throwIfAborted();
      cover = { eventVersion: status.eventVersion, recipientMode: 'manual', document: structuredClone(recipient.document) };
    } else {
      const result = limited ? await api.get(statusRoute, { signal }) : await api.get(route, { signal });
      signal.throwIfAborted();
      cover = limited ? { ...result, limited, preview } : result.cover;
    }
    load = createSocialArt(cover, '/api' + route, url, signal);
    controls();
  }
  const failureKey = error => [401, 403, 404, 410].includes(error.status) ? 'stale' : 'error';
  async function valid(token) {
    if (!current(token)) return false;
    try {
      const version = await api.get(statusRoute, { signal, cache: 'no-store' });
      if (!current(token)) return false;
      if (version.contentRevision === cover.contentRevision && version.eventVersion === cover.eventVersion) return true;
      fail('stale');
    } catch (error) {
      if (current(token)) fail(failureKey(error));
    }
    return false;
  }
  async function ready(result, token) {
    if (!await valid(token)) return;
    file = result;
    if (state.format === 'video') {
      playback = URL.createObjectURL(file);
      video.src = playback;
      video.hidden = false;
      canvas.hidden = true;
    }
    report('');
    save.hidden = false;
    prepare.hidden = true;
    send.hidden = !canSend(file);
    copyImage.hidden = !send.hidden || !canCopyImage(file);
    save.classList.toggle('btn--dark', send.hidden);
    save.classList.toggle('btn--outline', !send.hidden);
    busy(false);
  }
  async function update() {
    if (signal.aborted) return;
    const token = ++generation;
    releaseMedia();
    busy(true);
    controls();
    retry.hidden = true;
    // Keep the previous canvas in place while preparing the next selection.
    // Never let a late render enable actions for an obsolete file.
    video.hidden = true;
    if (art) canvas.hidden = false;
    report(art ? '' : 'wait');
    const options = { ...state };
    try {
      if (!load) {
        initializing ??= initialize().finally(() => { initializing = null; });
        await initializing;
        if (!current(token)) return;
      }
      const [loaded] = await Promise.all([
        load(options), document.fonts.load('italic 52px Lora'), document.fonts.load('600 36px "Be Vietnam Pro"'),
      ]);
      if (!current(token)) return;
      art = loaded;
      const isVideo = options.format === 'video';
      if (isVideo && !await valid(token)) return;
      renderPoster(canvas, art, options, isVideo ? 2.7 : 0);
      canvas.hidden = false;
      report('');
      if (isVideo) {
        save.hidden = send.hidden = copyImage.hidden = true;
        prepare.hidden = !videoFormat(options.music);
        if (prepare.hidden) report('unavailable');
        busy(false);
        return;
      }
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
      if (!blob) throw new Error('NO_PNG');
      await ready(new File([blob], 'momevia-' + options.format + '.png', { type: 'image/png' }), token);
    } catch (error) {
      if (current(token)) fail(failureKey(error));
    }
  }
  root.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    for (const group of Object.keys(choices)) {
      if (button.dataset[group] && state[group] !== button.dataset[group]) {
        state[group] = button.dataset[group];
        void update();
      }
    }
  });
  root.addEventListener('change', event => {
    const key = event.target.dataset.toggle;
    if (key) { state[key] = event.target.checked; void update(); }
  });
  retry.onclick = update;
  get('[data-reload]').onclick = () => location.reload();
  prepare.onclick = async () => {
    const token = generation;
    busy(true);
    if (!await valid(token)) return;
    recording = new AbortController();
    report('recording');
    try {
      await ready(await recordOpening(canvas, art, { ...state }, recording.signal), token);
    } catch {
      if (current(token)) { report('error'); busy(false); }
    }
  };
  // Recheck at the point of use, including when another window changed the
  // publication without this tab ever becoming hidden.
  async function withFile(action) {
    const token = generation;
    if (!file || !current(token)) return;
    busy(true);
    if (!await valid(token) || !current(token)) return;
    busy(false);
    return action?.(file, token);
  }
  save.onclick = () => withFile(checked => {
    const anchor = document.createElement('a');
    anchor.href = URL.createObjectURL(checked);
    anchor.download = checked.name;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(anchor.href), 30000);
    if (checked.type === 'image/png') track('image_downloaded', id);
  });
  copyImage.onclick = () => withFile(async (checked, token) => {
    if (!canCopyImage(checked)) return;
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': checked })]);
      if (current(token)) help.textContent = t('social.copiedImage');
    } catch {
      if (current(token)) help.textContent = t('social.copyFailed');
    }
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && file) void withFile();
  }, { signal });
  send.onclick = () => {
    // Instagram không nhận link kèm ảnh: chép link ngay trong cú chạm để người nhận dán vào nhãn dán Liên kết.
    if (recipient) navigator.clipboard?.writeText(url).then(() => { recipient.copied = true; }, () => {});
    return withFile(async (checked, token) => {
    try {
      // A slow status check can outlive the browser's transient user activation.
      if (navigator.userActivation?.isActive === false) {
        help.textContent = t('social.failed');
        return;
      }
      track('share_opened', id);
      await navigator.share({ files: [checked] });
      track('share_completed', id);
      if (recipient?.copied && current(token)) help.textContent = t('social.linkCopied');
    } catch (error) {
      if (current(token) && error.name !== 'AbortError') help.textContent = t('social.failed');
    }
    });
  };
  void update();
  return () => { controller.abort(); releaseMedia(); };
}
