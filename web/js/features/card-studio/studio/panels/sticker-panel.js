import { currentLocale, t } from '../../../../core/i18n.js';
import { CARD_LIMITS, CARD_CHOICES, STICKERS, STICKER_THEMES, enclosedStickerKeys, itemRotation, stickerById, STICKER_ITEM_LIMITS, studioStickerReference, UPLOADED_STICKER } from '../../../../shared/card-studio/index.js';
import { envelopeSurfaceStickers } from '../../../../shared/card-studio/templates.js';
import { activePackaging } from '../../../../shared/card-studio/packaging.js';
import { exteriorExposed, onFlap } from '../../render/envelope.js';
import { canDetach, supportsPlacement } from '../editing/sticker-transfer.js';
import { html } from '../../render/paint.js';
import { renderSticker } from '../../render/sticker.js';
import { button, canRefresh, section, selectField, slider, swatches, textInput, toggle, transparencySlider } from '../controls.js';
import { selectControl } from '../../../../ui/select.js';
import { createButton, createTextControl } from '../../../../ui/controls.js';
import { icon } from '../icons.js';
import { iconButton, palette, folded, searchable, planBadge, planNote } from './panel-controls.js';
import { assetDownload, editUploadedSticker } from './surface-control.js';
import { CREATOR_IMAGE_TYPES, editCreatorImage, STUDIO_IMAGE_INPUT_BYTES } from '../../../creator/image-editor.js';

// Danh sách sticker đã dán (phong thư hoặc thiệp): ẩn/hiện, xoá.
function printPhotoControl(api, model, target) {
  const input = html('input');
  input.type = 'file';
  input.accept = 'image/png,image/jpeg,image/webp';
  input.multiple = true;
  input.hidden = true;
  input.dataset.printUpload = target;
  const pick = button(t('cardStudio.print.choose'), () => input.click(), { icon: icon('photos', 16) });
  input.addEventListener('change', async () => {
    const files = Array.from(input.files);
    input.value = '';
    pick.disabled = true;
    try { await api.uploadPrints(target, model.id, files); }
    finally { pick.disabled = false; }
  });
  const list = html('ol', 'cs-print-photos');
  let current;
  return { node: section(t(['album', 'film-album'].includes(model.props.kind) ? 'cardStudio.tf.utility.album' : 'cardStudio.print.title'), pick, input, list), update(design) {
    const elements = target === 'card' ? design.card.elements : design.envelope.stickers;
    const ids = elements.find(item => item.id === model.id)?.props.photoAssetIds ?? [];
    if (current === ids.join(',')) return;
    current = ids.join(',');
    list.replaceChildren(...ids.map((id, index) => {
      const photo = html('img');
      photo.src = api.assetUrl(id);
      photo.alt = '';
      const label = t('cardStudio.print.number', { number: index + 1 });
      const earlier = iconButton('up', t('cardStudio.print.earlier', { number: index + 1 }), () => api.editPrint(target, model.id, id, true));
      earlier.disabled = index === 0;
      const download = assetDownload(api, currentDesign => {
        const items = target === 'card' ? currentDesign.card.elements : currentDesign.envelope.stickers;
        return items.find(item => item.id === model.id)?.props.photoAssetIds?.includes(id) ? id : null;
      });
      return html('li', 'cs-layer', photo, html('span', 'cs-layer__name', label), earlier,
        iconButton('trash', t('cardStudio.print.remove', { number: index + 1 }), () => api.editPrint(target, model.id, id, false)), download.node);
    }));
  } };
}

function framePhotoControl(api, model, target) {
  const input = html('input');
  input.type = 'file';
  input.accept = 'image/png,image/jpeg,image/webp';
  input.hidden = true;
  input.dataset.frameUpload = target;
  const pick = button(t('cardStudio.photo.upload'), () => input.click(), { icon: icon('photos', 16) });
  const video = html('input');
  video.type = 'file';
  video.accept = 'video/webm,.webm';
  video.hidden = true;
  video.dataset.frameVideoUpload = target;
  const pickVideo = button(t('cardStudio.frame.uploadVideo'), () => video.click(), { icon: icon('upload', 16) });
  let currentMedia;
  const clear = button(t('cardStudio.frame.transparent'), () => api.editPrint(target, model.id, currentMedia, false));
  for (const field of [input, video]) field.addEventListener('change', () => {
    const [file] = field.files;
    field.value = '';
    if (file) void api.uploadPrints(target, model.id, [file]);
  });
  // Thiệp chính nhận ảnh thả thẳng vào khung, nhấp đúp và Backspace; phong thư chỉ dùng các nút bên dưới.
  const hint = target === 'card' ? html('p', 'cs-field__hint', t('cardStudio.frame.hint')) : null;
  const read = design => {
    const items = target === 'card' ? design.card.elements : design.envelope.stickers;
    return items.find(item => item.id === model.id)?.props;
  };
  const download = assetDownload(api, design => read(design)?.videoAssetId ?? read(design)?.photoAssetIds?.[0]);
  return { node: section(t('cardStudio.frame.title'), hint, clear,
    pick, input, ...(api.canUploadVideo ? [pickVideo, video] : []), download.node), update(design) {
    const props = read(design);
    currentMedia = props?.videoAssetId ?? props?.photoAssetIds?.[0];
    clear.setAttribute('aria-pressed', String(!currentMedia));
    pick.querySelector('span').textContent = t(props?.photoAssetIds?.[0] ? 'cardStudio.photo.replace' : 'cardStudio.photo.upload');
    pickVideo.querySelector('span').textContent = t(props?.videoAssetId ? 'cardStudio.frame.replaceVideo' : 'cardStudio.frame.uploadVideo');
    download.update(design);
  } };
}

function loopControl(api, model, target) {
  const defaults = stickerById(model.props.sticker).defaultLoops;
  const label = t('cardStudio.loop.title');
  const { select, node: loopField } = selectField({ label, options: [['default', t('cardStudio.loop.default', { count: defaults })],
    ['count', t('cardStudio.loop.custom')], ['infinite', t('cardStudio.loop.infinite')]] });
  const count = createTextControl({ type: 'number' });
  count.min = count.step = '1';
  count.required = true;
  const countLabel = html('label', 'cs-field', html('span', 'cs-field__label', t('cardStudio.loop.count')), count);
  const node = html('div', 'cs-loop-settings', loopField, countLabel);
  if (model.props.sticker === 'instant-print') node.append(html('span', 'cs-field__hint', t('cardStudio.loop.album')));
  const find = design => (target === 'card' ? design.card.elements : design.envelope.stickers).find(el => el.id === model.id);
  function write(value) {
    api.update(design => {
      const props = find(design)?.props;
      if (!props) return;
      if (value === 'default') delete props.loopCount;
      else props.loopCount = value;
    }, label);
  }
  select.addEventListener('change', () => {
    write(select.value === 'count' ? defaults : select.value);
    if (select.value === 'count') { count.focus(); count.select(); }
  });
  count.addEventListener('change', () => {
    if (Number.isSafeInteger(count.valueAsNumber) && count.valueAsNumber >= 1) write(count.valueAsNumber);
    else {
      count.reportValidity();
      count.value = String(find(api.design()).props.loopCount);
    }
  });
  count.addEventListener('keydown', event => { if (event.key === 'Enter') count.blur(); });
  return { node, update(design) {
    const loops = find(design)?.props.loopCount;
    select.value = typeof loops === 'number' ? 'count' : loops ?? 'default';
    countLabel.hidden = select.value !== 'count';
    if (canRefresh(count)) count.value = String(typeof loops === 'number' ? loops : defaults);
  } };
}

function stickerTintControl(read, write) {
  const color = swatches({ label: t('cardStudio.sticker.tint'), colors: palette(),
    custom: t('cardStudio.color.custom'), read, write });
  const reset = button(t('cardStudio.sticker.tintReset'), () => write(null));
  return {
    node: html('div', 'cs-sticker-tint', color.node, reset),
    update(design) {
      color.update(design);
      reset.disabled = !read(design);
    },
  };
}

function stickerList(api, set, target) {
  const list = html('ul', 'cs-layer-list');
  let rowKey;
  let loopControls = [];
  set.add({ node: list, update(design) {
    const open = target === 'envelope' && api.insideEnvelope?.();
    const packaging = activePackaging(design.envelope);
    const items = target === 'envelope' ? envelopeSurfaceStickers(design, Boolean(packaging), open) : [];
    const { delivery, shape } = design.envelope;
    const both = open && exteriorExposed(packaging?.kind);
    if (both) {
      const outside = envelopeSurfaceStickers(design, Boolean(packaging));
      items.push(...outside.filter(item => packaging || delivery === 'red-packet' || !onFlap(shape, item)));
    }
    const nextKey = JSON.stringify(items.map(item => [item.id, both, item.surface, item.hidden, item.props.sticker, item.props.animate, item.props.flipX, item.props.photoAssetIds, item.props.videoAssetId]));
    if (rowKey === nextKey) {
      for (const control of loopControls) control.update(design);
      return;
    }
    rowKey = nextKey;
    loopControls = [];
    list.replaceChildren(...items.map(model => {
      const row = html('li', 'cs-layer');
      const side = both ? t(model.surface === 'inside' ? 'cardStudio.sticker.inside' : 'cardStudio.sticker.outside') + ' · ' : '';
      row.append(html('span', 'cs-layer__name', side + stickerName(api, model.props.sticker)),
        iconButton(model.hidden ? 'eye' : 'eye', t(model.hidden ? 'cardStudio.layer.show' : 'cardStudio.layer.hide'), () =>
          api.update(next => { const item = next.envelope.stickers.find(entry => entry.id === model.id); item.hidden = !item.hidden; }, t('cardStudio.history.sticker'))),
        iconButton('trash', t('cardStudio.layer.delete'), () => api.removeEnvelopeSticker(model.id)));
      row.classList.toggle('is-hidden', Boolean(model.hidden));
      const sticker = stickerById(model.props.sticker);
      if (target === 'envelope') {
        const flip = createButton({ class: 'cs-icon-button', title: t('cardStudio.sticker.flipX'),
          'aria-label': t('cardStudio.sticker.flipX'), 'aria-pressed': String(Boolean(model.props.flipX)) }, '\u2194');
        flip.addEventListener('click', () => api.update(next => {
          const item = next.envelope.stickers.find(entry => entry.id === model.id);
          if (item) item.props.flipX = !item.props.flipX;
        }, t('cardStudio.history.sticker')));
        row.insertBefore(flip, row.children[1]);
      }
      const settings = [];
      const read = (design, key) => design.envelope.stickers.find(item => item.id === model.id)?.props[key];
      const write = key => value => api.update(design => {
        const item = design.envelope.stickers.find(entry => entry.id === model.id);
        if (item) item.props[key] = value;
      }, t('cardStudio.history.sticker'), { merge: model.id + '.' + key });
      const tint = stickerTintControl(design => read(design, 'tint'), write('tint'));
      const opacity = transparencySlider(design => read(design, 'opacity'), write('opacity'));
      tint.update(design);
      opacity.update(design);
      loopControls.push(tint, opacity);
      settings.push(opacity.node, folded('cardStudio.sticker.tint', tint.node));
      if (model.props.sticker === UPLOADED_STICKER) {
        const angle = slider({ label: t('cardStudio.element.rotation'), min: -180, max: 180,
          read: design => design.envelope.stickers.find(item => item.id === model.id)?.rotation ?? 0,
          write: value => api.update(design => {
            const item = design.envelope.stickers.find(entry => entry.id === model.id);
            if (item) item.rotation = value;
          }, t('cardStudio.history.sticker'), { merge: model.id + '.rotation' }),
          format: value => Math.round(value) + '°' });
        angle.update(design);
        loopControls.push(angle);
        settings.unshift(angle.node);
        if (api.creatorLibrary) settings.unshift(editUploadedSticker(api, model, 'envelope'));
      }
      if (sticker?.themes?.includes('geometry')) {
        const colors = ['color', 'accent'].map(key => swatches({
          label: t('cardStudio.sticker.' + key), colors: palette(), custom: t('cardStudio.color.custom'),
          read: design => design.envelope.stickers.find(item => item.id === model.id)?.props[key] ?? sticker[key],
          write: value => api.update(design => {
            const item = design.envelope.stickers.find(entry => entry.id === model.id);
            if (item) item.props[key] = value;
          }, t('cardStudio.history.sticker'), { merge: model.id + '.' + key }),
        }));
        for (const control of colors) control.update(design);
        loopControls.push(...colors);
        settings.push(folded('cardStudio.sticker.color', ...colors.map(control => control.node)));
      }
      if (sticker?.photoWindow) {
        const frame = framePhotoControl(api, model, target);
        frame.update(design);
        settings.push(frame.node);
      }
      if (sticker?.motion) {
        const motion = iconButton('play', t('cardStudio.sticker.animate'), () =>
          api.update(next => {
            const item = next.envelope.stickers.find(entry => entry.id === model.id);
            item.props.animate = item.props.animate === false;
          }, t('cardStudio.history.sticker')));
        motion.setAttribute('aria-pressed', String(model.props.animate !== false));
        row.insertBefore(motion, row.children[1]);
        const control = loopControl(api, model, target);
        loopControls.push(control);
        control.update(design);
        settings.push(control.node);
        if (model.props.sticker === 'instant-print') {
          const photos = printPhotoControl(api, model, target);
          photos.update(design);
          settings.push(photos.node);
        }
      }
      if (canDetach(model, api.catalogStickers)) {
        settings.push(button(t('cardStudio.sticker.toItem'), () => api.detachDecoration(model.id), { icon: icon('items', 16) }));
      }
      const wrapper = html('li', 'cs-sticker-layer', html('div', row.className, ...row.children), ...settings);
      wrapper.classList.toggle('cs-camera-layer', model.props.sticker === 'instant-print');
      return wrapper;
    }));
    if (!items.length) list.append(html('li', 'cs-layer cs-layer--empty', t('cardStudio.envelope.noStickers')));
  } });
  return list;
}

// Trang trí: hình dán/họa tiết trong phong thư khi mở; chạm vào thì rung nhẹ hoặc phát sáng.
function decorPanel(api, set) {
  const list = html('ul', 'cs-layer-list');
  let signature;
  let tintControls = [];
  set.add({ node: list, update(design) {
    const entries = design.items.decor?.stickers ?? [];
    const next = JSON.stringify(entries.map(entry => [entry.id, entry.stickerId, entry.effect]));
    if (next === signature) {
      for (const control of tintControls) control.update(design);
      return;
    }
    tintControls = [];
    signature = next;
    list.replaceChildren(...entries.map(entry => {
      const name = stickerName(api, entry.stickerId);
      const effect = selectControl({ label: t('cardStudio.decor.effectFor', { name }), value: entry.effect,
        options: CARD_CHOICES.decorEffect.map(value => [value, t('cardStudio.decor.effect.' + value)]),
        onChange: effect => api.patchDecor(entry.id, { effect }) });
      const find = design => design.items.decor?.stickers.find(item => item.id === entry.id);
      const tint = stickerTintControl(design => find(design)?.tint,
        value => api.patchDecor(entry.id, { tint: value }, { merge: entry.id + '.tint' }));
      const art = html('span', 'cs-decor-row__art');
      const opacity = transparencySlider(design => find(design)?.opacity,
        value => api.patchDecor(entry.id, { opacity: value }, { merge: entry.id + '.opacity' }));
      let previousArt;
      const control = { update(design) {
        const item = find(design);
        tint.update(design);
        opacity.update(design);
        const artKey = JSON.stringify([item.tint, item.opacity]);
        if (art.hasChildNodes() && previousArt === artKey) return;
        previousArt = artKey;
        art.replaceChildren(...[renderSticker(item.stickerId, item, api.assetUrl)].filter(Boolean));
      } };
      control.update(design);
      tintControls.push(control);
      return html('li', 'cs-sticker-layer',
        html('div', 'cs-layer cs-decor-row', art, html('span', 'cs-layer__name', name), effect,
          iconButton('trash', t('cardStudio.decor.remove', { name }), () => api.removeDecor(entry.id))),
        opacity.node, folded('cardStudio.sticker.tint', tint.node));
    }));
    if (!entries.length) list.append(html('li', 'cs-layer cs-layer--empty', t('cardStudio.decor.empty')));
  } });
  return [section(null, html('p', 'cs-panel__lead', t('cardStudio.decor.lead', { count: CARD_LIMITS.decor })), list),
    ...stickerLibrary(api, set, 'decor', (id, assetId) => api.addDecor(id, assetId))];
}

export function stickerName(api, id) {
  const stableId = studioStickerReference(id)?.id ?? stickerById(id)?.id ?? id;
  const entry = api.catalogStickers?.find(item => item.id === stableId);
  if (entry) return entry.name[currentLocale()];
  return studioStickerReference(id) ? stableId.replaceAll('-', ' ') : t('cardStudio.sticker.' + stableId);
}

const recentStickerKey = 'momevia:card-studio:recent-stickers';
const recentStickerLimit = 24;
const recentStickerPreviewCount = 5;
const stickerCategoryCovers = Object.freeze({
  geometry: 'geometry-rounded-square',
  letters: 'letters-collage-a',
  'media-frames': 'camera-blue-portrait',
  vintage: 'heart-stamp',
  meetup: 'coffee',
  'cutout-tet-2027': 'cutout-tet-2027-mai-chau-dang-truc',
  christmas: 'pine',
  birthday: 'cake',
  graduation: 'grad-cap',
  y2k: 'disco',
  'cutout-flowers': 'cutout-sheet-77-daisy-kraft-bouquet',
  'cutout-party': 'cutout-54-pink-balloon-bunch',
  'cutout-romance': 'cutout-40-pink-metallic-heart',
  'cutout-summer': 'cutout-sheet-75-golden-sun-face',
  kawaii: 'sushi-bento-cat',
  doodle: 'ink-cat-face',
  clay: 'clay-cupcake-keyring',
});

function recentStickerIds(state) {
  if (state.recentStickerIds) return state.recentStickerIds;
  try {
    const stored = JSON.parse(globalThis.localStorage.getItem(recentStickerKey) ?? '[]');
    if (Array.isArray(stored)) return [...new Set(stored.filter(id => typeof id === 'string'))].slice(0, recentStickerLimit);
  } catch { /* Dùng bộ nhớ Studio khi trình duyệt chặn lưu. */ }
  return [];
}

function pickerActions(api, target, onPick) {
  const actions = html('div', 'cs-sticker-picker__actions cs-creator-sticker-actions');
  actions.hidden = true;
  const input = html('input');
  input.type = 'file';
  input.accept = CREATOR_IMAGE_TYPES;
  input.hidden = true;
  const makeButton = (name, label, symbol, handler) => {
    const control = button(label, handler, { icon: icon(symbol, 16) });
    control.dataset.stickerAction = name;
    actions.hidden = false;
    return control;
  };
  let client;
  let upload;
  let uploadPage;

  const page = () => api.pageKey?.();
  const active = key => actions.isConnected && !api.signal?.aborted && page() === key;
  const assertActive = key => { if (!active(key)) throw new Error(t('creator.moved')); };
  async function attach(file, key, signal) {
    signal?.throwIfAborted();
    assertActive(key);
    const assetId = await api.uploadPhoto(file);
    signal?.throwIfAborted();
    assertActive(key);
    onPick(UPLOADED_STICKER, assetId);
  }

  async function open(community, key = page(), file) {
    const { openLibrary, openSharedStickers } = await import('../../../creator/library.js');
    if (!active(key)) return;
    const launch = community ? openSharedStickers : openLibrary;
    launch({ api: client, signal: api.signal, file, async onPick(asset, lifetime) {
      const signal = AbortSignal.any([lifetime, api.signal]);
      assertActive(key);
      const base = community ? '/api/designs/community/stickers/' : '/api/designs/creator/assets/';
      const response = await fetch(base + encodeURIComponent(asset.id), { signal });
      if (!response.ok) throw new Error(t('errors.unavailable'));
      const sticker = new File([await response.blob()], 'sticker.png', { type: 'image/png' });
      await attach(sticker, key, signal);
    } });
  }

  function addUpload() {
    if (upload) return;
    upload = makeButton('upload', t('creator.uploadSticker'), 'upload', () => {
      uploadPage = page();
      input.click();
    });
    upload.setAttribute('aria-label', t('cardStudio.stickerUpload.card'));
    actions.prepend(input, upload);
  }

  input.addEventListener('change', async () => {
    const file = input.files?.[0];
    input.value = '';
    const key = uploadPage;
    if (!file || !active(key)) return;
    upload.disabled = true;
    try {
      if (!client?.personal) { await attach(file, key, api.signal); return; }
      const image = await editCreatorImage({ file, signal: api.signal, trigger: upload, allowLibrary: true, maxInputBytes: STUDIO_IMAGE_INPUT_BYTES });
      if (!image || !active(key)) return;
      if (image.destination === 'library') {
        upload.disabled = false;
        upload.focus({ preventScroll: true });
        await open(false, key, image.file);
      }
      else await attach(image.file, key, api.signal);
    } catch (error) { if (!api.signal?.aborted) api.reportError(error); }
    finally {
      upload.disabled = false;
      if (active(key) && document.activeElement === document.body) upload.focus({ preventScroll: true });
    }
  });

  if (api.canUploadDesignMedia || target === 'insert' || target === 'decor') addUpload();
  if (api.openStickerLibraryUpload) actions.append(makeButton('catalog', t('cardStudio.stickerUpload.library'), 'plus', api.openStickerLibraryUpload));
  void api.creatorLibrary?.then(result => {
    if (!result || api.signal?.aborted) return;
    client = result;
    if (client.personal) {
      addUpload();
      actions.append(makeButton('mine', t('creator.mine'), 'user', () => open(false)));
    } else if (client.join) {
      const link = html('a', 'cs-button', html('span', '', t('creator.surface.join')));
      link.href = '/studio/creator';
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.dataset.stickerAction = 'join';
      actions.hidden = false;
      actions.append(link);
    }
    if (client.community) actions.append(makeButton('community', t('creator.shared'), 'heart', () => open(true)));
  }).catch(() => { /* The default sticker catalog remains available. */ });
  return actions;
}

function stickerPicker(api, target, onPick, selected, catalogTopics = api.catalogTopics) {
  if (catalogTopics instanceof Promise) {
    const node = html('div', 'cs-section--sticker-picker', t('editor.loading'));
    node.setAttribute('role', 'status');
    node.setAttribute('aria-busy', 'true');
    let picker;
    catalogTopics.then(topics => {
      if (api.signal.aborted || !node.isConnected) return;
      picker = stickerPicker(api, target, onPick, selected, topics);
      node.replaceWith(picker.node);
    });
    return { node, update: () => picker?.update() };
  }
  const actions = pickerActions(api, target, onPick);
  const available = api.catalogStickers
    ? api.catalogStickers.filter(item => item.placements.includes(target)).map(item => ({
      id: item.id, ref: item.definition.ref ?? item.id, name: item.name[currentLocale()],
      themes: item.topics, motion: item.definition.animated,
    }))
    : STICKERS.filter(item => !item.placements || item.placements.includes(target))
      .map(item => ({ ...item, ref: item.id, name: t('cardStudio.sticker.' + item.id) }));
  const topicNames = catalogTopics ? new Map(catalogTopics.map(item => [item.id, item.name[currentLocale()]])) : null;
  const themes = (api.catalogStickers ? [...new Set(available.flatMap(item => item.themes))] : STICKER_THEMES)
    .filter(theme => !topicNames || topicNames.has(theme));
  const order = ['cutout-tet-2027', 'geometry', 'media-frames', 'animated'].filter(theme => theme === 'animated' || themes.includes(theme));
  const topics = new Map([...new Set([...order, ...themes])].map(theme =>
    [theme, available.filter(item => theme === 'animated' ? item.motion : item.themes.includes(theme))])
    .filter(([, stickers]) => stickers.length));
  const filters = ['browse', 'all', ...topics.keys()];
  const themeName = theme => theme === 'browse' ? t('cardStudio.sticker.categories')
    : topicNames?.get(theme) ?? t(`cardStudio.theme.${theme}`);
  const byId = new Map(available.map(item => [item.id, item]));
  const recentStickers = () => recentStickerIds(api.state).map(id => byId.get(id)).filter(Boolean);
  let theme = filters.includes(api.state.stickerTheme) || api.state.stickerTheme === 'recent' ? api.state.stickerTheme : 'browse';
  let lastTopic = theme;
  const grid = html('div', 'cs-sticker-grid');
  const categories = html('div', 'cs-sticker-categories');
  const recentGrid = html('div', 'cs-sticker-recent__grid');
  const search = createTextControl({ type: 'search', class: 'cs-input cs-sticker-search__input' });
  search.placeholder = t('cardStudio.sticker.search');
  search.setAttribute('aria-label', t('cardStudio.sticker.search'));
  search.value = api.state.stickerQuery ?? '';
  search.addEventListener('input', () => {
    api.state.stickerQuery = search.value;
    renderGrid();
  });
  const themeChoice = selectControl({ label: t('cardStudio.sticker.theme'),
    options: filters.map(value => [value, themeName(value)]),
    value: theme,
    onChange: setTheme });
  const back = iconButton('back', t('cardStudio.sticker.backToCategories'), () => {
    search.value = api.state.stickerQuery = '';
    setTheme('browse');
    const previous = [...categories.children].find(node => node.dataset.stickerCategory === lastTopic);
    const shelfLink = lastTopic === 'all' ? allTopics : lastTopic === 'recent' && !allRecent.hidden ? allRecent : null;
    (previous ?? shelfLink ?? search).focus();
  });
  const heading = key => html('h3', 'cs-sticker-shelf__title', t(key));
  const recentTitle = heading('cardStudio.sticker.recent');
  const toolbar = html('div', 'cs-sticker-results', back, themeChoice, recentTitle);
  const openView = view => {
    setTheme(view);
    back.focus();
  };
  const allTopics = button(t('cardStudio.theme.all'), () => openView('all'), { className: 'cs-sticker-shelf__link' });
  const allRecent = button(t('cardStudio.sticker.recentAll'), () => openView('recent'), { className: 'cs-sticker-shelf__link' });
  const recent = html('div', 'cs-sticker-shelf',
    html('div', 'cs-sticker-shelf__header', heading('cardStudio.sticker.recent'), allRecent), recentGrid);
  const browse = html('div', 'cs-sticker-shelf',
    html('div', 'cs-sticker-shelf__header', heading('cardStudio.sticker.categories'), allTopics), categories);
  const empty = html('p', 'cs-panel__note cs-sticker-empty', t('cardStudio.sticker.noResult'));
  function setTheme(view) {
    if (view !== 'browse') lastTopic = view;
    theme = api.state.stickerTheme = view;
    themeChoice.value = view;
    renderGrid();
  }
  function pick({ id, ref, name }) {
    const before = api.document();
    onPick(ref);
    if (before !== api.document() || selected?.() === ref) {
      const next = [id, ...recentStickerIds(api.state).filter(item => item !== id)].slice(0, recentStickerLimit);
      api.state.recentStickerIds = next;
      try { globalThis.localStorage.setItem(recentStickerKey, JSON.stringify(next)); }
      catch { /* Studio vẫn giữ danh sách trong phiên này. */ }
      if (!browse.hidden) renderRecent();
    }
    api.planNudge?.('sticker', id, name);
  }
  function renderRecent() {
    const stickers = recentStickers();
    const active = recentGrid.contains(document.activeElement) ? document.activeElement.dataset.recentSticker : null;
    recent.hidden = stickers.length === 0;
    allRecent.hidden = stickers.length <= recentStickerPreviewCount;
    recentGrid.replaceChildren(...stickers.slice(0, recentStickerPreviewCount).map(item => {
      const tile = createButton({ class: 'cs-sticker-recent__item', title: item.name, 'aria-label': item.name,
        'data-recent-sticker': item.id, 'data-sticker-ref': item.ref }, renderSticker(item.ref, { animate: false }));
      if (selected) tile.setAttribute('aria-pressed', String(selected() === item.ref));
      tile.addEventListener('click', () => pick(item));
      if (active === item.id) queueMicrotask(() => { if (tile.isConnected) tile.focus({ preventScroll: true }); });
      return tile;
    }));
  }
  function renderGrid() {
    const query = searchable(search.value.trim());
    const browsing = theme === 'browse' && !query;
    toolbar.hidden = theme === 'browse';
    themeChoice.hidden = theme === 'recent';
    recentTitle.hidden = theme !== 'recent';
    browse.hidden = !browsing || !available.length;
    recent.hidden = true;
    grid.hidden = browsing && available.length > 0;
    if (browsing && available.length) {
      renderRecent();
      if (!categories.childElementCount) categories.append(...[...topics].map(([id, items]) => {
        const cover = items.find(item => item.id === stickerCategoryCovers[id]) ?? items[0];
        const preview = html('span', 'cs-sticker-category__preview',
          renderSticker(cover.ref, { animate: false, framePlaceholder: id === 'media-frames' }));
        const tile = createButton({ class: 'cs-sticker-category', 'data-sticker-category': id },
          preview, html('span', 'cs-sticker-category__name', themeName(id)));
        tile.addEventListener('click', () => openView(id));
        return tile;
      }));
      grid.replaceChildren();
      empty.hidden = true;
      return;
    }
    const stickers = (theme === 'recent' ? recentStickers() : topics.get(theme) ?? available)
      .filter(item => !query || searchable(item.name).includes(query) || item.id.includes(query) ||
        item.themes.some(theme => searchable(themeName(theme)).includes(query)));
    empty.hidden = stickers.length > 0;
    const selectedId = selected?.();
    grid.replaceChildren(...stickers.map(sticker => {
      const { ref, id, name } = sticker;
      const node = html('button', 'cs-sticker-tile', renderSticker(ref), html('span', 'cs-sticker-tile__name', name));
      node.type = 'button';
      node.dataset.sticker = id;
      node.dataset.stickerRef = ref;
      if (selected) node.setAttribute('aria-pressed', String(selectedId === ref));
      node.title = name;
      if (api.planLocked('sticker', id)) {
        node.classList.add('is-plan-locked');
        node.append(planBadge());
      }
      node.addEventListener('click', () => pick(sticker));
      return node;
    }));
  }
  renderGrid();
  const node = section(null, actions, html('div', 'cs-sticker-picker__toolbar',
    html('div', 'cs-sticker-search', icon('search', 17), search)),
    api.cardPlan()?.settings.lockedStickers.length ? planNote(api, 'cardStudio.plan.stickersNote') : null,
    toolbar, recent, browse, grid, empty);
  node.classList.add('cs-section--sticker-picker');
  return { node, update() {
    if (!selected) return;
    const id = selected();
    for (const list of [grid, recentGrid]) {
      list.querySelector('[aria-pressed="true"]')?.setAttribute('aria-pressed', 'false');
      if (id) list.querySelector(`[data-sticker-ref="${CSS.escape(id)}"]`)?.setAttribute('aria-pressed', 'true');
    }
  } };
}

function stickerLibrary(api, set, target, onPick = (id, assetId) => api.addSticker(id, target, assetId)) {
  return [stickerPicker(api, target, onPick).node,
    target === 'envelope' ? section(t('cardStudio.envelope.stickers'), stickerList(api, set, 'envelope')) : null];
}

export function enclosedStickerName(api, items, key, keys) {
  return t('cardStudio.packet.stickerNumber', { name: stickerName(api, items[key].stickerId), number: keys.indexOf(key) + 1 });
}

function enclosedStickerList(api) {
  const list = html('div', 'cs-enclosed-sticker-list');
  list.setAttribute('role', 'group');
  list.setAttribute('aria-label', t('cardStudio.packet.sticker'));
  let previous;
  return { node: list, update({ items }) {
    const keys = enclosedStickerKeys(items);
    list.hidden = keys.length < 2;
    // Giữ nguyên nút đang focus khi chuyển lựa chọn hoặc sửa ghi chú. Hình thu nhỏ luôn
    // đủ rõ để chọn lại cả sticker đã chỉnh về trong suốt.
    const signature = JSON.stringify(keys.map(key => {
      const { stickerId, assetId, tint, flipX } = items[key];
      return [key, stickerId, assetId, tint, flipX];
    }));
    if (signature !== previous) {
      previous = signature;
      const focused = list.contains(document.activeElement);
      list.replaceChildren(...(list.hidden ? [] : keys.map(key => {
        const item = items[key];
        const name = enclosedStickerName(api, items, key, keys);
        const art = renderSticker(item.stickerId, { ...item, opacity: 100, animate: false }, api.assetUrl);
        const choice = createButton({ class: 'cs-enclosed-sticker-choice', 'data-enclosed-sticker-key': key,
          title: name, 'aria-label': name }, art);
        choice.addEventListener('click', () => api.selectEnclosedSticker(key));
        return choice;
      })));
      if (focused) [...list.children].find(node => node.dataset.enclosedStickerKey === api.enclosedStickerKey())?.focus({ preventScroll: true });
    }
    const active = api.enclosedStickerKey();
    for (const node of list.children) node.setAttribute('aria-pressed', String(node.dataset.enclosedStickerKey === active));
  } };
}

function stickersPanel(api, set) {
  const selected = design => design.items[api.enclosedStickerKey()];
  const change = field => value => {
    const key = api.enclosedStickerKey();
    if (key) api.patchItem(key, { [field]: value }, { merge: key + '.' + field });
  };
  const setting = control => set.add({ node: control.node, update(design) {
    control.update(design);
    control.node.hidden = !selected(design);
  } });
  const choices = enclosedStickerList(api);
  const current = html('div', 'cs-enclosed-sticker');
  current.tabIndex = -1;
  const add = (id, assetId) => {
    const before = api.enclosedStickerKey();
    api.addEnclosedSticker(id, assetId);
    if (before === api.enclosedStickerKey() || !current.isConnected) return;
    // Thư viện nằm dưới các công cụ. Đưa hình vừa thêm vào tầm nhìn, giữ bộ lọc và ô tìm kiếm.
    const panel = current.closest('.cs-panel__body');
    if (panel) panel.scrollTop = 0;
    const active = choices.node.querySelector('[aria-pressed="true"]') ?? current;
    active.focus({ preventScroll: true });
    active.scrollIntoView({ block: 'nearest' });
  };
  const remove = iconButton('trash', t('cardStudio.packet.remove'), () => {
    const key = api.enclosedStickerKey();
    if (key) api.setItem(key, null);
  });
  let previous;
  const placement = html('div', 'cs-button-row cs-sticker-placement',
    button(t('cardStudio.sticker.toDecor'), () => api.attachDecoration(true)),
    button(t('cardStudio.sticker.toOutside'), () => api.attachDecoration(false)));
  return [section(t('cardStudio.packet.sticker'),
    set.add(choices),
    set.add({ node: current, update(design) {
      const key = api.enclosedStickerKey();
      const item = design.items[key];
      const id = item?.stickerId;
      if (id === UPLOADED_STICKER) current.style.setProperty('--item-angle', itemRotation(design.items, key) + 'deg');
      else current.style.removeProperty('--item-angle');
      const signature = JSON.stringify([key, id, item?.assetId, item?.tint, item?.opacity, item?.animate, item?.flipX]);
      if (signature === previous) return;
      previous = signature;
      current.replaceChildren(...(id ? [renderSticker(id, item, api.assetUrl), html('span', '', stickerName(api, id)), remove].filter(Boolean)
        : [html('span', '', t('cardStudio.packet.noSticker'))]));
    } }),
    setting(transparencySlider(design => selected(design)?.opacity, change('opacity'))),
    setting(stickerTintControl(design => selected(design)?.tint, change('tint'))),
    setting(slider({ label: t('cardStudio.packet.stickerSize'),
      min: STICKER_ITEM_LIMITS.minSize, max: STICKER_ITEM_LIMITS.maxSize,
      read: design => selected(design)?.size ?? 100, format: size => size + '%', write: change('size') })),
    setting(textInput({ label: t('cardStudio.packet.stickerNote'),
      max: STICKER_ITEM_LIMITS.note, multiline: true, read: design => selected(design)?.note ?? '', write: change('note') })),
    set.add({ node: placement, update(design) {
      const item = selected(design);
      placement.hidden = !item || !supportsPlacement(item.stickerId, 'envelope', api.catalogStickers);
    } }),
    setting(toggle({ label: t('cardStudio.sticker.animate'), read: design => {
      const item = selected(design);
      return item?.animate ?? Boolean(stickerById(item?.stickerId)?.motion);
    }, write: change('animate') })),
    setting(toggle({ label: t('cardStudio.sticker.flipX'),
      read: design => selected(design)?.flipX ?? false, write: change('flipX') }))),
    set.add(stickerPicker(api, 'insert', add, () => selected(api.design())?.stickerId))];
}

export { decorPanel, stickerLibrary, stickersPanel, stickerTintControl, loopControl, printPhotoControl, framePhotoControl };
