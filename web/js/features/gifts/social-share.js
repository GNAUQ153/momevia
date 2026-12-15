import { attr, text, t } from '../../core/i18n.js';
import { icon } from '../../ui/icons.js';
import { trackGiftAction } from '../analytics/journey.js';
import { createSocialArt } from './social-art.js';
import { renderPoster } from './social-poster.js';
import { loadPoster, posterFile, shareSource, storyDefaults, takeStory } from './story-image.js';
import { recordOpening, videoFormat } from './social-video.js';

export { prepareStory } from './story-image.js';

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

function storyDestinations() {
  return `<div class="story-destinations">
    <p class="story-hint"></p>
    <button type="button" data-facebook-story hidden disabled>
      ${text('social.saveFacebook')} ${icon('external-link', 15)}</button>
    <a hidden href="https://www.facebook.com/stories/create/" target="_blank" rel="noopener noreferrer">
      ${text('social.storyFacebook')} ${icon('external-link', 15)}</a>
    <details>
      <summary>${text('social.storyGuide')}</summary>
      <p>${text('social.storyInstagram')}</p>
      <p>${text('social.storyZalo')}</p>
      <p>${text('social.storyTikTok')}</p>
    </details>
  </div>`;
}

function markup(story) {
  return `<div class="social-panel${story ? ' social-panel--story' : ''}">
    <h2>${text(story ? 'social.storyHeading' : 'social.heading')}</h2>
    <div class="social-stage" aria-busy="true">
      <canvas hidden ${attr('aria-label', 'social.preview')}></canvas>
      <video hidden playsinline controls ${attr('aria-label', 'social.preview')}></video>
      <span class="social-status" role="status">${text('social.wait')}</span>
    </div>
    <div class="social-tools">
      ${picker('format')}
      ${story ? '' : picker('layout')}
      <details class="social-custom">
        <summary>${icon('sliders', 18)}${text('social.options')}${icon('chevron-down', 16)}</summary>
        ${picker('theme')}
        <div class="social-checks">${['name', 'message', 'motion', 'music'].map(key =>
          `<label><input type="checkbox" data-toggle="${key}">${text('social.' + key)}</label>`).join('')}</div>
        <p class="social-note">${text('social.privacy')}</p>
      </details>
      <p class="social-limited" hidden>${text('social.limited')}</p>
      ${story ? storyDestinations() : ''}
      <div class="social-actions">
        <button type="button" data-copy-image class="btn btn--outline" hidden>${icon('copy', 16)}${text('social.copyImage')}</button>
        <button type="button" data-save class="btn btn--dark" disabled>${icon('download', 16)}${text('social.download')}</button>
        <button type="button" data-send class="btn btn--dark" hidden>${icon('send', 16)}${text(story ? 'social.chooseApp' : 'social.send')}</button>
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

export function openSocialShare({ openModal, modal, api, trigger, slug, id, url, limited, story = false }) {
  const source = shareSource(slug, url, limited);
  const { route } = source;
  let prepared = story && takeStory(trigger, source);
  openModal(markup(story));
  const root = modal.querySelector('.social-panel');
  const get = selector => root.querySelector(selector);
  const canvas = get('canvas');
  const video = get('video'), send = get('[data-send]'), save = get('[data-save]');
  const prepare = get('[data-prepare]'), status = get('.social-status'), retry = get('[data-retry]');
  const stage = get('.social-stage'), copyImage = get('[data-copy-image]'), help = get('.social-help');
  const destinations = get('.story-destinations');
  const facebook = get('[data-facebook-story]');
  const creator = get('.story-destinations a');
  const controller = new AbortController();
  const { signal } = controller;
  // Only the original Story click may open the share sheet automatically.
  // Editing the preview, switching tabs or retrying should never trigger it.
  let openOnReady = story;
  const cancelQuickShare = () => { openOnReady = false; };
  root.addEventListener('click', cancelQuickShare, { once: true, signal });
  document.addEventListener('visibilitychange', cancelQuickShare, { once: true, signal });
  const state = { ...storyDefaults };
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
    if (facebook) facebook.disabled = value || !file;
  }
  function fail(key) {
    generation++;
    releaseMedia();
    busy(false);
    canvas.hidden = video.hidden = save.hidden = send.hidden = prepare.hidden = copyImage.hidden = true;
    retry.hidden = key === 'stale';
    if (destinations) destinations.hidden = true;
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
    if (destinations) {
      destinations.hidden = false;
      facebook.hidden = true;
      creator.hidden = true;
      get('.story-hint').textContent = format === 'video' ? t('social.storyVideo') : '';
    }
    help.textContent = '';
  }
  async function initialize() {
    const initial = prepared && await prepared;
    prepared = null;
    signal.throwIfAborted();
    cover = initial?.cover ?? await source.read(api, signal);
    signal.throwIfAborted();
    load = createSocialArt(cover, '/api' + route, url, signal);
    controls();
    return initial;
  }
  const failureKey = error => [401, 403, 404, 410].includes(error.status) ? 'stale' : 'error';
  async function valid(token) {
    if (!current(token)) return false;
    try {
      const version = await api.get(route + '/status', { signal, cache: 'no-store' });
      if (!current(token)) return false;
      if (version.contentRevision === cover.contentRevision && version.eventVersion === cover.eventVersion) return true;
      fail('stale');
    } catch (error) {
      if (current(token)) fail(failureKey(error));
    }
    return false;
  }
  async function ready(result, token, preparedCanvas) {
    if (!await valid(token)) return;
    if (preparedCanvas) {
      canvas.width = preparedCanvas.width;
      canvas.height = preparedCanvas.height;
      canvas.getContext('2d').drawImage(preparedCanvas, 0, 0);
      preparedCanvas.width = 0;
      canvas.hidden = false;
    }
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
    copyImage.hidden = story || !send.hidden || !canCopyImage(file);
    save.classList.toggle('btn--dark', send.hidden);
    save.classList.toggle('btn--outline', !send.hidden);
    if (destinations) {
      destinations.hidden = false;
      // The Facebook web link opens a blank composer. Only offer it as a
      // fallback when the system cannot hand this file to another app.
      facebook.hidden = !send.hidden;
      get('.story-hint').textContent = t(send.hidden ? 'social.storySave' : 'social.storyShare');
    }
    busy(false);
    if (openOnReady && token === 1 && !send.hidden && !document.hidden) {
      openOnReady = false;
      await shareFile(file, token);
    }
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
    report(canvas.hidden ? 'wait' : '');
    const options = { ...state };
    try {
      if (!load) {
        initializing ??= initialize().finally(() => { initializing = null; });
        const initial = await initializing;
        if (!current(token)) return;
        if (initial && token === 1) return await ready(initial.file, token, initial.canvas);
      }
      const loaded = await loadPoster(load, options);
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
      await ready(await posterFile(canvas, options.format), token);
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
  function downloadFile(checked) {
    const anchor = document.createElement('a');
    anchor.href = URL.createObjectURL(checked);
    anchor.download = checked.name;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(anchor.href), 30000);
    if (checked.type === 'image/png') trackGiftAction('image_downloaded', id);
    if (destinations) {
      facebook.hidden = true;
      creator.hidden = false;
      get('.story-hint').textContent = t('social.storySaved');
    }
  }
  save.onclick = () => withFile(downloadFile);
  // Facebook's web composer does not accept a local file via URL. Leave a
  // regular link available if a browser blocks the new tab or opens a login.
  if (facebook) facebook.onclick = () => withFile(checked => {
    downloadFile(checked);
    creator.click();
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
  async function shareFile(checked, token) {
    if (!current(token) || document.hidden || !root.isConnected) return;
    help.textContent = '';
    try {
      // A slow status check can outlive the browser's transient user activation.
      if (navigator.userActivation?.isActive === false) {
        help.textContent = t(story ? 'social.storyRetry' : 'social.failed');
        return;
      }
      // A file-only payload keeps the destination from choosing a link preview.
      const sharing = navigator.share({ files: [checked] });
      trackGiftAction('share_opened', id);
      await sharing;
      trackGiftAction('share_completed', id);
    } catch (error) {
      if (!current(token) || error.name === 'AbortError') return;
      help.textContent = t(story && error.name === 'NotAllowedError' ? 'social.storyRetry' : 'social.failed');
    }
  }
  send.onclick = () => withFile(shareFile);
  void update();
  return () => { controller.abort(); releaseMedia(); };
}
