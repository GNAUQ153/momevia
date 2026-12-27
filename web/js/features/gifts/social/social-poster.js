import { t } from '../../../core/i18n.js';
import { QR_MARGIN } from '../qr.js';

export const heights = { story: 1920, post: 1350, square: 1080 };
// Font cần nạp trước khi vẽ: tiêu đề, chữ thường và chữ thương hiệu "momevia".
const POSTER_FONTS = ['italic 52px Lora', '600 36px "Be Vietnam Pro"', '400 28px "Be Vietnam Pro"', 'italic 600 56px Fraunces'];
// Kèm chữ có dấu để trình duyệt nạp cả phần font tiếng Việt, không chỉ phần Latin.
const SAMPLE_TEXT = 'Aa ấ ầ ẩ ẫ ậ ă ơ ư đ ệ ọ ụ ữ ỹ';
export const loadPosterFonts = () => Promise.all(POSTER_FONTS.map(font => document.fonts.load(font, SAMPLE_TEXT)));
const SITE = 'momevia.io.vn';
const CORAL = '#f45278';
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

function roundedRect(ctx, x, y, width, height, radius) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + width, y, x + width, y + height, radius);
  ctx.arcTo(x + width, y + height, x, y + height, radius);
  ctx.arcTo(x, y + height, x, y, radius);
  ctx.arcTo(x, y, x + width, y, radius);
  ctx.closePath();
}

// QR trong thẻ trắng bo góc ở góc dưới bên phải: nền trắng giữ vùng yên tĩnh để máy quét đọc được trên mọi phông nền.
// Bỏ viền trắng sẵn có của ảnh QR để ô mã to hơn trong cùng khung thẻ.
function drawQrCard(ctx, qr, x, y, side, gold) {
  const pad = 16;
  ctx.save();
  ctx.shadowColor = '#2a0f3333';
  ctx.shadowBlur = 30;
  ctx.shadowOffsetY = 12;
  ctx.fillStyle = '#ffffff';
  roundedRect(ctx, x, y, side + pad * 2, side + pad * 2, 26);
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  const crop = Math.min(QR_MARGIN, (qr.naturalWidth || qr.width) / 4);
  const source = (qr.naturalWidth || qr.width) - crop * 2;
  ctx.drawImage(qr, crop, crop, source, source, x + pad, y + pad, side, side);
  ctx.restore();
  // Hai ngôi sao nhỏ ở góc thẻ để mắt người xem dừng lại ở mã.
  ctx.fillStyle = gold;
  star(ctx, x - 6, y + 4, 16);
  star(ctx, x + 22, y - 22, 9);
}

// Mũi tên cong từ lời mời quét mã chỉ sang thẻ QR.
function arrow(ctx, fromX, fromY, toX, toY, color) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(fromX, fromY);
  ctx.quadraticCurveTo((fromX + toX) / 2, fromY - 46, toX, toY);
  ctx.stroke();
  const angle = Math.atan2(toY - (fromY - 46), toX - (fromX + toX) / 2);
  ctx.beginPath();
  ctx.moveTo(toX - 18 * Math.cos(angle - .5), toY - 18 * Math.sin(angle - .5));
  ctx.lineTo(toX, toY);
  ctx.lineTo(toX - 18 * Math.cos(angle + .5), toY - 18 * Math.sin(angle + .5));
  ctx.stroke();
  ctx.restore();
}

// Góc dưới: bên trái lời mời quét mã và tên miền Momevia, bên phải thẻ QR, hai khối cùng một hàng.
// qrBottom: đáy thẻ QR. Khối chữ (từ đỉnh dòng "Quét mã" tới chân tên miền, khoảng 168 px)
// canh giữa theo chiều cao thẻ: tâm khối chữ nằm cao hơn đường chân tên miền 72 px.
function drawFooter(ctx, art, side, qrBottom, [, , ink, gold]) {
  const margin = 64;
  const card = side + 32;
  const cardX = 1080 - margin - card;
  const cardY = qrBottom - card;
  const textWidth = cardX - margin - 56;
  const bottom = cardY + card / 2 + 72;
  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = ink;
  ctx.font = '600 36px "Be Vietnam Pro", sans-serif';
  const scan = art.scan ?? t('social.scan');
  const scanY = bottom - 128;
  ctx.fillText(scan, margin, scanY, textWidth);
  const scanEnd = margin + Math.min(textWidth, ctx.measureText(scan).width);
  arrow(ctx, Math.min(scanEnd + 18, cardX - 70), scanY - 14, cardX - 18, cardY + card * .4, gold);
  ctx.globalAlpha = .78;
  ctx.font = '400 28px "Be Vietnam Pro", sans-serif';
  ctx.fillText(t('social.cta'), margin, bottom - 72, textWidth);
  ctx.globalAlpha = 1;
  ctx.font = 'italic 600 56px Fraunces, Georgia, serif';
  const brand = SITE.split('.')[0];
  ctx.fillText(brand, margin, bottom - 8, textWidth);
  ctx.fillStyle = CORAL;
  ctx.fillText(SITE.slice(brand.length), margin + ctx.measureText(brand).width + 2, bottom - 8);
  ctx.restore();
  drawQrCard(ctx, art.qr, cardX, cardY, side, gold);
  return cardY;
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
  // QR nhỏ hơn bản cũ (248) nhưng vẫn trên 3 cm khi xem story trên điện thoại.
  // Thẻ QR: story 208 px, bài viết 196 px, vuông 176 px; bỏ viền ảnh QR nên ô mã gần bằng bản 248 px cũ.
  const qrSide = { story: 176, post: 164, square: 144 }[layout];
  // Story: thẻ QR và khối chữ nằm sát mép dưới (đáy thẻ cách đáy ảnh 82 px).
  const qrBottom = story ? height - 82 : height - inset;
  const titleBottom = inset + 90;
  // Đỉnh vùng chữ và QR: đỉnh thẻ QR, vì thẻ cao hơn khối chữ canh giữa bên cạnh.
  const footerTop = qrBottom - qrSide - 32;
  const center = (titleBottom + footerTop) / 2;
  const available = footerTop - titleBottom - (story ? 110 : 60);
  background(ctx, height, palette);
  ctx.fillStyle = palette[3];
  for (let i = 0; i < 24; i++) {
    const x = i % 2 ? 66 + (i * 31 % 128) : 1014 - (i * 31 % 128);
    const y = inset + (i * 193 % (height - inset * 2));
    // Không rắc sao lên vùng chữ và mã QR ở góc dưới.
    if (y > footerTop - 40) continue;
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
  drawFooter(ctx, art, qrSide, qrBottom, palette);
}
