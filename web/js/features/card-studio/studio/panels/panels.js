import { surfaceControl } from './surface-control.js';
import { t } from '../../../../core/i18n.js';
import { keepsakeBlocks } from '../../../../shared/card-studio/details/keepsake-blocks.js';
import { AMBIENT_EFFECTS, OPENING_EFFECTS, cardBackgroundEffect, cardOpeningEffects, cardPages, CARD_CHOICES, CARD_PICKS, CARD_SIZE, ENVELOPE_SIZE, cardTemplate, elementId, itemRotation, pageViewCard, stickerById } from '../../../../shared/card-studio/index.js';
import { effectThumbnail } from '../../render/ambience.js';
import { html } from '../../render/paint.js';
import { ControlSet, choiceMenu, choices, section, slider, swatches, textInput, toggle } from '../controls.js';
import { createButton } from '../../../../ui/controls.js';
import { coverPanel, detailsPanel } from './details-panel.js';
import { itemSections } from './section-picker.js';
import { palette, shapeArt, gradientControls, patternArt, paperMenus, panelGroups, option, planNote, markPlanChoices } from './panel-controls.js';
import { cardPanel, shapesPanel, cardUtilitiesPanel, layersPanel, customPagePanel, cardPaperPanel, cardItemPanel, replyPanel } from './page-panel.js';
import { itemsPanel, giftPanel, countdownPanel, loosePaperPanel } from './enclosure-panel.js';
import { decorPanel, stickerLibrary, stickersPanel } from './sticker-panel.js';
import { videoPanel, musicPanel, soundPanel, photoPanel } from './media-panel.js';

function envelopePanel(api, set) {
  const label = t('cardStudio.history.envelope');
  const write = key => value => api.update(design => { design.envelope[key] = value; }, label, { merge: `envelope.${key}` });
  const template = cardTemplate(api.design().templateId);
  const patternColor = swatches({ label: t('cardStudio.envelope.patternColor'), colors: palette(template?.envelope.patternColor), custom: t('cardStudio.color.custom'),
    read: design => design.envelope.patternColor, write: write('patternColor') });
  // Bốn nhóm nhỏ thay cho một cột dài: Giấy, Chất liệu, Họa tiết, Lớp lót.
  return [panelGroups('envelope', [
    { id: 'paper', label: 'cardStudio.groups.paper', children: [section(null,
      surfaceControl(api, set, 'envelope'),
      set.add(choices({ label: t('cardStudio.envelope.shape'), columns: 4, options: CARD_CHOICES.envelopeShape.map(value => [value, t(`cardStudio.option.shape.${value}`), shapeArt(value)]),
        read: design => design.envelope.shape, write: write('shape') })),
      set.add(swatches({ label: t('cardStudio.envelope.color'), colors: palette(template?.envelope.color), custom: t('cardStudio.color.custom'),
        read: design => design.envelope.color, write: write('color') })),
      set.add(gradientControls(design => design.envelope.gradient, write('gradient'))))] },
    { id: 'material', label: 'cardStudio.groups.material', children: [section(null, ...paperMenus(set, design => design.envelope, write))] },
    { id: 'pattern', label: 'cardStudio.groups.pattern', children: [section(null,
      set.add(choiceMenu({ label: t('cardStudio.envelope.pattern'), options: api.resourceOptions('pattern', CARD_PICKS.pattern.map(value => [value, t(`cardStudio.option.pattern.${value}`), patternArt(value)])),
        read: design => design.envelope.pattern, write: write('pattern') })),
      // Màu họa tiết chỉ có nghĩa khi đã chọn họa tiết.
      set.add({ node: patternColor.node, update(design) {
        patternColor.node.hidden = design.envelope.pattern === 'none';
        patternColor.update(design);
      } }))] },
    { id: 'liner', label: 'cardStudio.groups.liner', children: [surfaceControl(api, set, 'liner', { open: true }), ...linerPanel(api, set)] },
  ])];
}

// Niêm phong: kiểu niêm, màu; biểu tượng (và chữ viết tắt) chỉ có ở kiểu sticker tròn.
function sealPanel(api, set) {
  const label = t('cardStudio.history.envelope');
  const seal = key => value => api.update(design => { design.seal[key] = value; }, label, { merge: `seal.${key}` });
  const template = cardTemplate(api.design().templateId);
  const when = (control, visible) => set.add({ node: control.node, update(design) {
    control.node.hidden = !visible(design);
    control.update(design);
  } });
  return [section(null,
    set.add(choices({ label: t('cardStudio.seal.kind'), columns: 4, options: option('seal', CARD_CHOICES.sealKind), read: design => design.seal.kind, write: seal('kind') })),
    when(swatches({ label: t('cardStudio.seal.color'), colors: palette(template?.seal.color, '#b3263c', '#3a3f73'), custom: t('cardStudio.color.custom'),
      read: design => design.seal.color, write: seal('color') }), design => design.seal.kind !== 'none'),
    when(choices({ label: t('cardStudio.seal.mark'), options: option('mark', CARD_CHOICES.sealMark), read: design => design.seal.mark, write: seal('mark') }),
      design => design.seal.kind === 'sticker'),
    when(textInput({ label: t('cardStudio.seal.text'), max: 3, placeholder: t('cardStudio.seal.textHint'),
      read: design => design.seal.text, write: value => api.update(design => { design.seal.text = value.slice(0, 3); }, label, { merge: 'seal.text' }) }),
    design => design.seal.kind === 'sticker' && design.seal.mark === 'initials'))];
}

function linerPanel(api, set) {
  const label = t('cardStudio.history.liner');
  const write = key => value => api.update(design => { design.liner[key] = value; }, label, { merge: `liner.${key}` });
  const template = cardTemplate(api.design().templateId);
  return [section(null,
    html('p', 'cs-panel__note', t('cardStudio.liner.lead')),
    set.add(swatches({ label: t('cardStudio.liner.color'), colors: palette(template?.liner.color), custom: t('cardStudio.color.custom'), read: design => design.liner.color, write: write('color') })),
    set.add(gradientControls(design => design.liner.gradient, write('gradient'))),
    set.add(choices({ label: t('cardStudio.liner.pattern'), columns: 4, options: api.resourceOptions('pattern', CARD_PICKS.pattern.map(value => [value, t(`cardStudio.option.pattern.${value}`), patternArt(value)])),
      read: design => design.liner.pattern, write: write('pattern') })),
    set.add(swatches({ label: t('cardStudio.liner.patternColor'), colors: palette(template?.liner.patternColor), custom: t('cardStudio.color.custom'),
      read: design => design.liner.patternColor, write: write('patternColor') })))];
}

function backgroundPanel(api, set) {
  const label = t('cardStudio.history.background');
  const write = key => value => api.update(design => { design.background[key] = value; }, label, { merge: `background.${key}` });
  const template = cardTemplate(api.design().templateId);
  return [section(null,
    surfaceControl(api, set, 'background'),
    html('p', 'cs-panel__lead', t('cardStudio.background.lead')),
    set.add(choices({ label: t('cardStudio.background.kind'), columns: 3, options: api.resourceOptions('background', CARD_PICKS.background.map(value => [value, t(`cardStudio.option.background.${value}`), patternArt(value)])),
      read: design => design.background.kind, write: write('kind') })),
    set.add(swatches({ label: t('cardStudio.background.color'), colors: palette(template?.background.color), custom: t('cardStudio.color.custom'), read: design => design.background.color, write: write('color') })),
    set.add(gradientControls(design => design.background.gradient, write('gradient'))),
    set.add(swatches({ label: t('cardStudio.background.accent'), colors: palette(template?.background.accent), custom: t('cardStudio.color.custom'), read: design => design.background.accent, write: write('accent') })))];
}

function effectsPanel(api, set) {
  const label = t('cardStudio.history.effects');
  const write = (field, key) => value => api.update(design => {
    design.backgroundEffect ??= cardBackgroundEffect(design);
    const opening = cardOpeningEffects(design);
    design.openEffect.kind = opening[0] ?? 'none';
    if (!opening.length) delete design.openEffect.kinds;
    if (field === 'openEffect' && key === 'kind') {
      design.openEffect.kind = value;
      delete design.openEffect.kinds;
    } else if (key === 'kinds') {
      const kinds = design.backgroundEffect.kinds;
      design.backgroundEffect.kinds = kinds.includes(value) ? kinds.filter(kind => kind !== value) : [...kinds, value];
    } else design[field][key] = value;
  }, label, key === 'intensity' ? { merge: field + '.intensity' } : {});
  const options = (kinds, ambient = false) => api.resourceOptions('effect', option('effect', kinds).map(([kind, name]) =>
    [kind, ambient && kind === 'petals' ? t('cardStudio.effects.fallingPetals') : name, effectThumbnail(kind, ambient)]));
  // Cường độ lưu trong khoảng [1, 3] (thiệp cũ: 1, 2, 3); thanh kéo hiện liên tục 0–100%.
  const toPercent = value => Math.round((value - 1) * 50);
  const opening = design => cardOpeningEffects(design)[0] ?? 'none';
  const intensity = (field, read) => {
    const format = percent => percent ? `${percent}%` : t('cardStudio.effects.lightest');
    const control = slider({ label: t('cardStudio.effects.intensity'), min: 0, max: 100,
      read: design => toPercent(read(design)), write: percent => write(field, 'intensity')(1 + percent / 50), format });
    const input = control.node.querySelector('input');
    const isOpening = field === 'openEffect';
    if (isOpening) input.addEventListener('change', api.previewOpening);
    return set.add({ node: control.node, update(design) {
      control.update(design);
      control.node.hidden = isOpening && opening(design) === 'none';
      input.setAttribute('aria-valuetext', format(toPercent(read(design))));
    } });
  };
  const entryPage = design => design.mode === 'invitation' ? 'main' : design.items.card.pageId ?? cardPages(design)[0].id;
  const addText = createButton({ class: 'cs-effect-help__action' }, t('cardStudio.effects.addText'));
  addText.addEventListener('click', () => api.selectPage(entryPage(api.design())));
  const help = html('div', 'cs-effect-help', html('span', '', t('cardStudio.effects.inkHint')), addText);
  const riseHint = html('div', 'cs-effect-help', t('cardStudio.effects.riseHint'));
  const selectOpening = write('openEffect', 'kind');
  const background = choices({ label: t('cardStudio.effects.background'), multiple: true, columns: 2,
    options: options(AMBIENT_EFFECTS, true), read: design => cardBackgroundEffect(design).kinds,
    write: write('backgroundEffect', 'kinds') });
  background.node.classList.add('cs-ambient-options');
  const count = html('span', 'cs-ambient-options__count');
  const clear = createButton({ class: 'cs-ambient-options__clear' }, t('cardStudio.effects.clear'));
  clear.addEventListener('click', () => api.update(design => {
    design.backgroundEffect = { ...cardBackgroundEffect(design), kinds: [] };
  }, label));
  const heading = background.node.querySelector('.cs-field__label');
  heading.append(count);
  heading.after(set.add({ node: clear, update(design) {
    const effect = cardBackgroundEffect(design);
    const total = effect.kinds.length;
    const name = t(effect.assetId ? 'creator.surface.builtIn' : 'cardStudio.effects.background');
    heading.firstChild.textContent = name;
    background.node.querySelector('.cs-choices').setAttribute('aria-label', name);
    count.textContent = String(total);
    clear.disabled = !total;
  } }));
  return [html('div', 'cs-effects',
    api.cardPlan()?.settings.lockedEffects.length ? planNote(api, 'cardStudio.plan.effectsNote') : null,
    section(null,
      set.add(markPlanChoices(choiceMenu({ label: t('cardStudio.effects.opening'), options: options(OPENING_EFFECTS),
        read: opening, closeOnSelect: false, write: value => {
          if (opening(api.design()) === value) api.previewOpening();
          else selectOpening(value);
        } }), api, 'effect')),
      set.add({ node: help, update(design) {
        help.hidden = opening(design) !== 'ink-reveal' || pageViewCard(design, entryPage(design)).elements
          .some(item => item.type === 'text' && !item.hidden && api.text(item)?.trim());
      } }),
      set.add({ node: riseHint, update(design) { riseHint.hidden = opening(design) !== 'rise-spin'; } }),
      intensity('openEffect', design => design.openEffect.intensity),
      set.add(toggle({ label: t('cardStudio.effects.sound'), read: design => design.openEffect.sound, write: write('openEffect', 'sound') }))),
    section(null,
      surfaceControl(api, set, 'backgroundEffect'),
      set.add(background),
      intensity('backgroundEffect', design => cardBackgroundEffect(design).intensity)))];
}

const BUILDERS = Object.freeze({ envelope: envelopePanel, seal: sealPanel, liner: linerPanel, card: cardPanel,
  shapes: shapesPanel, 'card-utilities': cardUtilitiesPanel, layers: layersPanel,
  items: itemsPanel, details: (api, set) => (api.customPage() ? customPagePanel(api, set) : detailsPanel(api, set)), cover: coverPanel, gift: giftPanel, decor: decorPanel,
  countdown: countdownPanel, 'loose-paper': loosePaperPanel,
  'card-paper': cardPaperPanel,
  'card-stickers': (api, set) => stickerLibrary(api, set, 'card'),
  'envelope-stickers': (api, set) => stickerLibrary(api, set, 'envelope'),
  'card-item': cardItemPanel, stickers: stickersPanel, video: videoPanel,
  background: backgroundPanel, effects: effectsPanel, music: musicPanel, reply: replyPanel, sound: soundPanel, photos: photoPanel });

/** Bảng của một nhóm công cụ: { nodes, set }. */
export function buildPanel(tab, api) {
  const set = new ControlSet();
  const nodes = BUILDERS[tab](api, set).filter(Boolean);
  const kind = Object.keys(itemSections).find(key => itemSections[key] === tab);
  if (kind) {
    const angle = slider({ label: t('cardStudio.element.rotation'), min: -180, max: 180, read: design => itemRotation(design.items, kind),
      write: value => api.rotateItem(kind, value), format: value => value + '°' });
    nodes[0].append(set.add({ node: angle.node, update(design) {
      angle.node.hidden = kind === 'card' ? !design.items.card.enabled : !design.items[kind];
      angle.update(design);
    } }));
  }
  return { nodes, set };
}

// Element mới đặt giữa thiệp, đúng kiểu dáng mẫu hiện tại.
export function newElement(kind, design) {
  const id = elementId();
  const ink = design.card.borderColor;
  if (kind === 'randomGift') return { id, type: kind, x: 120, y: 225, width: 360, height: 390, rotation: 0,
    props: { mode: 'wheel', prizes: [] } };
  if (CARD_CHOICES.utility.includes(kind)) {
    if (Object.hasOwn(keepsakeBlocks, kind)) {
      const height = { 'grade-stamp': 490, 'four-choice-quiz': 490, 'tear-ticket': 680, 'university-diary': 590, 'film-album': 540 }[kind] ?? 360;
      return { id, type: 'utility', x: 22, y: 80, width: 556, height, rotation: 0,
        props: { kind, text: t('cardStudio.keepsake.sample.' + kind),
          ...(kind === 'four-choice-quiz' ? { correctText: t('cardStudio.quiz.right'), retryText: t('cardStudio.quiz.retry') } : {}) } };
    }
    // Khung cố định theo loại: lịch đủ chỗ cho cả tháng, bản đồ nhúng là hình vuông.
    const [width, height] = { calendar: [440, 340], map: [400, 400], countdown: [460, 210], dateTime: [400, 220],
      schedule: [460, 320], album: [460, 360] }[kind] ?? [440, 190];
    return { id, type: 'utility', x: Math.round((CARD_SIZE.width - width) / 2), y: 325, width, height, rotation: 0,
      props: kind === 'map' ? { kind, display: 'embed' } : kind === 'schedule' ? { kind, text: design.event?.schedule || t('cardStudio.pageTemplate.schedule.text') } : { kind } };
  }
  if (kind === 'text' || kind === 'heading') return { id, type: 'text', x: 100, y: 380, width: 400, height: 80, rotation: 0,
    props: { text: t('cardStudio.text.sample'), font: kind === 'heading' ? 'display' : 'serif', size: kind === 'heading' ? 48 : 32, color: ink, align: 'center', lineHeight: 1.25 } };
  if (kind === 'image') return { id, type: 'image', x: 170, y: 290, width: 260, height: 260, rotation: 0,
    props: { assetId: null, frame: 'rect', frameColor: '#ffffff', focusX: .5, focusY: .5, zoom: 1, radius: 8 } };
  return { id, type: 'shape', x: 220, y: 412, width: 160, height: 16, rotation: 0, props: { shape: 'divider', stroke: ink, strokeWidth: 2 } };
}

export function newSticker(stickerId, target) {
  const area = target === 'envelope' ? ENVELOPE_SIZE : CARD_SIZE;
  const sticker = stickerById(stickerId);
  const size = sticker?.placements ? (target === 'envelope' ? 180 : 290) : (target === 'envelope' ? 96 : 120);
  const scale = sticker?.src ? size / Math.max(sticker.width, sticker.height) : 1;
  const width = Math.round((sticker?.width ?? size) * scale);
  const height = Math.round((sticker?.height ?? size) * scale);
  return { id: elementId(), type: 'sticker', x: Math.round((area.width - width) / 2), y: Math.round(area.height * (target === 'envelope' ? .62 : .5) - height / 2),
    width, height, rotation: 0, props: { sticker: stickerId, ...(sticker?.motion ? { animate: true } : {}) } };
}
export { elementPanel } from './element-panel.js';
export { selectionPanel } from './element-panel.js';
export { stickerName } from './sticker-panel.js';
