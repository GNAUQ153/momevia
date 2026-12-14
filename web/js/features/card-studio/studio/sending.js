import { elementId, pageCard } from '../../../shared/card-studio/model.js';
import { cardText } from '../card-text.js';

// Chỉ điền bố cục khi bắt đầu từ giấy trắng. Ba lớp này vẫn là lớp chữ thường,
// có thể kéo, sửa kiểu, bỏ liên kết hoặc xoá bằng công cụ hiện có.
export function addBlankCardText(design, preferredFont) {
  const { card } = design;
  if (design.templateId || !design.items.card.enabled || card.elements.length || card.ink?.length) return;
  const layers = [
    ['recipientName', 70, 160, 'display', 48],
    ['message', 250, 340, 'serif', 28],
    ['senderName', 615, 150, 'italic', 32],
  ].map(([binding, y, height, font, size]) => ({
    id: elementId(), type: 'text', x: 50, y, width: 500, height, rotation: 0,
    props: { binding, text: '', font: preferredFont(font), size, color: card.borderColor, align: 'center', lineHeight: 1.3 },
  }));
  if (layers.every(layer => layer.props.font)) card.elements.push(...layers);
}

export function emptyMainCard(document) {
  const design = document.cardStudio;
  if (!design?.items.card.enabled) return false;
  const card = pageCard(design, design.items.card.pageId ?? 'main');
  if (card.ink?.length) return false;
  return !card.elements.some(element => {
    if (element.hidden) return false;
    if (element.type === 'text') return Boolean(cardText(document, element)?.trim());
    if (element.type === 'image') return Boolean(element.props.assetId || element.props.occasionPhoto);
    return true;
  });
}
