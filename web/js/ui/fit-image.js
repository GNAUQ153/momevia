// Thu nhỏ ảnh ngay trên máy trước khi tải lên: ảnh chụp điện thoại thường 3–10 MB, máy chủ nhận tối đa 2 MB.
// Ảnh PNG/JPEG/WebP đã vừa giới hạn được gửi nguyên; ảnh lớn hơn hoặc định dạng khác (GIF, AVIF, BMP...)
// mà trình duyệt đọc được sẽ được vẽ lại và mã hoá WebP (hoặc JPEG khi trình duyệt không mã hoá được WebP).

export const UPLOAD_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
export const UPLOAD_IMAGE_BYTES = 2 * 1024 * 1024;
// Chừa khoảng trống vì máy chủ mã hoá lại ảnh; cạnh dài 2560px vẫn nét trên màn hình thiệp.
const TARGET_BYTES = Math.floor(1.6 * 1024 * 1024);
const MAX_EDGE = 2560;
const QUALITIES = [0.88, 0.8, 0.72, 0.64];

const fits = file => UPLOAD_IMAGE_TYPES.includes(file.type) && file.size <= UPLOAD_IMAGE_BYTES;

async function decode(file) {
  if (typeof createImageBitmap === 'function') {
    try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); }
    catch { /* Trình duyệt cũ không nhận tuỳ chọn: thử lại bằng thẻ img. */ }
  }
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.decoding = 'async';
    image.src = url;
    await image.decode();
    return image;
  } finally { URL.revokeObjectURL(url); }
}

function encode(canvas, type, quality) {
  return new Promise(resolve => canvas.toBlob(blob => resolve(blob), type, quality));
}

function baseName(name) {
  return (String(name || 'anh').replace(/\.[^.]+$/u, '') || 'anh').slice(0, 80);
}

/**
 * @param {File | Blob} file
 * @returns {Promise<File | Blob | null>} Ảnh vừa giới hạn tải lên, hoặc null khi không đọc hay thu nhỏ được.
 */
export async function fitImageForUpload(file) {
  if (!file) return null;
  if (fits(file)) return file;
  if (!String(file.type || '').startsWith('image/') && file.type) return null;
  let source;
  try { source = await decode(file); } catch { return null; }
  const width = source.naturalWidth || source.width;
  const height = source.naturalHeight || source.height;
  if (!width || !height) return null;
  let scale = Math.min(1, MAX_EDGE / Math.max(width, height));
  try {
    for (let round = 0; round < 4; round++) {
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
      const context = canvas.getContext('2d');
      if (!context) return null;
      context.imageSmoothingQuality = 'high';
      context.drawImage(source, 0, 0, canvas.width, canvas.height);
      for (const quality of QUALITIES) {
        let blob = await encode(canvas, 'image/webp', quality);
        // Safari cũ trả PNG khi không mã hoá được WebP: dùng JPEG trên nền trắng thay cho vùng trong suốt.
        if (blob && blob.type !== 'image/webp') {
          context.globalCompositeOperation = 'destination-over';
          context.fillStyle = '#ffffff';
          context.fillRect(0, 0, canvas.width, canvas.height);
          context.globalCompositeOperation = 'source-over';
          blob = await encode(canvas, 'image/jpeg', quality);
        }
        if (blob && UPLOAD_IMAGE_TYPES.includes(blob.type) && blob.size <= TARGET_BYTES) {
          const ext = blob.type === 'image/webp' ? 'webp' : 'jpg';
          return typeof File === 'function' ? new File([blob], `${baseName(file.name)}.${ext}`, { type: blob.type }) : blob;
        }
      }
      scale *= 0.75;
    }
    return null;
  } finally { source.close?.(); }
}
