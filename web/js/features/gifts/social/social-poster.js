import { t } from '../../../core/i18n.js';

export const heights = { story: 1920, post: 1350, square: 1080 };
const palettes = {
  rose: ['#fff7ed', '#edc6cf', '#702c46', '#b78254'],
  sage: ['#fbf7e8', '#bbd8c9', '#1f5045', '#91764c'],
  night: ['#35345e', '#151427', '#fff1d6', '#ebc780'],
};

function star(ctx, x, y, r) {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  for (const [dx, dy] of [[.65, 0], [0, 1], [-.65, 0], [0, -1]]) {
    ctx.quadraticCurveTo(x, y, x + dx * r, y + dy * r);
  }
  ctx.fill();
}

function background(ctx, height, [light, dark, , gold]) {
  const gradient = ctx.createRadialGradient(405, height * .36, 10, 520, height * .5, height * .78);
  gradient.addColorStop(0, light);
  gradient.addColorStop(1, dark);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 1080, height);
  ctx.save();
  ctx.strokeStyle = gold;
  ctx.lineWidth = 2;
  ctx.globalAlpha = .42;
  for (const [x, y] of [[-90, 12], [1170, height - 12]]) {
    for (const r of [317, 332, 380]) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, 2 * Math.PI);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function photo(ctx, image, x, y, width, height) {
  ctx.save();
  ctx.shadowColor = '#210c2940';
  ctx.shadowBlur = 38;
  ctx.shadowOffsetY = 24;
  ctx.drawImage(image, x, y, width, height);
  ctx.restore();
}

function drawQr(ctx, qr, center, side) {
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(qr, 540 - side / 2, Math.round(center - side / 2), side, side);
  ctx.restore();
}

const smooth = value => {
  const x = Math.max(0, Math.min(1, value));
  return x * x * (3 - 2 * x);
};

function opening(ctx, art, center, available, time) {
  const fold = Math.cos(Math.PI * smooth((time - .65) / .93));
  const rise = smooth((time - 1.54) / 1.2);
  const reveal = smooth((time - 2.74) / .93);
  const startWidth = Math.min(848, available * 1.39);
  const width = startWidth + (Math.min(startWidth, available * .75) - startWidth) * smooth((time - .62) / .94);
  const height = width * 2 / 3;
  const y = center - height / 2 + smooth((time - .95) / .65) * height * .48 + reveal * height * .3;
  const cardHeight = Math.min(available, 1100);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, center - available / 2 - 28, 1080, available + 52);
  ctx.clip();
  ctx.translate(540 - width / 2, y);
  ctx.globalAlpha = 1 - reveal;
  if (reveal < 1) {
    photo(ctx, art.inside, 0, 0, width, height);
    if (fold < 0) {
      ctx.save();
      ctx.scale(1, fold);
      ctx.drawImage(art.flap, 0, 0, width, height);
      ctx.restore();
    }
    if (rise > 0 && reveal === 0) {
      const h = height * .93;
      ctx.drawImage(art.card, (width - h / 1.4) / 2, height * (.04 - .98 * rise), h / 1.4, h);
    }
    ctx.drawImage(art.pocket, 0, 0, width, height);
    if (fold > 0) {
      ctx.scale(1, fold);
      ctx.drawImage(art.flap, 0, 0, width, height);
      ctx.globalAlpha = 1 - smooth((time - .32) / .4);
      ctx.drawImage(art.seal, 0, 0, width, height);
    }
  }
  ctx.restore();
  if (reveal > 0) {
    const h = height * .93 * (1 - reveal) + cardHeight * reveal;
    const top = center - height * .96 * (1 - reveal) - cardHeight / 2 * reveal;
    photo(ctx, art.card, 540 - h / 2.8, top, h / 1.4, h);
  }
}

// Both the interactive preview and the exported frames use this exact composition.
export function renderPoster(canvas, art, options, time = 0) {
  if (!art.qr) throw new Error('MISSING_GIFT_QR');
  const { layout, theme, format, motion } = options;
  const height = heights[layout];
  if (canvas.height !== height || canvas.width !== 1080) {
    canvas.width = 1080;
    canvas.height = height;
  }
  const ctx = canvas.getContext('2d');
  const palette = palettes[theme];
  const story = layout === 'story';
  const inset = story ? 260 : 60;
  const qrSide = layout === 'square' ? 212 : 248;
  const qrSpace = qrSide + 28;
  const center = (height - qrSpace) / 2;
  const available = height - inset * 2 - qrSpace - 235;
  background(ctx, height, palette);
  ctx.fillStyle = palette[3];
  for (let i = 0; i < 24; i++) {
    const x = i % 2 ? 66 + (i * 31 % 128) : 1014 - (i * 31 % 128);
    const y = inset + (i * 193 % (height - inset * 2));
    star(ctx, x, y, 8 + 6 * Math.sin(i * 3.8 + (motion ? time * 3 : 0)));
  }
  ctx.fillStyle = palette[2];
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'italic 52px Lora, Georgia, serif';
  // Ảnh story của hộp thư ẩn danh truyền tiêu đề và lời nhắc quét mã riêng.
  const title = art.title ?? (art.name ? t('social.for', { name: art.name }) : t('social.title'));
  ctx.fillText(title, 540, inset + 43, 840);
  if (art.picture) {
    const scale = Math.min(880 / art.picture.width, available / art.picture.height);
    const w = art.picture.width * scale, h = art.picture.height * scale;
    photo(ctx, art.picture, 540 - w / 2, center - h / 2, w, h);
  } else opening(ctx, art, center, available, format === 'card' ? 6 : time);
  // Draw last, outside the animated layers, so the code stays still and unobscured.
  drawQr(ctx, art.qr, height - inset - 114 - qrSide / 2, qrSide);
  ctx.font = '600 36px "Be Vietnam Pro", sans-serif';
  ctx.fillText(art.scan ?? t('social.scan'), 540, height - inset - 68, 960);
  ctx.font = 'italic 30px Georgia, serif';
  ctx.fillText('Momevia', 540, height - inset - 17);
}
