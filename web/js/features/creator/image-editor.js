import { currentLocale, onLocaleChange, t } from '../../core/i18n.js';
import { escapeHtml as e } from '../../shared/locale.js';
import { icon } from '../../ui/icons.js';

export const CREATOR_IMAGE_BYTES = 2 * 1024 * 1024;
export const CREATOR_IMAGE_TYPES = 'image/png,image/jpeg,image/webp';
export const STUDIO_IMAGE_INPUT_BYTES = 25 * 1024 * 1024;
// Ảnh luôn được thu nhỏ trước khi tải lên nên chỉ chặn ảnh quá lớn để giải mã an toàn trên máy
// (ảnh chụp điện thoại hiện nay thường 48–108 triệu điểm ảnh, ảnh panorama rộng hơn 8192 px).
const MAX_DECODE_PIXELS = 120_000_000;
const MAX_DECODE_EDGE = 32_767;
// Ảnh chụp trong khung ảnh: cạnh dài 2560 px vẫn nét khi người nhận phóng to, giống fit-image.js.
const STUDIO_PHOTO_EDGE = 2560;
// Máy chủ nhận tối đa 2 MB và mã hoá lại; WebP/JPEG sau khi mã hoá lại không lớn hơn, PNG thì có thể.
const STUDIO_PHOTO_BYTES = Math.floor(1.6 * 1024 * 1024);

const words = {
  title: ['Chỉnh ảnh trước khi thêm', 'Adjust image before adding'],
  preview: ['Ảnh sau khi cắt', 'Cropped image preview'],
  invalid: ['Chọn ảnh PNG, JPEG hoặc WebP hợp lệ, tối đa 2 MiB.', 'Choose a valid PNG, JPEG, or WebP image up to 2 MiB.'],
  dimensions: ['Ảnh quá lớn để xử lý. Hãy chọn ảnh tối đa 120 triệu điểm ảnh.', 'This image is too large to process. Choose one with up to 120 megapixels.'],
  encode: ['Chưa tạo được ảnh sau khi chỉnh. Hãy thử lại.', 'The adjusted image could not be created. Try again.'],
  ratio: ['Tỷ lệ cắt', 'Crop ratio'],
  original: ['Tỷ lệ gốc', 'Original ratio'],
  square: ['Vuông 1:1', 'Square 1:1'],
  portrait: ['Dọc 4:5', 'Portrait 4:5'],
  landscape: ['Ngang 4:3', 'Landscape 4:3'],
  zoom: ['Thu phóng', 'Zoom'],
  horizontal: ['Vị trí ngang', 'Horizontal position'],
  vertical: ['Vị trí dọc', 'Vertical position'],
  rotate: ['Xoay 90°', 'Rotate 90°'],
  reset: ['Đặt lại', 'Reset'],
  destination: ['Nơi lưu ảnh', 'Image destination'],
  design: ['Chỉ trong thiết kế này', 'Current design only'],
  library: ['Thư viện riêng của tôi', 'My private library'],
  cancel: ['Hủy', 'Cancel'],
  continue: ['Tiếp tục', 'Continue'],
  add: ['Dùng ảnh này', 'Use this image'],
  saving: ['Đang xử lý…', 'Processing…'],
};

const label = key => words[key][currentLocale() === 'en' ? 1 : 0];
const ratios = { original: null, square: 1, portrait: 4 / 5, landscape: 4 / 3 };

function pickFile(signal) {
  return new Promise(resolve => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = CREATOR_IMAGE_TYPES;
    input.hidden = true;
    function finish(file) {
      input.remove();
      signal?.removeEventListener('abort', cancel);
      resolve(file);
    }
    const cancel = () => finish(null);
    input.addEventListener('change', () => finish(input.files?.[0] ?? null), { once: true });
    input.addEventListener('cancel', cancel, { once: true });
    signal?.addEventListener('abort', cancel, { once: true });
    document.body.append(input);
    try { input.click(); }
    catch { cancel(); }
  });
}

async function decode(file, maxBytes) {
  if (maxBytes > CREATOR_IMAGE_BYTES && file.size > maxBytes) throw new Error(t('cardStudio.photo.inputLimit'));
  if (!file.size || file.size > maxBytes || !CREATOR_IMAGE_TYPES.split(',').includes(file.type)) throw new Error(label('invalid'));
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const ascii = String.fromCharCode(...bytes);
  const isImage = file.type === 'image/png' ? ascii.startsWith('\u0089PNG\r\n\u001a\n')
    : file.type === 'image/jpeg' ? bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255
      : ascii.startsWith('RIFF') && ascii.slice(8, 12) === 'WEBP';
  if (!isImage) throw new Error(label('invalid'));
  if (file.size > CREATOR_IMAGE_BYTES && await animatedSource(file)) throw new Error(t('cardStudio.photo.stillOnly'));
  let image;
  try { image = await createImageBitmap(file); }
  catch { throw new Error(label('invalid')); }
  if (!image.width || !image.height || image.width > MAX_DECODE_EDGE || image.height > MAX_DECODE_EDGE
    || image.width * image.height > MAX_DECODE_PIXELS) {
    image.close();
    throw new Error(label('dimensions'));
  }
  return image;
}

async function animatedSource(file) {
  if (file.type === 'image/webp') {
    const bytes = new Uint8Array(await file.slice(12, 21).arrayBuffer());
    return String.fromCharCode(...bytes.slice(0, 4)) === 'VP8X' && Boolean(bytes[8] & 2);
  }
  if (file.type !== 'image/png') return false;
  const bytes = new DataView(await file.arrayBuffer());
  for (let offset = 8; offset + 12 <= bytes.byteLength;) {
    const type = bytes.getUint32(offset + 4);
    if (type === 0x6163544c) return true; // acTL
    if (type === 0x49444154) return false; // IDAT: acTL must precede the first image data chunk.
    offset += 12 + bytes.getUint32(offset);
  }
  return false;
}

function cropRect(image, { turn, ratio, zoom, horizontal, vertical }) {
  const width = turn % 2 ? image.height : image.width;
  const height = turn % 2 ? image.width : image.height;
  const aspect = ratios[ratio] ?? width / height;
  const cropWidth = Math.min(width, height * aspect) / zoom;
  const cropHeight = cropWidth / aspect;
  return { width, height, cropWidth, cropHeight, x: (width - cropWidth) * horizontal, y: (height - cropHeight) * vertical };
}

function draw(canvas, image, options, maxEdge) {
  const { width, height, cropWidth, cropHeight, x, y } = cropRect(image, options);
  const scale = Math.min(1, maxEdge / Math.max(cropWidth, cropHeight));
  canvas.width = Math.max(1, Math.round(cropWidth * scale));
  canvas.height = Math.max(1, Math.round(cropHeight * scale));
  const ctx = canvas.getContext('2d');
  ctx.scale(canvas.width / cropWidth, canvas.height / cropHeight);
  ctx.translate(-x + width / 2, -y + height / 2);
  ctx.rotate(options.turn * Math.PI / 2);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, -image.width / 2, -image.height / 2);
}

const toBlob = (canvas, type) => new Promise(resolve => canvas.toBlob(resolve, type, .88));

function transparent(canvas) {
  const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
  for (let index = 3; index < pixels.length; index += 4) if (pixels[index] < 255) return true;
  return false;
}

async function encode(image, options, maxBytes, { type = 'image/png', edge = 1024 } = {}) {
  const canvas = document.createElement('canvas');
  let alpha = null;
  for (let attempt = 0; attempt < 5; attempt++) {
    draw(canvas, image, options, edge);
    let blob = await toBlob(canvas, type);
    // Safari chưa mã hoá được WebP nên trả PNG: ảnh không trong suốt dùng JPEG để giữ độ nét trong cùng dung lượng.
    if (blob && type === 'image/webp' && blob.type !== 'image/webp') {
      alpha ??= transparent(canvas);
      if (!alpha) blob = await toBlob(canvas, 'image/jpeg');
    }
    if (!blob) break;
    // Ảnh thay WebP bằng PNG có thể lớn lên khi máy chủ mã hoá lại: chừa một nửa giới hạn như trước.
    const limit = type === 'image/webp' && blob.type === 'image/png' ? Math.min(maxBytes, CREATOR_IMAGE_BYTES / 2) : maxBytes;
    if (blob.size <= limit) return blob;
    edge = Math.max(1, Math.floor(Math.max(canvas.width, canvas.height) * Math.min(.9, Math.sqrt(limit / blob.size) * .94)));
  }
  throw new Error(label('encode'));
}

export async function prepareStudioPhoto(file) {
  if (file.size <= CREATOR_IMAGE_BYTES) return file;
  const image = await decode(file, STUDIO_IMAGE_INPUT_BYTES);
  try {
    // WebP giữ kênh trong suốt; trình duyệt không mã hoá được WebP dùng JPEG (ảnh trong suốt thì PNG).
    return await encode(image, { turn: 0, ratio: 'original', zoom: 1, horizontal: .5, vertical: .5 },
      STUDIO_PHOTO_BYTES, { type: 'image/webp', edge: STUDIO_PHOTO_EDGE });
  } finally {
    image.close();
  }
}

// Calling without a file must stay in the original click handler to retain native picker activation.
export async function editCreatorImage({ file, signal, title, allowLibrary = false, maxBytes = CREATOR_IMAGE_BYTES,
  maxInputBytes = maxBytes, trigger = document.activeElement, aspect = 'original' } = {}) {
  if (signal?.aborted) return null;
  let selected = file ?? await pickFile(signal);
  if (!selected || signal?.aborted) return null;
  // Ảnh chụp điện thoại thường quá 2 MB: thu nhỏ trên máy trước khi mở khung chỉnh.
  // Giới hạn 25 MB chỉ dành cho chỗ tải ảnh của Card Studio; các chỗ khác vẫn thu nhỏ ảnh lớn như trước.
  if (maxInputBytes > CREATOR_IMAGE_BYTES && selected.size > STUDIO_IMAGE_INPUT_BYTES) throw new Error(t('cardStudio.photo.inputLimit'));
  if (!CREATOR_IMAGE_TYPES.split(',').includes(selected.type) || (maxInputBytes <= CREATOR_IMAGE_BYTES && selected.size > CREATOR_IMAGE_BYTES)) {
    const { fitImageForUpload } = await import('../../ui/fit-image.js');
    selected = await fitImageForUpload(selected) ?? selected;
    if (signal?.aborted) return null;
  }
  const image = await decode(selected, Math.min(maxInputBytes, STUDIO_IMAGE_INPUT_BYTES));
  if (signal?.aborted) { image.close(); return null; }

  return new Promise(resolve => {
    const dialog = document.createElement('dialog');
    dialog.className = 'creator-page creator-image-editor';
    dialog.setAttribute('aria-labelledby', 'creator-image-editor-title');
    const defaults = { turn: 0, ratio: Object.hasOwn(ratios, aspect) ? aspect : 'original', zoom: 1, horizontal: .5, vertical: .5 };
    const options = { ...defaults };
    let destination = 'design';
    let busy = false;
    let result = null;
    let failure = '';

    function slider(name, min, max, step) {
      return `<label class="creator-image-editor__range">${label(name)}
        <input type="range" name="${name}" min="${min}" max="${max}" step="${step}" value="${options[name]}">
      </label>`;
    }

    function paint() {
      const preview = dialog.querySelector('canvas');
      draw(preview, image, options, 420);
      const { width, height, cropWidth, cropHeight } = cropRect(image, options);
      dialog.querySelector('[name="horizontal"]').disabled = busy || width - cropWidth < .001;
      dialog.querySelector('[name="vertical"]').disabled = busy || height - cropHeight < .001;
    }

    function render() {
      const focus = dialog.contains(document.activeElement) ? document.activeElement : null;
      dialog.innerHTML = `<form class="creator-image-editor__body">
        <h2 id="creator-image-editor-title">${e(title || label('title'))}</h2>
        <div class="creator-image-editor__layout">
          <div class="creator-image-editor__preview"><canvas role="img" aria-label="${label('preview')}"></canvas></div>
          <fieldset class="creator-fields"${busy ? ' disabled' : ''}>
            <label class="creator-field">${label('ratio')}<select name="ratio">
              ${Object.keys(ratios).map(value => `<option value="${value}"${value === options.ratio ? ' selected' : ''}>${label(value)}</option>`).join('')}
            </select></label>
            ${slider('zoom', 1, 3, .05)}${slider('horizontal', 0, 1, .01)}${slider('vertical', 0, 1, .01)}
            <div class="creator-actions">
              <button class="btn btn--outline" type="button" data-image-editor="rotate">${icon('refresh', 16)} ${label('rotate')}</button>
              <button class="btn btn--outline" type="button" data-image-editor="reset">${label('reset')}</button>
            </div>
          </fieldset>
        </div>
        ${allowLibrary ? `<fieldset class="creator-fields creator-image-destination"${busy ? ' disabled' : ''}>
          <legend>${label('destination')}</legend>
          ${['design', 'library'].map(key => `<label><input type="radio" name="destination" value="${key}"${key === destination ? ' checked' : ''}>${label(key)}</label>`).join('')}
        </fieldset>` : ''}
        ${failure ? `<p class="creator-feedback" role="alert" tabindex="-1">${e(failure)}</p>` : ''}
        <div class="creator-actions">
          <button class="btn btn--outline" type="button" data-image-editor="cancel"${busy ? ' disabled' : ''}>${label('cancel')}</button>
          <button class="btn btn--dark" type="submit"${busy ? ' disabled' : ''}>${label(busy ? 'saving' : destination === 'library' ? 'continue' : 'add')}</button>
        </div>
      </form>`;
      paint();
      if (failure) dialog.querySelector('[role="alert"]')?.focus();
      else if (focus?.name) dialog.querySelector(`[name="${focus.name}"]`)?.focus({ preventScroll: true });
      else if (focus?.dataset.imageEditor) dialog.querySelector(`[data-image-editor="${focus.dataset.imageEditor}"]`)?.focus({ preventScroll: true });
    }

    function close() { if (dialog.open) dialog.close(); }
    dialog.addEventListener('cancel', event => { if (busy) event.preventDefault(); });
    dialog.addEventListener('input', event => {
      if (busy) return;
      const { name, value } = event.target;
      if (name === 'destination') {
        destination = value;
        dialog.querySelector('button[type=submit]').textContent = label(destination === 'library' ? 'continue' : 'add');
        return;
      }
      if (name === 'ratio') options.ratio = value;
      if (['zoom', 'horizontal', 'vertical'].includes(name)) options[name] = Number(value);
      paint();
    });
    dialog.addEventListener('click', event => {
      if (busy) return;
      const action = event.target.closest('[data-image-editor]')?.dataset.imageEditor;
      if (action === 'cancel' || event.target === dialog) close();
      if (action === 'rotate') { options.turn = (options.turn + 1) % 4; paint(); }
      if (action === 'reset') { Object.assign(options, defaults); render(); }
    });
    dialog.addEventListener('submit', async event => {
      event.preventDefault();
      if (busy) return;
      busy = true;
      failure = '';
      render();
      try {
        const encodedLimit = selected.size > CREATOR_IMAGE_BYTES ? CREATOR_IMAGE_BYTES / 2 : CREATOR_IMAGE_BYTES;
        const blob = await encode(image, options, Math.min(maxBytes, encodedLimit));
        if (!dialog.open || signal?.aborted) return;
        const name = (selected.name || 'image').replace(/\.[^.]*$/u, '') + '.png';
        result = { file: new File([blob], name, { type: 'image/png' }), destination };
        close();
      } catch (error) {
        if (dialog.open) { failure = error.message; render(); }
      } finally {
        busy = false;
        if (dialog.open) render();
      }
    });
    const unlocalize = onLocaleChange(render);
    signal?.addEventListener('abort', close, { once: true });
    dialog.addEventListener('close', () => {
      image.close();
      unlocalize();
      signal?.removeEventListener('abort', close);
      dialog.remove();
      if (!signal?.aborted && trigger?.isConnected) trigger.focus({ preventScroll: true });
      resolve(signal?.aborted ? null : result);
    }, { once: true });
    render();
    document.body.append(dialog);
    dialog.showModal();
    dialog.querySelector('[name="ratio"]').focus();
  });
}
