import { t } from '../../../../core/i18n.js';
import { html } from '../../render/paint.js';
import { withWebmDuration } from './webm-duration.js';

// Hộp chụp ảnh selfie / quay video bằng camera trước cho vật phẩm Ảnh và Video trong phong thư.
// Trả về File (ảnh JPEG hoặc video WebM) hoặc null khi người gửi huỷ.

const VIDEO_TYPES = ['video/webm;codecs=vp8,opus', 'video/webm;codecs=vp8', 'video/webm;codecs=vp9,opus', 'video/webm'];
const hasCamera = () => Boolean(globalThis.navigator?.mediaDevices?.getUserMedia);
const videoType = () => VIDEO_TYPES.find(type => globalThis.MediaRecorder?.isTypeSupported?.(type)) ?? null;

/** Trình duyệt quay được WebM (định dạng máy chủ nhận) từ camera. */
export const canRecordVideo = () => hasCamera() && Boolean(videoType());

// Không gọi được camera trong trang: ô chọn tệp có capture để điện thoại mở thẳng camera trước.
function pickWithCapture() {
  return new Promise(resolve => {
    const input = html('input');
    input.type = 'file';
    input.accept = 'image/jpeg,image/png,image/webp';
    input.setAttribute('capture', 'user');
    input.addEventListener('change', () => resolve(input.files?.[0] ?? null), { once: true });
    input.addEventListener('cancel', () => resolve(null), { once: true });
    input.click();
  });
}

function actionButton(label, className = '') {
  const node = html('button', ('cs-camera__button ' + className).trim(), label);
  node.type = 'button';
  return node;
}

/**
 * @param {'photo' | 'video'} kind
 * @param {{ maxSeconds?: number }} [options]
 * @returns {Promise<File | null>}
 */
export function captureMedia(kind, { maxSeconds = 30 } = {}) {
  if (kind === 'photo' && !hasCamera()) return pickWithCapture();
  if (kind === 'video' && !canRecordVideo()) return Promise.reject(new Error(t('cardStudio.camera.videoUnsupported')));
  return new Promise(resolve => {
    const dialog = html('dialog', 'cs-camera');
    const live = html('video', 'cs-camera__live');
    live.muted = true;
    live.playsInline = true;
    live.autoplay = true;
    const still = html('img', 'cs-camera__result');
    still.alt = '';
    still.hidden = true;
    const replay = html('video', 'cs-camera__result');
    replay.controls = true;
    replay.playsInline = true;
    replay.hidden = true;
    const status = html('p', 'cs-camera__status');
    status.setAttribute('role', 'status');
    const title = html('h2', 'cs-camera__title', t(kind === 'photo' ? 'cardStudio.camera.photoTitle' : 'cardStudio.camera.videoTitle'));
    const cancel = actionButton(t('cardStudio.camera.cancel'));
    const shoot = actionButton(t(kind === 'photo' ? 'cardStudio.camera.snap' : 'cardStudio.camera.record'), 'is-primary');
    const retake = actionButton(t('cardStudio.camera.retake'));
    const use = actionButton(t(kind === 'photo' ? 'cardStudio.camera.usePhoto' : 'cardStudio.camera.useVideo'), 'is-primary');
    retake.hidden = use.hidden = true;
    shoot.disabled = true;
    dialog.append(title, html('div', 'cs-camera__stage', live, still, replay), status, html('div', 'cs-camera__actions', cancel, retake, shoot, use));
    globalThis.document.body.append(dialog);

    let stream = null;
    let recorder = null;
    let result = null;
    let preview = '';
    let timer = 0;
    const clearPreview = () => {
      if (preview) URL.revokeObjectURL(preview);
      preview = '';
      result = null;
    };
    const finish = file => {
      clearInterval(timer);
      if (recorder?.state === 'recording') recorder.stop();
      for (const track of stream?.getTracks() ?? []) track.stop();
      clearPreview();
      dialog.close();
      dialog.remove();
      resolve(file);
    };
    const showLive = () => {
      clearPreview();
      live.hidden = false;
      still.hidden = replay.hidden = true;
      replay.removeAttribute('src');
      retake.hidden = use.hidden = true;
      shoot.hidden = false;
      shoot.textContent = t(kind === 'photo' ? 'cardStudio.camera.snap' : 'cardStudio.camera.record');
      status.textContent = '';
    };
    const showResult = (file, node) => {
      result = file;
      preview = URL.createObjectURL(file);
      node.src = preview;
      node.hidden = false;
      live.hidden = true;
      shoot.hidden = true;
      retake.hidden = use.hidden = false;
      use.focus();
    };

    const snap = () => {
      const canvas = html('canvas');
      canvas.width = live.videoWidth;
      canvas.height = live.videoHeight;
      canvas.getContext('2d').drawImage(live, 0, 0);
      canvas.toBlob(blob => {
        if (blob) showResult(new File([blob], 'selfie.jpg', { type: 'image/jpeg' }), still);
      }, 'image/jpeg', .9);
    };
    const record = () => {
      if (recorder?.state === 'recording') return recorder.stop();
      const type = videoType();
      const chunks = [];
      const started = performance.now();
      recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 2500000 });
      recorder.addEventListener('dataavailable', event => { if (event.data.size) chunks.push(event.data); });
      recorder.addEventListener('stop', async () => {
        clearInterval(timer);
        if (!dialog.open) return;
        const elapsed = performance.now() - started;
        const bytes = new Uint8Array(await new Blob(chunks).arrayBuffer());
        showResult(new File([withWebmDuration(bytes, elapsed)], 'video.webm', { type: 'video/webm' }), replay);
        status.textContent = '';
      });
      recorder.start(500);
      shoot.textContent = t('cardStudio.camera.stop');
      const tick = () => {
        const seconds = Math.floor((performance.now() - started) / 1000);
        status.textContent = t('cardStudio.camera.recording', { seconds, max: maxSeconds });
        if (seconds >= maxSeconds) recorder.stop();
      };
      tick();
      timer = setInterval(tick, 250);
    };

    shoot.addEventListener('click', () => (kind === 'photo' ? snap() : record()));
    retake.addEventListener('click', showLive);
    use.addEventListener('click', () => {
      const file = result;
      result = null;
      finish(file);
    });
    cancel.addEventListener('click', () => finish(null));
    dialog.addEventListener('cancel', event => {
      event.preventDefault();
      finish(null);
    });
    dialog.showModal();
    status.textContent = t('cardStudio.camera.starting');
    globalThis.navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
      audio: kind === 'video',
    }).then(media => {
      if (!dialog.open) {
        for (const track of media.getTracks()) track.stop();
        return;
      }
      stream = media;
      live.srcObject = media;
      shoot.disabled = false;
      status.textContent = '';
      shoot.focus();
    }).catch(error => {
      status.textContent = t(error?.name === 'NotAllowedError' ? 'cardStudio.camera.denied' : 'cardStudio.camera.unavailable');
    });
  });
}
