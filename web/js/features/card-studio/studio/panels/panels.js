import { displayRecipient } from '../../../../shared/delivery/recipient-naming.js';
import { redPacketThumbnail } from '../../render/red-packet.js';
import { surfaceControl } from './surface-control.js';
import { t } from '../../../../core/i18n.js';
import { keepsakeBlocks } from '../../../../shared/card-studio/details/keepsake-blocks.js';
import { AMBIENT_EFFECTS, OPENING_EFFECTS, cardBackgroundEffect, cardOpeningEffects, CARD_CHOICES, CARD_PICKS, CARD_SIZE, ENVELOPE_SIZE, cardTemplate, elementId, itemRotation, stickerById } from '../../../../shared/card-studio/index.js';
import { availableOpeningEffects, effectiveOpeningEffect, openingCardPage } from '../../../../shared/card-studio/opening-effects.js';
import { effectThumbnail } from '../../render/ambience.js';
import { html } from '../../render/paint.js';
import { ControlSet, choiceMenu, choices, section, slider, swatches, textInput, toggle, transparencySlider } from '../controls.js';
import { createButton } from '../../../../ui/controls.js';
import { coverPanel, detailsPanel } from './details-panel.js';
import { itemSections } from './section-picker.js';
import { palette, shapeArt, gradientControls, patternArt, paperMenus, panelGroups, option, planNote, markPlanChoices } from './panel-controls.js';
import { cardPanel, shapesPanel, cardUtilitiesPanel, layersPanel, customPagePanel, cardPaperPanel, cardItemPanel, replyPanel } from './page-panel.js';
import { itemsPanel, giftPanel, countdownPanel, loosePaperPanel } from './enclosure-panel.js';
import { decorPanel, stickerLibrary, stickersPanel } from './sticker-panel.js';
import { videoPanel, musicPanel, soundPanel, photoPanel } from './media-panel.js';
import { PACKAGING_KINDS, PACKAGING_PRESETS, activePackaging, packagingColors, packagingPreset } from '../../../../shared/card-studio/packaging.js';
import { colourPackage, packageArtwork } from '../../render/packaging.js';

function packagingControls(api, set) {
  const kind = design => design.envelope.delivery === 'red-packet' ? 'red-packet' : packagingPreset(design.envelope.packaging)?.kind ?? 'envelope';
  const finishes = key => PACKAGING_PRESETS.filter(preset => preset.kind === key);
  const thumbnails = PACKAGING_KINDS.map(key => {
    const preset = finishes(key)[0];
    const { art } = packageArtwork(preset);
    const frame = html('span', 'cs-package__sample', art);
    frame.setAttribute('aria-hidden', 'true');
    return { key, preset, art, frame };
  });
  const envelopeFrame = html('span', 'cs-package__envelope-photo');
  envelopeFrame.setAttribute('aria-hidden', 'true');
  let packetArt = redPacketThumbnail(api.design().envelope.color);
  let envelopeSignature;
  const swatchPreview = colors => html('span', 'cs-package__palette', ...[colors[0], colors[2], colors[3]].map(color => {
    const sample = html('span');
    sample.style.backgroundColor = color;
    return sample;
  }));
  const choose = (id, followCard = false) => api.update(design => {
    const mode = followCard ? 'card' : undefined;
    if (design.envelope.delivery !== 'red-packet' && design.envelope.packaging === id && design.envelope.packagingPalette === mode) return;
    delete design.envelope.delivery;
    if (id) design.envelope.packaging = id;
    else delete design.envelope.packaging;
    if (mode) design.envelope.packagingPalette = mode;
    else delete design.envelope.packagingPalette;
    delete design.envelope.packagingColor;
  }, t('cardStudio.packaging.label'), { merge: 'envelope.packaging' });
  const type = choices({ label: t('cardStudio.packaging.label'), columns: 3,
    options: [['envelope', t('cardStudio.packaging.kind.envelope'), envelopeFrame],
      ['red-packet', t('cardStudio.delivery.red-packet'), packetArt],
      ...thumbnails.map(({ key, frame }) => [key, t(`cardStudio.packaging.kind.${key}`), frame])],
    read: kind, write: key => {
      if (key === kind(api.design())) return;
      if (key === 'red-packet') api.update(design => { design.envelope.delivery = key; }, t('cardStudio.packaging.label'));
      else if (api.design().envelope.delivery === 'red-packet' && packagingPreset(api.design().envelope.packaging)?.kind === key) {
        api.update(design => { delete design.envelope.delivery; }, t('cardStudio.packaging.label'));
      } else choose(finishes(key)[0]?.id, key !== 'envelope');
    } });
  const picker = set.add({ node: type.node, update(design) {
    type.update(design);
    const { shape, color, material, texture } = design.envelope;
    const signature = [shape, color, material, texture].join('|');
    if (signature !== envelopeSignature) {
      envelopeSignature = signature;
      const next = redPacketThumbnail(color);
      packetArt.replaceWith(next);
      packetArt = next;
      envelopeFrame.replaceChildren(shapeArt(shape, design.envelope));
    }
    for (const { key, preset, art } of thumbnails) {
      const active = kind(design) === key;
      const selection = active ? design : { ...design, envelope: { ...design.envelope, packagingPalette: 'card', packagingColor: undefined } };
      colourPackage(art, packagingColors(active ? packagingPreset(design.envelope.packaging) : preset, selection));
    }
  } });
  const variants = PACKAGING_KINDS.map(key => {
    const presets = finishes(key);
    const design = api.design();
    const match = packagingColors(presets[0], { ...design, envelope: { ...design.envelope, packagingPalette: 'card', packagingColor: undefined } });
    const palettePicker = choices({ label: t('cardStudio.packaging.finishLabel'), columns: 3,
      options: [['card', t('cardStudio.packaging.matchCard'), swatchPreview(match)],
        ...presets.map(preset => [preset.id, t(`cardStudio.packaging.finish.${preset.id}`), swatchPreview(preset.colors)])],
      read: current => current.envelope.packagingPalette ?? current.envelope.packaging,
      write: value => choose(value === 'card' ? api.design().envelope.packaging : value, value === 'card'),
      hint: key === 'book' ? t('cardStudio.packaging.bookPages') : undefined });
    return set.add({ node: palettePicker.node, update(design) {
      palettePicker.node.hidden = kind(design) !== key;
      palettePicker.update(design);
    } });
  });
  const color = swatches({ label: t('cardStudio.packaging.color'), colors: palette(...PACKAGING_PRESETS.map(preset => preset.colors[0])),
    custom: t('cardStudio.color.custom'), read: design => {
      const preset = packagingPreset(design.envelope.packaging);
      return preset ? packagingColors(preset, design)[0] : design.envelope.color;
    },
    write: value => api.update(design => { design.envelope.packagingColor = value; }, t('cardStudio.packaging.color'), { merge: 'envelope.packagingColor' }) });
  const options = set.add({ node: color.node, update(design) {
    color.node.hidden = !PACKAGING_KINDS.includes(kind(design));
    if (!color.node.hidden) color.update(design);
  } });
  return section(null, picker, ...variants, options);
}

function envelopePanel(api, set) {
  const label = t('cardStudio.history.envelope');
  const write = key => value => api.update(design => { design.envelope[key] = value; }, label, { merge: `envelope.${key}` });
  const template = cardTemplate(api.design().templateId);
  const patternColor = swatches({ label: t('cardStudio.envelope.patternColor'), colors: palette(template?.envelope.patternColor), custom: t('cardStudio.color.custom'),
    read: design => design.envelope.patternColor, write: write('patternColor') });
  // Bốn nhóm nhỏ thay cho một cột dài: Giấy, Chất liệu, Họa tiết, Lớp lót.
  const classicShape = choices({ label: t('cardStudio.envelope.shape'), columns: 4,
    options: CARD_CHOICES.envelopeShape.map(value => [value, t(`cardStudio.option.shape.${value}`), shapeArt(value, api.design().envelope)]),
    read: design => design.envelope.shape, write: write('shape') });
  const showShape = set.add({ node: classicShape.node, update(design) {
    classicShape.node.hidden = design.envelope.delivery === 'red-packet';
    classicShape.update(design);
  } });
  const envelopeOptions = panelGroups('envelope', {
    paper: () => [section(null,
      surfaceControl(api, set, 'envelope', { openFor: design => design.envelope.delivery === 'red-packet' }),
      showShape,
      set.add(swatches({ label: t('cardStudio.envelope.color'), colors: palette(template?.envelope.color), custom: t('cardStudio.color.custom'),
        read: design => design.envelope.color, write: write('color') })),
      set.add(gradientControls(design => design.envelope.gradient, write('gradient'))))],
    material: () => [section(null, ...paperMenus(set, design => design.envelope, write))],
    pattern: () => [section(null,
      set.add(choiceMenu({ label: t('cardStudio.envelope.pattern'), options: api.resourceOptions('pattern', CARD_PICKS.pattern.map(value => [value, t(`cardStudio.option.pattern.${value}`), patternArt(value)])),
        read: design => design.envelope.pattern, write: write('pattern') })),
      // Màu họa tiết chỉ có nghĩa khi đã chọn họa tiết.
      set.add(transparencySlider(design => design.envelope.patternOpacity, write('patternOpacity'),
        design => design.envelope.pattern !== 'none')),
      set.add({ node: patternColor.node, update(design) {
        patternColor.node.hidden = design.envelope.pattern === 'none';
        patternColor.update(design);
      } }))],
    liner: () => [surfaceControl(api, set, 'liner', { open: true }), ...linerPanel(api, set)],
  });
  envelopeOptions.classList.add('cs-packaging-envelope-options');
  set.add({ node: envelopeOptions, update(design) { envelopeOptions.hidden = Boolean(design.envelope.packaging) && design.envelope.delivery !== 'red-packet'; } });
  const packaging = packagingControls(api, set);
  const packetTitle = textInput({ label: t('cardStudio.delivery.title'), max: 60,
    read: design => design.envelope.packetTitle ?? '', write: write('packetTitle') });
  packetTitle.input.dataset.redPacketTitle = '';
  packetTitle.input.addEventListener('focus', api.showPacketTitle);
  set.add({ node: packetTitle.node, update(design) {
    packetTitle.node.hidden = design.envelope.delivery !== 'red-packet';
    if (!packetTitle.node.hidden) {
      const document = api.document();
      packetTitle.input.placeholder = document.bindings?.recipientName ? displayRecipient(document) : '';
    }
    packetTitle.update(design);
  } });
  return [packaging, packetTitle.node, envelopeOptions];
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
    set.add(transparencySlider(design => design.liner.patternOpacity, write('patternOpacity'),
      design => design.liner.pattern !== 'none')),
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
  const savedOpening = design => cardOpeningEffects(design)[0] ?? 'none';
  const opening = design => effectiveOpeningEffect(design, api.text);
  const available = design => availableOpeningEffects(design, api.text);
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
  const addText = createButton({ class: 'cs-effect-help__action' }, t('cardStudio.effects.addText'));
  addText.addEventListener('click', () => api.selectPage(openingCardPage(api.design())));
  const help = html('div', 'cs-effect-help', html('span', '', t('cardStudio.effects.inkHint')), addText);
  const riseHint = html('div', 'cs-effect-help', t('cardStudio.effects.riseHint'));
  const packageHint = html('div', 'cs-effect-help', t('cardStudio.effects.packageHint'));
  const savedHint = html('div', 'cs-effect-help');
  savedHint.setAttribute('role', 'status');
  const openingOptions = options(OPENING_EFFECTS);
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
      set.add(markPlanChoices(choiceMenu({ label: t('cardStudio.effects.opening'), options: openingOptions,
        read: opening, available, closeOnSelect: false, write: value => {
          const design = api.design();
          if (!available(design).includes(value)) return;
          if (savedOpening(design) === value) api.previewOpening();
          else selectOpening(value);
        } }), api, 'effect')),
      set.add({ node: help, update(design) {
        help.hidden = Boolean(activePackaging(design.envelope)) || !design.items.card.enabled || available(design).includes('ink-reveal');
      } }),
      set.add({ node: riseHint, update(design) { riseHint.hidden = opening(design) !== 'rise-spin'; } }),
      set.add({ node: packageHint, update(design) { packageHint.hidden = !activePackaging(design.envelope); } }),
      set.add({ node: savedHint, update(design) {
        const kind = savedOpening(design);
        savedHint.hidden = kind === opening(design);
        savedHint.textContent = savedHint.hidden ? '' : t('cardStudio.effects.savedOpening', {
          effect: openingOptions.find(([value]) => value === kind)?.[1] ?? t(`cardStudio.option.effect.${kind}`),
        });
      } }),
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
    const itemKey = () => kind === 'sticker' ? api.enclosedStickerKey() : kind;
    const angle = slider({ label: t('cardStudio.element.rotation'), min: -180, max: 180,
      read: design => {
        const wrapped = design.envelope.packaging && design.envelope.delivery !== 'red-packet';
        return wrapped && kind !== 'sticker' ? design.items[kind].rotation ?? 0 : itemRotation(design.items, itemKey());
      }, format: value => value + '°',
      write: value => {
        const key = itemKey();
        if (key) api.rotateItem(key, value);
      } });
    nodes[0].append(set.add({ node: angle.node, update(design) {
      angle.node.hidden = kind === 'card' ? !design.items.card.enabled : !design.items[itemKey()];
      if (!angle.node.hidden) angle.update(design);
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
