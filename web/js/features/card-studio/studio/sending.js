import { cardPages, elementId, pageCard } from '../../../shared/card-studio/model.js';
import { cardText } from '../card-text.js';
import { placeNewLayers } from './editing/paper-bounds.js';

// Chỉ điền bố cục khi bắt đầu từ giấy trắng. Ba lớp này vẫn là lớp chữ thường,
// có thể kéo, sửa kiểu, bỏ liên kết hoặc xoá bằng công cụ hiện có.
export function addBlankCardText(design, preferredFont) {
  const { card } = design;
  if (design.templateId || !design.items.card.enabled || card.elements.length) return;
  const layers = [
    ['recipientName', 70, 160, 'display', 48],
    ['message', 250, 340, 'serif', 28],
    ['senderName', 615, 150, 'italic', 32],
  ].map(([binding, y, height, font, size]) => ({
    id: elementId(), type: 'text', x: 50, y, width: 500, height, rotation: 0,
    props: { binding, text: '', font: preferredFont(font), size, color: card.borderColor, align: 'center', lineHeight: 1.3 },
  }));
  if (layers.every(layer => layer.props.font)) card.elements.push(...(card.paperLayout ? placeNewLayers(card, layers) : layers));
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

// Ở bố cục A4, nhập thông tin sự kiện không tự thêm trang. Chỉ gợi ý kiểm tra
// những giá trị đã nhập mà chưa thấy trong phần người nhận đọc được.
export function invitationReviewFields(document) {
  const design = document.cardStudio;
  if (design?.mode !== 'invitation' || design.details?.layout !== 'pages' || !design.items.card.enabled) return [];
  const event = design.event ?? {};
  const pages = cardPages(design);
  const elements = pages.flatMap(page => pageCard(design, page.id).elements).filter(item => !item.hidden);
  const text = elements.filter(item => item.type === 'text').map(item => cardText(document, item) || '');
  const utilities = elements.filter(item => item.type === 'utility').map(item => item.props);
  const includes = value => text.some(line => line.includes(value));
  const missing = [];
  if (event.time && !includes(event.time) && !utilities.some(props => props.kind === 'dateTime'
    && (props.dateTime ? props.dateTime.slice(11, 16) === event.time : Boolean(event.date)))) {
    missing.push('cardStudio.event.time');
  }
  for (const field of ['place', 'mapQuery']) {
    const value = event[field]?.trim();
    if (!value || includes(value)) continue;
    if (utilities.some(props => props.kind === 'map'
      && (props.text?.trim() || event.mapQuery?.trim() || event.place?.trim()) === value)) continue;
    missing.push('cardStudio.event.' + field);
  }
  if (design.details.signature?.trim() && !pages.some(page => page.id !== 'main')) {
    missing.push('cardStudio.details.signature');
  }
  return missing;
}
