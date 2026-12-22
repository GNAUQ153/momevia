// Ảnh story 9:16 mời bạn bè gửi thiệp ẩn danh: phong bì mẫu, tiêu đề hộp thư và QR dẫn tới /to/:code.
import { attr, text, t } from '../../core/i18n.js';
import { icon } from '../../ui/icons.js';
import { createCardDesign } from '../../shared/card-studio/index.js';
import { decoded } from '../gifts/cover-fonts.js';
import { giftQrDataUrl } from '../gifts/qr.js';
import { renderPoster } from '../gifts/social/social-poster.js';
import { envelopeArt } from '../gifts/studio-art.js';

const themes = ['rose', 'sage', 'night'];

function canSend(file) {
  try { return Boolean(navigator.share && navigator.canShare?.({ files: [file] })); }
  catch { return false; }
}

export function openInboxPoster({ openModal, modal, url, displayName }) {
  openModal(`<div class="social-panel inbox-poster">
    <h2>${text('inbox.poster.heading')}</h2>
    <div class="social-stage" aria-busy="true">
      <canvas hidden ${attr('aria-label', 'social.preview')}></canvas>
      <span class="social-status" role="status">${text('social.wait')}</span>
    </div>
    <div class="social-tools">
      <fieldset class="social-theme"><legend>${text('social.theme')}</legend><div>
        ${themes.map(theme => `<button type="button" data-theme="${theme}" aria-pressed="${theme === 'rose'}"><span>${text('social.' + theme)}</span></button>`).join('')}
      </div></fieldset>
      <p class="social-story-hint">${text('inbox.poster.hint')}</p>
      <div class="social-actions">
        <button type="button" data-save class="btn btn--outline" disabled>${icon('download', 16)}${text('social.download')}</button>
        <button type="button" data-send class="btn btn--dark" hidden>${icon('send', 16)}${text('social.send')}</button>
      </div>
      <p class="social-help" role="status"></p>
    </div>
  </div>`);
  const root = modal.querySelector('.inbox-poster');
  const canvas = root.querySelector('canvas'), stage = root.querySelector('.social-stage');
  const save = root.querySelector('[data-save]'), send = root.querySelector('[data-send]');
  const status = root.querySelector('.social-status'), help = root.querySelector('.social-help');
  const controller = new AbortController();
  const { signal } = controller;
  let theme = 'rose', file = null, art = null, generation = 0;

  async function load() {
    const design = createCardDesign({ templateId: 'cherry-post', copy: t });
    const [qr, envelope] = await Promise.all([decoded(giftQrDataUrl(url)), envelopeArt(design, () => '', signal)]);
    return { qr, ...envelope, title: t('inbox.poster.title', { name: displayName }), scan: t('inbox.poster.scan') };
  }
  async function update() {
    const token = ++generation;
    file = null;
    save.disabled = true;
    stage.setAttribute('aria-busy', 'true');
    try {
      art ??= await load();
      await Promise.all([document.fonts.load('italic 52px Lora'), document.fonts.load('600 36px "Be Vietnam Pro"')]);
      if (signal.aborted || token !== generation) return;
      renderPoster(canvas, art, { layout: 'story', theme, format: 'envelope', motion: false }, 0);
      canvas.hidden = false;
      status.hidden = true;
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
      if (!blob || signal.aborted || token !== generation) return;
      file = new File([blob], 'momevia-hop-thu.png', { type: 'image/png' });
      send.hidden = !canSend(file);
      save.classList.toggle('btn--dark', send.hidden);
      save.classList.toggle('btn--outline', !send.hidden);
      save.disabled = false;
    } catch {
      if (!signal.aborted && token === generation) { status.hidden = false; status.textContent = t('social.error'); }
    } finally {
      if (token === generation) stage.setAttribute('aria-busy', 'false');
    }
  }
  root.addEventListener('click', event => {
    const button = event.target.closest('[data-theme]');
    if (!button || button.dataset.theme === theme) return;
    theme = button.dataset.theme;
    for (const item of root.querySelectorAll('[data-theme]')) item.setAttribute('aria-pressed', String(item === button));
    void update();
  }, { signal });
  save.onclick = () => {
    if (!file) return;
    const anchor = document.createElement('a');
    anchor.href = URL.createObjectURL(file);
    anchor.download = file.name;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(anchor.href), 30_000);
  };
  send.onclick = async () => {
    if (!file) return;
    // Instagram không nhận link kèm ảnh: chép link hộp thư trong cú chạm để dán vào nhãn dán Liên kết.
    let copied = false;
    const copy = navigator.clipboard?.writeText(url).then(() => { copied = true; }, () => {});
    try {
      await navigator.share({ files: [file] });
      await copy;
      if (copied && !signal.aborted) help.textContent = t('inbox.poster.linkCopied');
    } catch (error) {
      if (!signal.aborted && error.name !== 'AbortError') help.textContent = t('social.failed');
    }
  };
  void update();
  return () => controller.abort();
}
