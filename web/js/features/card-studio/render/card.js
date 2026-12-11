import { letteringFonts } from '../../../shared/card-studio/fonts.js';
import { occasionPhotoUrl } from '../../../shared/card-studio/occasion-photos.js';
import { containUtility } from '../../../shared/card-studio/utility-layout.js';
import { CARD_SIZE } from '../../../shared/card-studio/index.js';
import { html, luminance, paperLayers, patternPaint, svg, textureOverlay, uid } from './paint.js';
import { renderUtility } from './utilities.js';
import { framePlaceholder, renderSticker } from './sticker.js';
import { renderRandomGift } from './random-gift.js';
import { inkLayer, inkPath } from './ink.js';

const families = Object.fromEntries(letteringFonts.map(([id, name, fallback]) => [
  id, { family: '"' + name + '", ' + fallback, style: 'normal' },
]));
// Older documents can select Fraunces by a style preset.
export const CARD_FONTS = Object.freeze({
  ...families,
  serif: families.display,
  italic: { ...families.display, style: 'italic' },
});

export function applyCardResponseTheme(node, card, config, signal) {
  const text = card.elements.filter(element => element.type === 'text' && !element.hidden);
  const heading = text.reduce((largest, element) => !largest || element.props.size > largest.props.size ? element : largest, null)?.props;
  const body = text.find(element => element.props.binding === 'message')?.props ??
    text.find(element => element.props !== heading && !CARD_FONTS[element.props.font]?.family.endsWith('cursive'))?.props;
  const bodyInk = body?.color ?? heading?.color;
  const accent = config?.accent ?? heading?.color ?? card.borderColor;
  const headingFont = CARD_FONTS[config?.font ?? heading?.font] ?? CARD_FONTS.display;
  const bodyFont = CARD_FONTS[config?.font ?? body?.font] ?? CARD_FONTS.sans;
  const surface = {
    ...card,
    paper: config?.paper ?? card.paper,
    border: config?.border === 'single' ? 'fine' : config?.border ?? card.border,
    borderColor: config?.accent ?? card.borderColor,
    pattern: config?.pattern === 'lined' ? 'ruled-paper' : config?.pattern ?? card.pattern,
  };
  node.classList.add('cs-response-theme');
  for (const [name, value] of Object.entries({
    paper: config?.paper ?? card.paper,
    accent,
    ink: config?.ink ?? bodyInk ?? accent,
    'button-ink': luminance(accent) > .57 ? '#18121a' : '#ffffff',
    'heading-font': headingFont.family,
    'heading-style': heading?.italic && !config?.font ? 'italic' : headingFont.style,
    'body-font': bodyFont.family,
    'rule-color': surface.borderColor,
    'control-ink': luminance(surface.paper) > .52 ? '#392c35' : '#fff7ee',
    'frame-inset': (['christmas-plaid', 'leopard-print', 'circus-print'].includes(surface.border) ? surface.borderThickness ?? 4 : 4.5) + '%',
  })) node.style.setProperty('--cs-response-' + name, value);
  const accentSticker = card.elements.find(element => element.type === 'sticker' && !element.hidden &&
    !element.props.assetId && !element.props.photoAssetIds?.length && !element.props.videoAssetId);
  for (const panel of node.querySelectorAll('.reply-card')) {
    panel.dataset.inheritedPaper = '';
    const paperHost = panel.closest('.cs-detail--response') ?? panel;
    panel.querySelector(':scope > .reply-card__decoration')?.remove();
    const decoration = accentSticker && renderSticker(accentSticker.props.sticker, { ...accentSticker.props, animate: false });
    if (decoration) {
      decoration.classList.add('reply-card__decoration');
      panel.append(decoration);
    }
    const renderPaper = height => {
      const art = paper(surface, height);
      art.classList.replace('cs-card__paper', 'reply-card__paper');
      paperHost.querySelector(':scope > .reply-card__paper')?.remove();
      paperHost.prepend(art);
    };
    const heightAt = (width, height) => Math.max(160, Math.round(CARD_SIZE.width * height / width));
    let height = paperHost.offsetWidth ? heightAt(paperHost.offsetWidth, paperHost.offsetHeight) : CARD_SIZE.height;
    renderPaper(height);
    if (signal && globalThis.ResizeObserver) {
      const observer = new ResizeObserver(() => {
        if (!paperHost.offsetWidth) return;
        const next = heightAt(paperHost.offsetWidth, paperHost.offsetHeight);
        if (height === next) return;
        height = next;
        renderPaper(height);
      });
      observer.observe(paperHost);
      signal.addEventListener('abort', () => observer.disconnect(), { once: true });
    }
  }
}

// Mép giấy xé tay (deckle) và viền vỏ sò: sinh tất định từ kích thước, không ngẫu nhiên giữa các lần vẽ.
function deckle({ width, height }) {
  const jag = (index, amplitude) => Math.sin(index * 12.9898) * 43758.5453 % 1 * amplitude;
  const points = [];
  for (let x = 0; x <= width; x += 12) points.push([x, Math.abs(jag(x, 3))]);
  for (let y = 0; y <= height; y += 12) points.push([width - Math.abs(jag(y + 7, 3)), y]);
  for (let x = width; x >= 0; x -= 12) points.push([x, height - Math.abs(jag(x + 3, 3))]);
  for (let y = height; y >= 0; y -= 12) points.push([Math.abs(jag(y + 11, 3)), y]);
  return `M${points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}Z`;
}
function scallop({ width, height }, inset, radius) {
  const x0 = inset, y0 = inset, x1 = width - inset, y1 = height - inset;
  let d = `M${x0} ${y0}`;
  const run = (from, to, axis, sign) => {
    const count = Math.max(2, Math.round(Math.abs(to - from) / (radius * 2)));
    const step = (to - from) / count;
    for (let index = 0; index < count; index++)
      d += axis === 'x' ? `a${Math.abs(step) / 2} ${radius} 0 0 ${sign} ${step} 0` : `a${radius} ${Math.abs(step) / 2} 0 0 ${sign} 0 ${step}`;
  };
  run(x0, x1, 'x', 1); run(y0, y1, 'y', 1); run(x1, x0, 'x', 1); run(y1, y0, 'y', 1);
  return d + 'Z';
}

function paper(card, height = CARD_SIZE.height) {
  const { width } = CARD_SIZE;
  const size = { width, height };
  const root = svg('svg', { class: 'cs-card__paper', viewBox: ['0', '0', width, height].join(' '), 'aria-hidden': 'true' });
  const defs = svg('defs');
  const outer = svg('rect', { width, height, rx: 6 });
  let shape = outer;
  root.append(defs);
  if (['christmas-plaid', 'leopard-print', 'circus-print'].includes(card.border)) {
    // Lớp giấy bo tròn phủ lên vải, chừa viền đều theo chiều rộng thiệp.
    const inset = width * (card.borderThickness ?? 4) / 100;
    const christmas = card.border === 'christmas-plaid';
    const print = christmas
      ? patternPaint(defs, 'christmas-tartan', card.borderColor, { size: 104, rotate: 45 })
      : patternPaint(defs, card.border === 'circus-print' ? 'circus-diamonds' : 'leopard', card.borderColor, { size: 43 });
    const cloth = outer.cloneNode();
    cloth.setAttribute('fill', print);
    const backing = outer.cloneNode();
    backing.setAttribute('fill', christmas ? '#ddd2b3' : card.paper);
    root.append(backing, cloth, textureOverlay(defs, 'linen', outer), textureOverlay(defs, 'grain', outer));
    shape = svg('rect', { x: inset, y: inset, width: width - inset * 2, height: height - inset * 2, rx: 20 });
  }
  if (card.border === 'deckle') shape = svg('path', { d: deckle(size) });
  root.append(...paperLayers(defs, shape, { color: card.paper, pattern: card.pattern, patternColor: card.patternColor,
    material: card.material, texture: card.texture, patternSize: 34 }));
  const line = attrs => svg('rect', { fill: 'none', stroke: card.borderColor, ...attrs });
  if (card.border === 'ticket-corners') root.append(svg('svg', { x: 20, y: 22, width: 560, height: height - 44, viewBox: '0 0 300 425', preserveAspectRatio: 'none' },
    svg('path', { d: 'M17 2H283Q283 17 298 17V408Q283 408 283 423H17Q17 408 2 408V17Q17 17 17 2Z', fill: 'none', stroke: card.borderColor, 'stroke-width': .85 })));
  if (card.border === 'fine') root.append(line({ x: 22, y: 22, width: 556, height: height - 44, rx: 2, 'stroke-width': 1.4 }));
  if (card.border === 'double') root.append(line({ x: 18, y: 18, width: 564, height: height - 36, 'stroke-width': 2.6 }), line({ x: 27, y: 27, width: 546, height: height - 54, 'stroke-width': 1 }));
  if (card.border === 'scallop') root.append(svg('path', { d: scallop(size, 22, 11), fill: 'none', stroke: card.borderColor, 'stroke-width': 2 }));
  return root;
}

function shapeArt({ shape, fill = '#000000', stroke = '#000000', strokeWidth = 2 }, width, height) {
  const root = svg('svg', { viewBox: `0 0 ${width} ${height}`, preserveAspectRatio: 'none', 'aria-hidden': 'true' });
  const middle = height / 2;
  if (shape === 'line') root.append(svg('path', { d: `M0 ${middle}H${width}`, stroke, 'stroke-width': strokeWidth, fill: 'none' }));
  if (shape === 'divider') root.append(
    svg('path', { d: `M0 ${middle}H${width / 2 - 10}M${width / 2 + 10} ${middle}H${width}`, stroke, 'stroke-width': strokeWidth, fill: 'none' }),
    svg('path', { d: `M${width / 2} ${middle - 5}L${width / 2 + 5} ${middle}L${width / 2} ${middle + 5}L${width / 2 - 5} ${middle}Z`, fill: stroke }));
  if (shape === 'rect') root.append(svg('rect', { x: strokeWidth / 2, y: strokeWidth / 2, width: width - strokeWidth, height: height - strokeWidth, fill, stroke, 'stroke-width': strokeWidth }));
  if (shape === 'ellipse') root.append(svg('ellipse', { cx: width / 2, cy: middle, rx: width / 2 - strokeWidth, ry: middle - strokeWidth, fill, stroke, 'stroke-width': strokeWidth }));
  return root;
}

/**
 * Thiệp chính: giấy (SVG) + các element độc lập (chữ, ảnh, sticker, hình) theo toạ độ logic 600 × 840.
 * Dùng chung cho Studio (editable), Xem trước và trang người nhận.
 */
export class CardView {
  #options;
  #event;
  element;

  /**
   * @param {{ assetUrl: (id: string) => string, text: (element: object) => string,
   *   placeholder?: (element: object) => string, editing?: boolean, labels?: Record<string, string>,
   *   photoPlaceholder?: boolean }} options
   * `photoPlaceholder`: ô ảnh/khung ảnh trống hiện cảnh trời mây. Mặc định chỉ khi đang chỉnh trong Studio;
   * bản thiệp thu nhỏ trong cảnh phong thư của Studio bật riêng để khớp với khung thiết kế.
   */
  constructor(options) {
    this.#options = options;
    this.element = html('div', 'cs-card');
    this.element.style.width = `${CARD_SIZE.width}px`;
    this.element.style.height = `${CARD_SIZE.height}px`;
  }

  render(design) {
    this.#event = design.event;
    const card = design.card;
    const layer = html('div', 'cs-card__elements');
    for (const [index, model] of card.elements.entries()) {
      if (model.hidden && !this.#options.editing) continue;
      layer.append(this.renderElement(model, index));
    }
    this.element.replaceChildren(paper(card), layer);
    if (card.ink?.length) {
      const ink = inkLayer('cs-card__ink');
      ink.append(...card.ink.map(inkPath));
      this.element.append(ink);
    }
    return this.element;
  }

  node(id) {
    return this.element.querySelector(`[data-element-id="${CSS.escape(id)}"]`);
  }

  renderElement(model, index) {
    const node = html('div', `cs-el cs-el--${model.type}`);
    node.dataset.elementId = model.id;
    if (model.hidden) node.classList.add('is-hidden');
    node.style.zIndex = String(index + 1);
    this.place(node, containUtility(model));
    const content = this.#content(model);
    if (content) node.append(content);
    return node;
  }

  // Vị trí/kích thước/góc theo toạ độ logic; Studio gọi lại khi kéo để vẽ ngay không chờ lưu.
  place(node, { x, y, width, height, rotation }) {
    Object.assign(node.style, { left: `${x}px`, top: `${y}px`, width: `${width}px`, height: `${height}px`,
      transform: rotation ? `rotate(${rotation}deg)` : '' });
  }

  #content(model) {
    const props = model.props;
    if (model.type === 'text') {
      const font = CARD_FONTS[props.font] ?? CARD_FONTS.sans;
      const value = this.#options.text(model);
      const node = html('div', 'cs-el__text', value || this.#options.placeholder?.(model) || '');
      const emphasis = props.emphasis;
      const index = value && emphasis ? value.indexOf(emphasis) : -1;
      if (index >= 0) {
        const line = html('span', '', value.slice(0, index), html('em', '', emphasis), value.slice(index + emphasis.length));
        node.replaceChildren(line);
      }
      if (!value) node.classList.add('is-placeholder');
      Object.assign(node.style, {
        fontFamily: font.family, fontStyle: props.italic || font.style === 'italic' ? 'italic' : 'normal',
        fontSize: `${props.size}px`, fontWeight: String(props.weight ?? 400), color: props.color, textAlign: props.align,
        letterSpacing: `${props.letterSpacing ?? 0}px`, lineHeight: String(props.lineHeight ?? 1.25),
        textTransform: props.uppercase ? 'uppercase' : 'none',
        textDecorationLine: [props.underline && 'underline', props.strike && 'line-through'].filter(Boolean).join(' ') || 'none',
      });
      if (props.curve) {
        const { width, height } = model;
        const format = content => props.uppercase ? content.toLocaleUpperCase() : content;
        const label = format(node.textContent.replace(/\s+/g, ' ').trim());
        const highlight = format(emphasis?.trim() ?? '');
        const at = highlight ? label.indexOf(highlight) : -1;
        const inset = Math.min(width * .1, props.size * .22);
        const bend = props.curve / 100 * Math.min(width * .40, height * .78);
        const base = height * .56 + bend * .24;
        const id = uid('curved-text');
        const offsets = { left: ['0%', 'start'], center: ['50%', 'middle'], right: ['100%', 'end'] };
        const [startOffset, anchor] = offsets[props.align] ?? offsets.center;
        const track = svg('textPath', { href: '#' + id, startOffset });
        if (at < 0) track.textContent = label;
        else track.append(label.slice(0, at), svg('tspan', { 'font-style': 'italic' }, highlight), label.slice(at + highlight.length));
        const text = svg('text', { fill: 'currentColor', 'text-anchor': anchor }, track);
        const art = svg('svg', { class: 'cs-curved-text', viewBox: `0 0 ${width} ${height}` },
          svg('defs', {}, svg('path', { id, d: `M${inset} ${base} Q${width / 2} ${base - bend} ${width - inset} ${base}` })),
          text);
        node.replaceChildren(art);
      }
      return node;
    }
    if (model.type === 'image') return this.#photo(model);
    // Người nhận trúng quà trên thiệp: pháo giấy bung trong khung Random Gift.
    if (model.type === 'randomGift') return renderRandomGift(props, { ...this.#options, celebrate: Boolean(this.#options.interactive) });
    if (model.type === 'sticker') {
      const art = renderSticker(props.sticker, { ...props, videoControls: !this.#options.editing && !this.#options.thumbnail,
        framePlaceholder: this.#photoPlaceholder() }, this.#options.assetUrl);
      if (props.animate && !art?.dataset.motion) art?.classList.add('is-animated');
      return art;
    }
    if (model.type === 'utility') {
      const utility = renderUtility(props, { ...this.#options, event: this.#event });
      if (props.kind === 'calendar') {
        const font = CARD_FONTS[props.font] ?? CARD_FONTS.sans;
        Object.assign(utility.style, { fontFamily: font.family, fontStyle: font.style, color: props.color ?? '' });
      }
      return utility;
    }
    return shapeArt(props, model.width, model.height);
  }

  #photoPlaceholder() {
    return Boolean(this.#options.photoPlaceholder ?? (this.#options.editing && !this.#options.thumbnail));
  }

  // Ảnh luôn nằm gọn trong khung của mẫu (cắt theo khung, không tràn lên hoạ tiết xung quanh).
  #photo(model) {
    const props = model.props;
    const frame = html('div', `cs-photo cs-photo--${props.frame}`);
    frame.style.setProperty('--frame-color', props.frameColor ?? '#ffffff');
    if (props.frame === 'arch') frame.style.setProperty('--arch', `${model.width / 2}px`);
    if (props.frame === 'rect' && props.radius) frame.style.setProperty('--radius', `${props.radius}px`);
    const window = html('div', 'cs-photo__window');
    if (props.assetId || props.occasionPhoto) {
      const image = document.createElement('img');
      image.alt = props.caption || '';
      image.decoding = 'async';
      image.draggable = false;
      image.src = props.assetId ? this.#options.assetUrl(props.assetId) : occasionPhotoUrl(props.occasionPhoto);
      image.style.objectPosition = `${(props.focusX ?? .5) * 100}% ${(props.focusY ?? .5) * 100}%`;
      if ((props.zoom ?? 1) !== 1) image.style.transform = `scale(${props.zoom})`;
      window.append(image);
    } else {
      // Chưa có ảnh: giữ nguyên khung (không bỏ vật phẩm), nền giấy nhạt. Trong Studio hiện cảnh trời mây
      // giống ô chờ của khung ảnh sticker để người dùng biết chỗ đặt ảnh.
      window.classList.add('is-empty');
      if (this.#photoPlaceholder()) {
        const box = { x: 0, y: 0, width: model.width, height: model.height };
        const { gradient, scene } = framePlaceholder(box);
        window.dataset.photoPlaceholder = '';
        window.append(svg('svg', { class: 'cs-photo__placeholder', viewBox: `0 0 ${model.width} ${model.height}`,
          preserveAspectRatio: 'xMidYMid slice', 'aria-hidden': 'true', focusable: 'false' }, svg('defs', {}, gradient), scene));
      }
    }
    frame.append(window);
    if (props.frame === 'polaroid') frame.append(html('span', 'cs-photo__caption', props.caption || ''));
    return frame;
  }
}

/** Co giãn thiệp logic vào khung hiển thị (giữ tỉ lệ), trả về hệ số. */
export function fitCard(cardElement, box, padding = 0) {
  const scale = Math.max(.05, Math.min((box.width - padding * 2) / CARD_SIZE.width, (box.height - padding * 2) / CARD_SIZE.height));
  cardElement.style.transform = `scale(${scale})`;
  cardElement.style.transformOrigin = '0 0';
  return scale;
}

