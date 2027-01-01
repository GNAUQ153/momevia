import { CARD_SIZE, PAPER_SIZE } from '../../../../shared/card-studio/model.js';
import { containUtility, elementBounds } from '../../../../shared/card-studio/layout/utility-layout.js';

// Tỉ lệ và tâm cũ chỉ dùng để đọc bố cục đã lưu trước khi có chế độ kéo theo đường bao.
// Phần tử cuối: vùng chữ nhật lớn nhất nằm gọn trong hình đã thu còn 88% (chừa viền in và viền đôi),
// tính theo % trang [trên, hai bên, dưới, đáy nút]; form hồi đáp đặt trong vùng này. "Đáy nút" (chỉ tim):
// hình còn rộng ≥ 260/600 tới đó, đủ cho nút Gửi nằm ở mũi tim, thấp hơn các ô nhập.
const shapes = {
  square: ['M0 120H600V720H0Z', .69, 420, [19, 6, 19]],
  circle: ['M300 120a300 300 0 1 1 0 600a300 300 0 1 1 0-600Z', .56, 420, [28, 18.7, 28]],
  oval: ['M300 0a300 420 0 1 1 0 840a300 420 0 1 1 0-840Z', .67, 420, [18.5, 19.3, 18.5]],
  triangle: ['M300 120L600 720H0Z', .37, 530, [50, 28, 19]],
  heart: ['M300 715C262 670 0 506 0 312C0 135 183 60 300 221C417 60 600 135 600 312C600 506 338 670 300 715Z', .39, 400, [29.2, 17, 41.7, 32.7]],
  star: ['M300 120L393 309L600 338L450 484L486 692L300 594L114 692L150 484L0 338L207 309Z', .24, 420, [39.3, 28, 32.1]],
};

export function paperGeometry(card) {
  const spec = shapes[card.paperShape];
  const size = Math.max(PAPER_SIZE.min, Math.min(PAPER_SIZE.max, card.paperSize ?? 100)) / 100;
  const height = spec && card.paperShape !== 'oval' ? 600 : CARD_SIZE.height;
  return { path: spec?.[0], scale: spec?.[1] ?? 1, center: spec?.[2] ?? 420, safe: spec?.[3], size, height };
}

function legacyPlacement(card) {
  const { scale, center } = paperGeometry(card);
  const boxes = card.elements.filter(el => !el.hidden).map(el => elementBounds(containUtility(el)));
  // Preserve pen registration. A sparse layout can use more of the paper than
  // a full-page design, without stretching text or changing its aspect ratio.
  if (card.ink?.length || !boxes.length)
    boxes.push({ x: 0, y: 0, ...CARD_SIZE });
  const left = Math.min(...boxes.map(b => b.x)), right = Math.max(...boxes.map(b => b.x + b.width));
  const top = Math.min(...boxes.map(b => b.y)), bottom = Math.max(...boxes.map(b => b.y + b.height));
  const ratio = Math.min(1, 600 * scale / (right - left), 840 * scale / (bottom - top));
  const fit = (min, max, radius) => Math.min(radius - max * ratio, Math.max(-radius - min * ratio, 0));
  const x = fit(left - 300, right - 300, 300 * scale);
  const y = fit(top - 420, bottom - 420, 420 * scale) + center - 420;
  return { ratio, x, y };
}

export function fitPaperContent(node, card) {
  const { path } = paperGeometry(card);
  node.toggleAttribute('data-shaped', Boolean(path));
  node.style.removeProperty('--paper-content');
  node.style.removeProperty('--paper-clip');
  if (!path) return;
  if (card.paperLayout === 'contour') {
    node.style.setProperty('--paper-clip', `path("${path}")`);
    return;
  }
  const { x, y, ratio } = legacyPlacement(card);
  node.style.setProperty('--paper-content', `translate(${x}px, ${y}px) scale(${ratio})`);
}

// Chuyển vị trí đang nhìn thấy sang tọa độ giấy một lần. Bản gốc vẫn dùng được cho Hoàn tác.
export function placePaperLayers(card, { ratio, x, y }) {
  const left = 300 * (1 - ratio) + x;
  const top = 420 * (1 - ratio) + y;
  const elements = card.elements.map(model => {
    const item = containUtility(model);
    const next = { ...item, x: left + item.x * ratio, y: top + item.y * ratio,
      width: Math.max(4, item.width * ratio), height: Math.max(4, item.height * ratio) };
    if (item.type === 'text') {
      next.props = { ...item.props, size: Math.max(8, item.props.size * ratio) };
      if (item.props.letterSpacing != null) next.props.letterSpacing *= ratio;
    }
    return next;
  });
  const result = { ...card, paperLayout: 'contour', elements };
  if (card.ink?.length) result.ink = card.ink.map(stroke => ({
    ...stroke, width: Math.max(1, stroke.width * ratio),
    points: stroke.points.map((v, index) => (index % 2 ? top : left) + v * ratio),
  }));
  return result;
}

export function editablePaper(card) {
  if (card.paperLayout === 'contour' || !paperGeometry(card).path) return card;
  return placePaperLayers(card, legacyPlacement(card));
}
