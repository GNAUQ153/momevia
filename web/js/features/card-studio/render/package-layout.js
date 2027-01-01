import { PACKAGING_OPENINGS } from '../../../shared/card-studio/packaging.js';

// The book opens to a 74% spread. The spine is at the left edge of the
// closed cover, not the middle of the inset right-hand compartment.
const book = PACKAGING_OPENINGS.book;
const extension = .39;
const spine = .48;
export function setSpreadSide(node, fraction) {
  const distance = spine - (book.well[0] - extension + fraction * (book.well[2] + extension));
  node.toggleAttribute('data-left-page', distance > 0);
  if (distance > 0) node.style.setProperty('--spine-distance', distance * 100 + 'cqw');
  else node.style.removeProperty('--spine-distance');
}

// Các ô chỉ gợi ý vị trí ban đầu. Sau khi kéo, lưu tâm vật phẩm theo phần trăm
// toàn bộ vùng mở để dùng lại được ở mức zoom và kích thước màn hình khác.
export function packageArea(well, kind) {
  // Khi mở sổ, vùng mặc định nằm bên phải. Mở rộng sang trang trái đối xứng.
  const extra = kind === 'book' ? well.clientWidth * extension / book.well[2] : 0;
  return { left: -extra, width: well.clientWidth + extra, height: well.clientHeight };
}

export function fitPackageItem(area, cell, aspect, angle, size) {
  const radians = angle * Math.PI / 180;
  const cos = Math.abs(Math.cos(radians)), sin = Math.abs(Math.sin(radians));
  const rotatedWidth = aspect * cos + sin;
  const rotatedHeight = aspect * sin + cos;
  const height = Math.min(cell.width / rotatedWidth, cell.height / rotatedHeight) * .92 * size;
  const width = height * aspect;
  const minX = height * rotatedWidth / area.width * 50;
  const minY = height * rotatedHeight / area.height * 50;
  return {
    ...area, itemWidth: width, itemHeight: height,
    minX, maxX: 100 - minX, minY, maxY: 100 - minY,
    x: (cell.left + cell.width / 2 - area.left) / area.width * 100,
    y: (cell.top + cell.height / 2) / area.height * 100,
  };
}

export function placePackageItem(node, bounds, position) {
  const x = Math.min(bounds.maxX, Math.max(bounds.minX, position.x));
  const y = Math.min(bounds.maxY, Math.max(bounds.minY, position.y));
  if (bounds.left < 0) setSpreadSide(node, x / 100);
  node.style.left = bounds.left + bounds.width * x / 100 - bounds.itemWidth / 2 + 'px';
  node.style.top = bounds.height * y / 100 - bounds.itemHeight / 2 + 'px';
  node.style.setProperty('--item-shift-x', String(x));
  node.style.setProperty('--item-shift-y', String(y));
}
