import { CARD_SIZE } from '../../../../shared/card-studio/index.js';

// Dùng từng dòng chữ đã dàn trang thay vì vùng kéo giãn của lớp chữ.
function contentBoxes(card) {
  const bounds = card.getBoundingClientRect();
  if (!bounds.width) return [];
  const ratio = CARD_SIZE.width / bounds.width;
  const result = [];
  for (const el of card.querySelectorAll('.cs-card__elements > .cs-el:not(.is-hidden)')) {
    const text = el.querySelector('.cs-el__text');
    const rects = [];
    if (text) {
      // Các span căn giữa rộng bằng cả khung. Đo nút chữ để loại phần trống hai bên.
      const range = card.ownerDocument.createRange();
      const walker = card.ownerDocument.createTreeWalker(text, 4); // NodeFilter.SHOW_TEXT
      while (walker.nextNode()) {
        if (!walker.currentNode.textContent.trim()) continue;
        range.selectNodeContents(walker.currentNode);
        rects.push(...range.getClientRects());
      }
    } else rects.push(el.getBoundingClientRect());
    for (const rect of rects) {
      if (rect.width && rect.height) result.push({
        text: Boolean(text), photo: el.classList.contains('cs-el--image'),
        x: (rect.left - bounds.left) * ratio, y: (rect.top - bounds.top) * ratio,
        width: rect.width * ratio, height: rect.height * ratio,
      });
    }
  }
  return result;
}

function intersects(a, b, gap = 0) {
  return a.x < b.x + b.width + gap && a.x + a.width + gap > b.x
    && a.y < b.y + b.height + gap && a.y + a.height + gap > b.y;
}

export function photoCoversText(card) {
  const boxes = contentBoxes(card);
  return boxes.some((box, i) => box.photo && boxes.slice(0, i).some(other => other.text && intersects(box, other)));
}

// Không thay đổi vị trí của các lớp cũ.
export function freePhotoSlot(card) {
  if (!card) return null;
  const boxes = contentBoxes(card);
  if (!boxes.length) return null;
  const { width, height } = CARD_SIZE;
  for (const size of [260, 210, 160]) {
    const cy = (height - size) / 2;
    for (let dy = 0; dy <= cy - 20; dy += 10) {
      for (const y of [cy - dy, cy + dy]) {
        for (const x of [(width - size) / 2, 24, width - size - 24]) {
          const candidate = { x, y, width: size, height: size };
          if (!boxes.some(box => intersects(candidate, box, 18))) return candidate;
        }
      }
    }
  }
  return null;
}
