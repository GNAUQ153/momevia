import { letteringFonts } from '../../../shared/card-studio/media/fonts.js';
import { detailPalettes } from '../../../shared/card-studio/details/detail-style.js';
import { detailPaper } from './paper/detail-paper.js';
import { meanderFrame } from '../../../shared/card-studio/render/meander-border.js';
import { occasionPhotoUrl, occasionPhotoVariant } from '../../../shared/card-studio/media/occasion-photos.js';
import { containUtility } from '../../../shared/card-studio/layout/utility-layout.js';
import { CARD_SIZE, cardTextLink } from '../../../shared/card-studio/index.js';
import { ANIMAL_SKINS, DEFAULT_SKIN_OPACITY, MEANDER_BORDERS, PRINTED_BORDERS } from '../../../shared/card-studio/media/paper-prints.js';
import { html, mix, paperLayers, patternPaint, svg, textureOverlay, uid } from './paint.js';
import { renderUtility } from './paper/utilities.js';
import { framePlaceholder, renderSticker } from './sticker.js';
import { renderRandomGift } from './paper/random-gift.js';
import { inkLayer, inkPath } from './paper/ink.js';
import { curvedText } from './paper/curved-text.js';
import { fitPaperContent, paperGeometry } from './paper/paper-shape.js';
import { textRoom } from './paper/card-layout.js';
import { isFreeText } from '../card-text.js';
import { t } from '../../../core/i18n.js';

export function cardPhotoUrl(props, assetUrl) {
  return props.assetId ? assetUrl(props.assetId) : occasionPhotoUrl(props.occasionPhoto);
}

function coversPhoto(model, variant, scale, dpr) {
  const pan = 1 + .16 * Math.abs((model.props.focusX ?? .5) - .5);
  const cover = Math.max(model.width, model.height * variant.ratio) * (model.props.zoom ?? 1);
  const pixels = Math.max(model.width * pan, cover) * scale * dpr;
  return pixels <= variant.width && pixels / variant.ratio <= variant.height;
}

export function recipientCardPhoto(model, document) {
  if (model.props.assetId) return null;
  const variant = occasionPhotoVariant(model.props.occasionPhoto);
  const viewport = document.defaultView;
  if (!variant || !viewport) return null;
  // Before layout, bound the scale by the viewport and the viewer's 16px bleed.
  const scale = (viewport.innerWidth + 16) / CARD_SIZE.width;
  return coversPhoto(model, variant, scale, viewport.devicePixelRatio) ? variant : null;
}

function cardLink(href) {
  const link = html('a', 'cs-el__link');
  link.href = href;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.draggable = false;
  return link;
}

function visibleUrl(token) {
  let url = token.replace(/[.,!?;:…]+$/u, '');
  for (const [open, close] of [['(', ')'], ['[', ']'], ['{', '}']]) {
    while (url.endsWith(close) && url.split(close).length > url.split(open).length) url = url.slice(0, -1);
  }
  return url;
}

function linkifyCardText(value, emphasis, original) {
  const visibleLength = original === value ? value.length : value.length - 1;
  const matches = Array.from(original.matchAll(/\bhttps?:\/\/[^\s<>"'“”‘’]+/giu), match => {
    const label = visibleUrl(match[0]);
    return { start: match.index, end: match.index + label.length, href: cardTextLink(label) };
  }).filter(match => match.href && match.end <= visibleLength);
  if (!matches.length) return null;

  const line = html('span', '');
  const marked = emphasis ? value.indexOf(emphasis) : -1;
  const append = (host, start, end) => {
    const from = Math.max(start, marked);
    const to = Math.min(end, marked + (emphasis?.length ?? 0));
    if (marked < 0 || to <= from) host.append(value.slice(start, end));
    else host.append(value.slice(start, from), html('em', '', value.slice(from, to)), value.slice(to, end));
  };
  let offset = 0;
  for (const { start, end, href } of matches) {
    append(line, offset, start);
    const link = cardLink(href);
    append(link, start, end);
    line.append(link);
    offset = end;
  }
  append(line, offset, value.length);
  return line;
}

export function readingMessages(card, text) {
  const messages = new Map();
  for (const element of card.elements) {
    if (element.hidden || element.type !== 'text' || element.props.binding !== 'message') continue;
    const value = text(element);
    if (!value) continue;
    const previous = messages.get(value);
    if (!previous || element.width * element.height > previous.width * previous.height) messages.set(value, element);
  }
  return new Set([...messages.values()].map(element => element.id));
}

const families = Object.fromEntries(letteringFonts.map(([id, name, fallback]) => [
  id, { family: '"' + name + '", ' + fallback, style: 'normal' },
]));
// Older documents can select Fraunces by a style preset.
export const CARD_FONTS = Object.freeze({
  ...families,
  serif: families.display,
  italic: { ...families.display, style: 'italic' },
});

const partSelectors = {
  calendar: { month: '.cs-utility__month-name', weekdays: '.cs-utility__weekday', days: '.cs-utility__calendar > :not(.cs-utility__weekday)', note: '.cs-utility__text' },
  countdown: { title: 'strong', numbers: '.cs-utility__count', units: '.cs-utility__cell small' },
  dateTime: { weekday: '.cs-utility__weekday-name', time: '.cs-utility__clock', date: 'time', note: '.cs-utility__text' },
  schedule: { time: 'li strong', activity: 'li span' },
  album: { title: 'strong', note: '.cs-utility__text' },
  map: { address: '.cs-utility__address, .cs-utility__text', button: '.cs-utility__action' },
  randomGift: { title: '.cs-prize-heading', prizes: '.cs-prize-stage, .cs-prize-result', button: '.cs-prize-spin' },
};

function widgetFonts(root, props, kind) {
  const put = (node, value) => {
    const font = CARD_FONTS[value];
    if (font) Object.assign(node.style, { fontFamily: font.family, fontStyle: font.style });
  };
  if (props.font || kind === 'calendar') put(root, props.font ?? 'sans');
  if (root.shadowRoot) {
    if (props.font) for (const node of root.shadowRoot.querySelectorAll('input, button, [role="status"]')) put(node, props.font);
    for (const node of root.shadowRoot.querySelectorAll('[data-copy]')) put(node, props.partFonts?.['line' + node.dataset.copy] ?? props.font);
  }
  for (const [part, selector] of Object.entries(partSelectors[kind] ?? {})) {
    const value = props.partFonts?.[part] ?? props.font;
    if (value) for (const node of root.querySelectorAll(selector)) put(node, value);
  }
  return root;
}

const freeTextFrames = new WeakMap();

// Measure in the unscaled card, so text wraps identically in the editor,
// the envelope thumbnail and the opened card. Keep the authored size intact.
export function fitText(box) {
  const line = box.firstElementChild;
  if (!line || line.classList.contains('cs-el__edit') || !box.isConnected || !box.clientWidth || !box.clientHeight) return;
  const max = parseFloat(box.style.fontSize);
  const apply = size => {
    line.style.fontSize = size + 'px';
    line.style.letterSpacing = (parseFloat(box.style.letterSpacing) * size / max) + 'px';
  };
  line.style.lineHeight = '';
  box.removeAttribute('data-fitted');
  box.removeAttribute('data-extended');
  apply(max);
  let height = box.clientHeight;
  const fits = () => line.offsetHeight <= height && line.scrollWidth <= box.clientWidth;
  if (fits()) return;
  const frame = freeTextFrames.get(box);
  if (frame && box.clientWidth === Math.round(frame.model.width) && height === Math.round(frame.model.height)) {
    height = Math.max(height, textRoom(frame.card, frame.model));
    if (height > box.clientHeight) {
      box.dataset.extended = '';
      if (fits()) return;
    }
  }
  // Leave room for Vietnamese accents when a large display face wraps to multiple lines.
  line.style.lineHeight = String(Math.max(1.12, parseFloat(box.style.lineHeight)));
  let low = 1, high = Math.ceil(max);
  while (high - low > 1) {
    const mid = Math.floor((low + high) / 2);
    apply(mid);
    if (fits()) low = mid;
    else high = mid;
  }
  apply(low);
  if (box.hasAttribute('data-extended') && !fits()) box.removeAttribute('data-extended');
  box.dataset.fitted = String(low);
}

let textObserver;
function watchText(box, track) {
  if (!globalThis.ResizeObserver) return;
  const line = html('span', '', ...box.childNodes);
  line.style.flex = 'none';
  box.append(line);
  if (track) {
    track(box);
    return;
  }
  // Only observe the fixed box. A change to its child must not trigger a resize loop.
  textObserver ??= new ResizeObserver(entries => {
    for (const { target } of entries) {
      fitText(target);
      if (document.fonts?.status === 'loading') document.fonts.ready.then(() => fitText(target));
    }
  });
  textObserver.observe(box);
}

// Keep the sender's ink when readable. Adjust only its lightness on a conflicting surface.
function brightness(color) {
  return [1, 3, 5].reduce((sum, index, i) => {
    const v = parseInt(color.slice(index, index + 2), 16) / 255;
    return sum + [.2126, .7152, .0722][i] * (v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
  }, .05);
}

export function readableInk(ink, paper) {
  const bg = brightness(paper);
  const target = bg > Math.sqrt(.05 * 1.05) ? '#000000' : '#ffffff';
  const ratio = light => Math.max(light, bg) / Math.min(light, bg);
  if (ratio(brightness(ink)) >= 4.5) return ink;
  for (let step = 1; step < 20; step++) {
    const color = mix(ink, target, step / 20);
    if (ratio(brightness(color)) >= 7) return color;
  }
  return target;
}

// Chữ tiêu đề (lớn nhất) và chữ nội dung của thiệp chính: thiệp phản hồi mượn màu và font từ hai đoạn này.
function responseSources(card) {
  const text = card.elements.filter(element => element.type === 'text' && !element.hidden);
  const heading = text.reduce((largest, element) => !largest || element.props.size > largest.props.size ? element : largest, null)?.props;
  const body = text.find(element => element.props.binding === 'message')?.props ??
    text.find(element => element.props !== heading && !CARD_FONTS[element.props.font]?.family.endsWith('cursive'))?.props;
  return { heading, body };
}

// Màu giấy, chữ, nhấn mà thiệp phản hồi đang dùng (màu tự chọn hoặc lấy theo thiệp chính); Studio dùng để hiện ô màu.
export function cardResponseColors(card, config) {
  const { heading, body } = responseSources(card);
  const paper = config?.paper ?? card.paper;
  const accent = readableInk(config?.accent ?? heading?.color ?? card.borderColor, paper);
  const ink = readableInk(config?.ink ?? body?.color ?? heading?.color ?? accent, paper);
  return { paper, ink, accent };
}

export function applyCardResponseTheme(node, card, config, signal) {
  const { heading, body } = responseSources(card);
  const { paper: base, accent, ink } = cardResponseColors(card, config);
  const input = mix(base, brightness(base) < .23 ? '#000000' : '#ffffff', .34);
  const parts = config?.partFonts ?? {};
  const headingFont = CARD_FONTS[parts.title ?? config?.font ?? heading?.font] ?? CARD_FONTS.display;
  const bodyFont = CARD_FONTS[config?.font ?? body?.font] ?? CARD_FONTS.sans;
  const surface = {
    ...card,
    paper: config?.paper ?? card.paper,
    gradient: config?.paper ? null : card.gradient,
    border: config?.border === 'single' ? 'fine' : config?.border ?? card.border,
    borderColor: config?.accent ?? card.borderColor,
    pattern: config?.pattern === 'lined' ? 'ruled-paper' : config?.pattern ?? card.pattern,
  };
  node.classList.add('cs-response-theme');
  // Thiệp có hình (tim, tròn, sao...): form nằm trong vùng an toàn của hình, thu nhỏ cho vừa, thừa nữa thì cuộn bên trong.
  const safe = paperGeometry(surface).safe;
  if (safe) node.dataset.responseShape = surface.paperShape;
  else delete node.dataset.responseShape;
  node.toggleAttribute('data-response-button-zone', Boolean(safe?.[3]));
  for (const [index, side] of ['top', 'side', 'bottom', 'end'].entries()) {
    if (safe) node.style.setProperty(`--cs-response-safe-${side}`, (safe[index] ?? safe[2]) + '%');
    else node.style.removeProperty(`--cs-response-safe-${side}`);
  }
  // Phần khung các ô nhập được dùng khi nút Gửi nằm riêng ở khoảng hẹp phía dưới.
  const wideShare = safe ? (100 - safe[0] - safe[2]) / (100 - safe[0] - (safe[3] ?? safe[2])) : 1;
  const shade = Boolean(surface.gradient || surface.pattern !== 'none' || surface.material === 'pearl');
  node.toggleAttribute('data-response-shade', shade && !safe);
  for (const [name, value] of Object.entries({
    paper: config?.paper ?? card.paper,
    accent,
    ink,
    'input-paper': input,
    'input-ink': readableInk(ink, input),
    'button-ink': readableInk(base, accent),
    'heading-font': headingFont.family,
    'heading-style': heading?.italic && !config?.font && !parts.title ? 'italic' : headingFont.style,
    'body-font': bodyFont.family,
    'label-font': (CARD_FONTS[parts.labels] ?? bodyFont).family,
    'input-font': (CARD_FONTS[parts.inputs] ?? bodyFont).family,
    'choice-font': (CARD_FONTS[parts.choices] ?? bodyFont).family,
    'button-font': (CARD_FONTS[parts.button] ?? bodyFont).family,
    'rule-color': surface.borderColor,
    'control-ink': readableInk(brightness(base) < .23 ? '#fff7ee' : '#392c35', base),
    'frame-inset': ((Object.hasOwn(PRINTED_BORDERS, surface.border) || Object.hasOwn(MEANDER_BORDERS, surface.border)) ? surface.borderThickness ?? 4 : 4.5) + '%',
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
      const art = paper(surface, height, undefined, shade);
      art.classList.replace('cs-card__paper', 'reply-card__paper');
      paperHost.querySelector(':scope > .reply-card__paper')?.remove();
      paperHost.prepend(art);
    };
    const heightAt = (width, height) => Math.max(160, Math.round(CARD_SIZE.width * height / width));
    let height = paperHost.offsetWidth ? heightAt(paperHost.offsetWidth, paperHost.offsetHeight) : CARD_SIZE.height;
    renderPaper(height);
    const fit = () => safe && fitShapedResponse(panel, wideShare);
    fit();
    if (safe) document.fonts?.ready.then(fit);
    if (signal && globalThis.ResizeObserver) {
      const observer = new ResizeObserver(() => {
        if (!paperHost.offsetWidth) return;
        fit();
        const next = heightAt(paperHost.offsetWidth, paperHost.offsetHeight);
        if (height === next) return;
        height = next;
        renderPaper(height);
      });
      observer.observe(paperHost);
      // Lời nhắn trạng thái (đã gửi, chọn tham dự) làm form cao lên: đo lại. Không theo dõi thuộc tính để khỏi lặp.
      const content = safe && globalThis.MutationObserver ? new MutationObserver(fit) : null;
      content?.observe(panel, { childList: true, characterData: true, subtree: true });
      signal.addEventListener('abort', () => { observer.disconnect(); content?.disconnect(); }, { once: true });
    }
  }
}

// Form trong thiệp có hình: thu nhỏ đều (tối thiểu 75%) để vừa vùng an toàn; vẫn dài hơn thì cuộn bên trong.
// Dùng transform nên cỡ chữ ô nhập vẫn là 16px, iPhone không tự phóng to khi bấm vào ô.
const MIN_RESPONSE_FIT = .75;
// Nút Gửi là con trực tiếp (form lời đáp) thì nằm ở đáy khoảng hẹp; các phần còn lại phải nằm trong phần khung rộng.
function fitShapedResponse(panel, wideShare) {
  let scale = 1;
  panel.style.setProperty('--cs-response-fit', '1');
  const submit = panel.querySelector(':scope > .reply-card__submit');
  const wideBottom = () => Math.max(0, ...[...panel.children].filter(child => child !== submit && child.offsetHeight)
    .map(child => child.offsetTop + child.offsetHeight));
  for (let pass = 0; pass < 3 && panel.clientHeight; pass++) {
    const ratio = Math.min(panel.clientHeight / panel.scrollHeight,
      submit ? panel.clientHeight * wideShare / Math.max(1, wideBottom()) : 1);
    if (ratio >= 1) break;
    scale = Math.max(MIN_RESPONSE_FIT, Math.floor(scale * ratio * 100) / 100);
    panel.style.setProperty('--cs-response-fit', String(scale));
    if (scale === MIN_RESPONSE_FIT) break;
  }
  panel.toggleAttribute('data-scrolls', panel.scrollHeight > panel.clientHeight + 1);
}

// Mép giấy xé tay (deckle) và viền vỏ sò: sinh tất định từ kích thước, không ngẫu nhiên giữa các lần vẽ.
function deckle({ width, height }) {
  const jag = (index, amplitude) => Math.sin(index * 12.9898) * 43758.5453 % 1 * amplitude;
  const points = [];
  points.push([5, 5]);
  for (let x = 8; x < width - 8; x += 8) points.push([x, 2 + Math.abs(jag(x, 9))]);
  points.push([width - 5, 5]);
  for (let y = 8; y < height - 8; y += 8) points.push([width - 2 - Math.abs(jag(y + 7, 9)), y]);
  points.push([width - 5, height - 5]);
  for (let x = width - 8; x > 8; x -= 8) points.push([x, height - 2 - Math.abs(jag(x + 3, 9))]);
  points.push([5, height - 5]);
  for (let y = height - 8; y > 8; y -= 8) points.push([2 + Math.abs(jag(y + 11, 9)), y]);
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

function paper(card, height = CARD_SIZE.height, assetUrl, shadeResponse = false) {
  const { width } = CARD_SIZE;
  const size = { width, height };
  const root = svg('svg', { class: 'cs-card__paper', viewBox: ['0', '0', width, height].join(' '), 'aria-hidden': 'true' });
  const defs = svg('defs');
  const path = paperGeometry(card).path;
  const torn = card.border === 'deckle';
  const outer = path ? svg('path', { d: path }) : svg('rect', { width, height, rx: 6 });
  let shape = outer;
  root.append(defs);
  const surface = torn ? svg('g') : root;
  if (torn && path) {
    const id = uid('deckle');
    defs.append(svg('filter', { id, x: '-4%', y: '-4%', width: '108%', height: '108%' },
      svg('feTurbulence', { type: 'fractalNoise', baseFrequency: '.045', numOctaves: 2, seed: 7, result: 'fibers' }),
      svg('feDisplacementMap', { in: 'SourceGraphic', in2: 'fibers', scale: 18, xChannelSelector: 'R', yChannelSelector: 'G' })));
    surface.setAttribute('filter', `url(#${id})`);
    surface.classList.add('cs-paper__deckle');
  }
  const borderOpacity = (card.borderOpacity ?? 100) / 100;
  if (Object.hasOwn(PRINTED_BORDERS, card.border)) {
    // Lớp giấy bo tròn phủ lên vải, chừa viền đều theo chiều rộng thiệp.
    const inset = width * (card.borderThickness ?? 4) / 100;
    const christmas = card.border === 'christmas-plaid';
    const kind = PRINTED_BORDERS[card.border];
    const print = patternPaint(defs, kind, card.borderColor, christmas
      ? { size: 104, rotate: 45 } : { size: Object.hasOwn(ANIMAL_SKINS, kind) ? 22 : 43, bounds: size });
    const cloth = outer.cloneNode();
    cloth.setAttribute('fill', print);
    const backing = outer.cloneNode();
    backing.setAttribute('fill', christmas ? '#ddd2b3' : card.paper);
    const paperBacking = outer.cloneNode();
    paperBacking.setAttribute('fill', card.paper);
    root.append(paperBacking, svg('g', { opacity: borderOpacity }, backing, cloth,
      textureOverlay(defs, 'linen', outer), textureOverlay(defs, 'grain', outer)));
    shape = path ? svg('path', { d: path, transform: `translate(300 420) scale(${1 - inset / 300}) translate(-300 -420)` })
      : svg('rect', { x: inset, y: inset, width: width - inset * 2, height: height - inset * 2, rx: 20 });
  }
  if (!path && card.border === 'deckle') shape = svg('path', { d: deckle(size) });
  surface.append(...paperLayers(defs, shape, { color: card.paper, gradient: card.gradient, bounds: size, pattern: card.pattern, patternColor: card.patternColor,
    material: card.material, texture: card.texture, patternSize: 34, paper: card, assetUrl,
    patternOpacity: (card.patternOpacity ?? (Object.hasOwn(ANIMAL_SKINS, card.pattern) ? card.skinOpacity ?? DEFAULT_SKIN_OPACITY : 100)) / 100 }));
  // Làm dịu họa tiết theo đúng lòng giấy hồi âm, chừa nguyên đường viền và mép xé.
  if (shadeResponse && path) {
    const tint = shape.cloneNode();
    tint.setAttribute('fill', card.paper);
    tint.setAttribute('opacity', '.9');
    surface.append(tint);
  }
  if (torn) {
    const edge = shape.cloneNode();
    edge.setAttribute('fill', 'none');
    edge.setAttribute('stroke', card.borderColor);
    edge.setAttribute('stroke-opacity', String(.35 * borderOpacity));
    edge.setAttribute('stroke-width', '1.5');
    surface.append(edge);
    root.append(surface);
  }
  const meander = Object.hasOwn(MEANDER_BORDERS, card.border);
  if (meander) root.append(meanderFrame(card, size, path));
  if (path) {
    if (!meander && !torn && card.border !== 'none' && !Object.hasOwn(PRINTED_BORDERS, card.border)) {
      for (const scale of card.border === 'double' ? [.94, .91] : [.94]) {
        root.append(svg('path', { d: path, fill: 'none', stroke: card.borderColor, 'stroke-opacity': borderOpacity, 'stroke-width': 2,
          transform: `translate(300 420) scale(${scale}) translate(-300 -420)` }));
      }
    }
    return root;
  }
  const line = attrs => svg('rect', { fill: 'none', stroke: card.borderColor, 'stroke-opacity': borderOpacity, ...attrs });
  if (card.border === 'ticket-corners') root.append(svg('svg', { x: 20, y: 22, width: 560, height: height - 44, viewBox: '0 0 300 425', preserveAspectRatio: 'none' },
    svg('path', { d: 'M17 2H283Q283 17 298 17V408Q283 408 283 423H17Q17 408 2 408V17Q17 17 17 2Z', fill: 'none', stroke: card.borderColor, 'stroke-opacity': borderOpacity, 'stroke-width': .85 })));
  if (card.border === 'fine') root.append(line({ x: 22, y: 22, width: 556, height: height - 44, rx: 2, 'stroke-width': 1.4 }));
  if (card.border === 'double') root.append(line({ x: 18, y: 18, width: 564, height: height - 36, 'stroke-width': 2.6 }), line({ x: 27, y: 27, width: 546, height: height - 54, 'stroke-width': 1 }));
  if (card.border === 'scallop') root.append(svg('path', { d: scallop(size, 22, 11), fill: 'none', stroke: card.borderColor, 'stroke-opacity': borderOpacity, 'stroke-width': 2 }));
  if (detailPalettes[card.detailTheme]) detailPaper(root, defs, detailPalettes[card.detailTheme]);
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

function detailColors(card) {
  if (!card.mainStyle) return detailPalettes[card.detailTheme];
  const { title, body, accent } = card.mainStyle;
  const paper = card.paper;
  const edge = mix(accent.color, '#ffffff', .55);
  return {
    paper, edge, ink: readableInk(body.color, '#fffefa'), accent: readableInk(title.color, '#ffffff'),
    leaf: readableInk(accent.color, '#ffffff'), soft: mix(accent.color, '#ffffff', .85),
  };
}

/** Reflow the sender's sheet in the reader. The stored card keeps its original geometry. */
export function mountReadingCard(host, design, { assetUrl, text, messages, publicView }) {
  const original = design.card;
  const shaped = Boolean(paperGeometry(original).path);
  let coverView;
  if (shaped) {
    coverView = new CardView({ assetUrl, text, thumbnail: true, textLinks: true, publicView, lazyPhotos: publicView });
    const cover = coverView.render(design);
    host.append(html('div', 'cs-message-reader__sheet cs-message-reader__cover', cover));
  }
  const elements = shaped ? original.elements.filter(element => messages.has(element.id)) : original.elements;
  const card = shaped ? { ...original, paperShape: undefined, ink: [], elements } : original;
  const view = new CardView({ assetUrl, text, thumbnail: true, textLinks: true, readingMessages: messages, publicView, lazyPhotos: publicView });
  const sheet = html('div', 'cs-message-reader__sheet', view.render({ ...design, card }));
  host.append(sheet);
  view.element.querySelector('.cs-card__ink')?.style.setProperty('height', `${CARD_SIZE.height}px`);
  const ordered = elements.filter(element => !element.hidden).slice().sort((a, b) => a.y - b.y);
  const layers = ordered.map(element => ({ element, node: view.node(element.id) }));
  let paperHeight = CARD_SIZE.height;
  const layout = () => {
    const scale = sheet.clientWidth / CARD_SIZE.width;
    if (!scale) return;
    host.style.setProperty('--reading-scale', String(scale));
    let extension = 0;
    let readingEnd = 0;
    for (const { element, node } of layers) {
      const y = element.y + extension;
      if (!messages.has(element.id)) {
        node.style.top = `${y}px`;
        continue;
      }
      const content = node.firstElementChild;
      const width = Math.min(520, Math.max(440, element.width));
      const x = shaped || width !== element.width ? (CARD_SIZE.width - width) / 2 : Math.max(36, Math.min(element.x, 564 - width));
      const top = Math.max(shaped ? 64 + extension : y, readingEnd, 36);
      content.style.fontSize = `${Math.max(17 / scale, Math.min(element.props.size, 26 / scale))}px`;
      content.style.lineHeight = String(Math.max(1.5, element.props.lineHeight ?? 1.5));
      view.place(node, { x, y: top, width, height: element.height, rotation: 0 });
      // Use the full natural text height; following artwork and the signature move with it.
      const height = Math.max(element.height, content.offsetHeight);
      node.style.height = `${height}px`;
      readingEnd = top + height + 24;
      extension += top - y + height - element.height;
    }
    const height = Math.max(CARD_SIZE.height + extension, readingEnd + 40);
    if (height !== paperHeight) {
      view.element.firstElementChild.replaceWith(paper(card, height, assetUrl));
      view.element.style.height = `${height}px`;
      paperHeight = height;
    }
    sheet.style.height = `${height * scale}px`;
  };
  layout();
  const observer = new ResizeObserver(() => {
    if (host.isConnected) layout();
    else observer.disconnect();
  });
  observer.observe(host);
  for (const { element, node } of layers) {
    if (messages.has(element.id)) observer.observe(node.firstElementChild);
  }
  return () => {
    observer.disconnect();
    coverView?.dispose();
    view.dispose();
  };
}

/**
 * Thiệp chính: giấy (SVG) + các element độc lập (chữ, ảnh, sticker, hình) theo toạ độ logic 600 × 840.
 * Dùng chung cho Studio (editable), Xem trước và trang người nhận.
 */
export class CardView {
  #fitObserver;
  #fitTargets = new Set();
  #publicPhotos;
  #fonts;
  #fitFonts = () => { for (const node of this.#fitTargets) fitText(node); };
  #trackText = box => {
    if (!this.#fitObserver) {
      this.#fitObserver = new ResizeObserver(entries => {
        for (const { target } of entries) fitText(target);
      });
      this.#fonts = box.ownerDocument.fonts;
      this.#fonts?.addEventListener('loadingdone', this.#fitFonts);
    }
    this.#fitTargets.add(box);
    this.#fitObserver.observe(box);
  };
  #options;
  #event;
  #tone;
  #mainStyle;
  // Gốc cố định để Studio gắn thiệp, thu phóng và theo dõi thao tác trên giấy.
  element;

  /**
   * @param {{ assetUrl: (id: string) => string, text: (element: object) => string,
   *   placeholder?: (element: object) => string, editing?: boolean, labels?: Record<string, string>,
   *   photoPlaceholder?: boolean, takePhoto?: (id: string, src: string) => HTMLImageElement | null,
   *   readingMessages?: Set<string>, interactive?: boolean, textLinks?: boolean,
   *   publicView?: boolean, lazyPhotos?: boolean, responsivePhotos?: boolean, recipientGift?: object }} options
   * `photoPlaceholder`: ô ảnh/khung ảnh trống hiện cảnh trời mây. Mặc định chỉ khi đang chỉnh trong Studio;
   * bản thiệp thu nhỏ trong cảnh phong thư của Studio bật riêng để khớp với khung thiết kế.
   */
  constructor(options) {
    this.#options = options;
    this.element = html('div', 'cs-card');
    this.element.style.width = `${CARD_SIZE.width}px`;
    this.element.style.height = `${CARD_SIZE.height}px`;
  }

  // Chỉ dựng chữ và hộp ảnh để đo bố cục, không tải tài nguyên, bản đồ hay hiệu ứng.
  static layoutProbe(card, text) {
    const view = new CardView({ text });
    const layer = html('div', 'cs-card__elements');
    for (const [index, model] of card.elements.entries()) {
      if (model.hidden) continue;
      if (model.type === 'image') {
        const box = html('div', 'cs-el cs-el--image');
        view.place(box, model);
        layer.append(box);
      } else if (model.type === 'text') {
        layer.append(view.renderElement(model, index, card));
      }
    }
    view.element.append(layer);
    return view.element;
  }

  render(design) {
    this.dispose();
    this.#event = design.event;
    const card = design.card;
    this.element.toggleAttribute('data-torn', card.border === 'deckle');
    fitPaperContent(this.element, card);
    this.#tone = detailColors(card);
    this.#mainStyle = card.mainStyle;
    if (this.element.dataset.detailTheme !== card.detailTheme) {
      for (const key of Object.keys(detailPalettes.bloom)) this.element.style.removeProperty('--page-' + key);
    }
    if (this.#tone) {
      this.element.dataset.detailTheme = card.detailTheme;
      for (const [key, color] of Object.entries(this.#tone)) this.element.style.setProperty('--page-' + key, color);
    } else {
      delete this.element.dataset.detailTheme;
    }
    const layer = html('div', 'cs-card__elements');
    if (card.border === 'deckle' && !paperGeometry(card).path) {
      layer.style.setProperty('--cs-sticker-clip', 'path("' + deckle(CARD_SIZE) + '")');
    }
    for (const [index, model] of card.elements.entries()) {
      if (model.hidden && !this.#options.editing) continue;
      const element = this.renderElement(model, index, card);
      if (model.type !== 'sticker') {
        layer.append(element);
        continue;
      }
      const clip = html('div', 'cs-card__sticker-clip', element);
      clip.style.zIndex = element.style.zIndex;
      layer.append(clip);
    }
    this.element.replaceChildren(paper(card, CARD_SIZE.height, this.#options.assetUrl), layer);
    if (card.ink?.length) {
      const ink = inkLayer('cs-card__ink');
      ink.append(...card.ink.map(inkPath));
      this.element.append(ink);
    }
    return this.element;
  }

  dispose() {
    this.#publicPhotos?.clear();
    this.#fitObserver?.disconnect();
    this.#fitObserver = undefined;
    this.#fitTargets.clear();
    this.#fonts?.removeEventListener('loadingdone', this.#fitFonts);
    this.#fonts = undefined;
  }

  node(id) {
    return this.element.querySelector(`[data-element-id="${CSS.escape(id)}"]`);
  }

  renderElement(model, index, card) {
    const node = html('div', `cs-el cs-el--${model.type}`);
    node.dataset.elementId = model.id;
    if (model.hidden) node.classList.add('is-hidden');
    node.style.zIndex = String(index + 1);
    this.place(node, containUtility(model));
    const content = this.#content(model);
    if (card && isFreeText(model)) freeTextFrames.set(content, { card, model });
    if (content) node.append(content);
    return node;
  }

  // Vị trí/kích thước/góc theo toạ độ logic; Studio gọi lại khi kéo để vẽ ngay không chờ lưu.
  place(node, { x, y, width, height, rotation }) {
    Object.assign(node.style, { left: `${x}px`, top: `${y}px`, width: `${width}px`, height: `${height}px`,
      transform: rotation ? `rotate(${rotation}deg)` : '' });
  }

  // Measure at the requested size without disturbing the caret or observing the probe.
  naturalTextHeight(model) {
    const box = this.#content(model, true);
    Object.assign(box.style, { position: 'absolute', visibility: 'hidden', width: model.width + 'px', height: 'auto' });
    box.inert = true;
    this.element.append(box);
    try { return box.offsetHeight; }
    finally { box.remove(); }
  }

  #content(model, measuring = false) {
    const props = model.props;
    if (model.type === 'text') {
      const font = CARD_FONTS[props.font] ?? CARD_FONTS.sans;
      const tone = this.#tone;
      const original = this.#options.text(model);
      const expanded = this.#options.readingMessages?.has(model.id);
      const excerpt = !expanded && props.binding === 'message' && original?.length > 1000;
      const value = excerpt ? Array.from(original).slice(0, 280).join('').trimEnd() + '…' : original;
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
        fontSize: `${props.size}px`, fontWeight: String(props.weight ?? 400),
        color: tone ? readableInk(props.color, tone.paper) : props.color, textAlign: props.align,
        letterSpacing: `${props.letterSpacing ?? 0}px`, lineHeight: String(props.lineHeight ?? 1.25),
        textTransform: props.uppercase ? 'uppercase' : 'none',
        textDecorationLine: [props.underline && 'underline', props.strike && 'line-through'].filter(Boolean).join(' ') || 'none',
      });
      if (value && props.binding === 'message') node.classList.add('cs-el__message');
      if (excerpt) node.dataset.excerpt = '';
      if (expanded) node.classList.add('cs-message-reader__text');
      else if (props.curve) node.replaceChildren(curvedText(model, node.textContent));

      if (value?.trim() && (this.#options.interactive || this.#options.textLinks)) {
        const href = cardTextLink(props.link) ?? (props.curve && !expanded ? cardTextLink(value.trim()) : null);
        if (href) {
          const link = cardLink(href);
          link.append(...node.childNodes);
          node.append(link);
        } else if (expanded || !props.curve) {
          // An excerpt can cut through a URL. Keep only complete links in the excerpt.
          const linked = linkifyCardText(value, emphasis, excerpt ? original : value);
          if (linked) node.replaceChildren(linked);
        }
      }
      if (!measuring && !expanded && !props.curve && value) {
        watchText(node, this.#options.publicView || this.#options.editing ? this.#trackText : undefined);
      }
      return node;
    }
    if (model.type === 'image') return this.#photo(model);
    // Người nhận trúng quà trên thiệp: pháo giấy bung trong khung Random Gift.
    if (model.type === 'randomGift') {
      const gift = renderRandomGift(props, { ...this.#options, celebrate: Boolean(this.#options.interactive) });
      return widgetFonts(gift, this.#widgetStyle(props), 'randomGift');
    }
    if (model.type === 'sticker') {
      const art = renderSticker(props.sticker, { ...props, videoControls: !this.#options.editing && !this.#options.thumbnail,
        deferMedia: this.#options.publicView && this.#options.thumbnail,
        framePlaceholder: this.#photoPlaceholder() }, this.#options.assetUrl);
      if (props.animate && !art?.dataset.motion) art?.classList.add('is-animated');
      if (this.#options.publicView && this.#options.interactive && props.photoAssetIds?.length > 1) {
        const frames = [...(art?.querySelectorAll('.cs-print-frame') ?? [])];
        if (frames.length > 1) {
          let index = 0;
          const next = html('button', 'cs-recipient-print__next', '1 / ' + frames.length);
          next.type = 'button';
          next.setAttribute('aria-label', t('cardStudio.print.number', { number: 2 }));
          next.title = t('cardStudio.tf.nextPage');
          next.onclick = () => {
            index = (index + 1) % frames.length;
            art.setAttribute('data-recipient-print', '');
            frames.forEach((frame, i) => frame.toggleAttribute('data-current-print', i === index));
            next.textContent = `${index + 1} / ${frames.length}`;
            next.setAttribute('aria-label', t('cardStudio.print.number', { number: (index + 1) % frames.length + 1 }));
          };
          return html('div', 'cs-recipient-print', art, next);
        }
      }
      return art;
    }
    if (model.type === 'utility') {
      const utility = renderUtility(props, { ...this.#options, event: this.#event, detailTheme: this.element.dataset.detailTheme });
      if (this.#tone && props.style === 'minimal') utility.style.color = readableInk(props.color ?? this.#tone.ink, this.#tone.paper);
      else if (props.color) utility.style.color = this.#tone ? readableInk(props.color, '#fffefa') : props.color;
      if (this.#tone && props.color) utility.style.setProperty('--page-ink', readableInk(props.color, this.#tone.soft));
      return widgetFonts(utility, this.#widgetStyle(props), props.kind);
    }
    return shapeArt(props, model.width, model.height);
  }

  #widgetStyle(props) {
    if (!this.#mainStyle || props.font) return props;
    const { title, body } = this.#mainStyle;
    return { ...props, font: body.font, partFonts: { title: title.font, month: title.font, ...props.partFonts } };
  }

  #photoPlaceholder() {
    return Boolean(this.#options.photoPlaceholder ?? (this.#options.editing && !this.#options.thumbnail));
  }

  updatePhotoScale(scale, zoomed) {
    if (!this.#publicPhotos?.size) return;
    const dpr = this.element.ownerDocument.defaultView.devicePixelRatio;
    for (const [image, { model, variant, original }] of this.#publicPhotos) {
      if (!zoomed && coversPhoto(model, variant, scale, dpr)) continue;
      this.#publicPhotos.delete(image);
      image.src = original;
    }
  }

  // Ảnh luôn nằm gọn trong khung của mẫu (cắt theo khung, không tràn lên hoạ tiết xung quanh).
  #photo(model) {
    const props = model.props;
    const frame = html('div', `cs-photo cs-photo--${props.frame}`);
    frame.style.setProperty('--frame-color', props.frameColor ?? '#ffffff');
    if (props.frame === 'arch') frame.style.setProperty('--arch', `${model.width / 2}px`);
    if (props.frame === 'rect' && props.radius) frame.style.setProperty('--radius', `${props.radius}px`);
    if (props.opacity != null && props.opacity < 100) frame.style.opacity = String(props.opacity / 100);
    const window = html('div', 'cs-photo__window');
    if (props.assetId || props.occasionPhoto) {
      const src = cardPhotoUrl(props, this.#options.assetUrl);
      const variant = this.#options.responsivePhotos ? recipientCardPhoto(model, this.element.ownerDocument) : null;
      const requested = variant?.src ?? src;
      const image = this.#options.takePhoto?.(model.id, requested) ?? document.createElement('img');
      if (variant) {
        this.#publicPhotos ??= new Map();
        this.#publicPhotos.set(image, { model, variant, original: src });
      }
      if (props.opacity < 100) window.classList.add('is-translucent');
      image.fetchPriority = 'auto';
      if (this.#options.lazyPhotos) image.loading = 'lazy';
      image.alt = props.caption || '';
      image.decoding = 'async';
      image.draggable = false;
      const focusX = props.focusX ?? .5;
      const focusY = props.focusY ?? .5;
      image.style.setProperty('--photo-focus-x', (focusX * 100) + '%');
      image.style.setProperty('--photo-focus-y', (focusY * 100) + '%');
      image.style.setProperty('--photo-zoom', String(props.zoom ?? 1));
      // Tạo nhẹ phần dư để dịch ngang cả với ảnh có cùng tỉ lệ khung.
      image.style.setProperty('--photo-pan-width', (100 + 16 * Math.abs(focusX - .5)) + 'cqw');
      const setAspect = () => {
        if (image.naturalHeight) image.style.setProperty('--photo-ratio', String(image.naturalWidth / image.naturalHeight));
      };
      if (variant) {
        image.style.setProperty('--photo-ratio', String(variant.ratio));
        image.style.aspectRatio = String(variant.ratio);
      }
      else {
        if (image.complete) setAspect();
        if (!image.naturalWidth) image.onload = setAspect;
      }
      const tryOriginal = () => {
        if (!variant || image.getAttribute('src') === src || !this.#publicPhotos?.delete(image)) return false;
        image.src = src;
        return true;
      };
      window.append(image);
      if (this.#options.publicView && this.#options.interactive) {
        const retry = html('button', 'cs-photo__retry', t('common.actions.retry'));
        retry.type = 'button';
        retry.hidden = true;
        retry.setAttribute('aria-label', t('cardStudio.packet.imageError'));
        const failed = () => {
          if (tryOriginal()) return;
          retry.hidden = false;
          image.hidden = true;
        };
        image.addEventListener('error', failed);
        image.addEventListener('load', () => { retry.hidden = true; image.hidden = false; });
        retry.addEventListener('click', () => {
          image.hidden = false;
          image.removeAttribute('src');
          image.src = src;
        });
        if (image.complete && image.hasAttribute('src') && !image.naturalWidth) failed();
        window.append(retry);
      } else if (variant) image.addEventListener('error', tryOriginal);
      if (requested && image.getAttribute('src') !== requested) image.src = requested;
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

