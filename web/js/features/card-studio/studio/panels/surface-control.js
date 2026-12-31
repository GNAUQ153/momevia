import { animationUpload } from '../media/effect-upload.js';
import { playEffectFrames } from '../../render/effect-frames.js';
import { t } from '../../../../core/i18n.js';
import { icon } from '../icons.js';
import { clearBackgroundImageEffect, clearSurfaceImage } from '../../../../shared/card-studio/model.js';
import { editCreatorImage, STUDIO_IMAGE_INPUT_BYTES } from '../../../creator/image-editor.js';
import { html } from '../../render/paint.js';
import { button, choices, slider } from '../controls.js';

const copy = key => t('creator.surface.' + key);

export function downloadFile(file) {
  const url = URL.createObjectURL(file);
  const link = html('a');
  link.href = url;
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function assetDownload(api, read, { saveImage = false } = {}) {
  let node;
  let enabled = false;
  if (api.exportAsset && api.creatorLibrary) {
    const act = async (save, control) => {
      const id = read(api.design());
      const page = api.pageKey();
      const current = () => node.isConnected && !api.signal.aborted && api.pageKey() === page && read(api.design()) === id;
      if (!id || !current()) return;
      control.disabled = true;
      try {
        const exported = await api.exportAsset(id, current);
        if (!exported) return;
        const { file, playback } = exported;
        if (save) {
          const [{ openLibrary }, client] = await Promise.all([import('../../../creator/library.js'), api.creatorLibrary]);
          if (current()) openLibrary({ api: client, signal: api.signal, file, animated: Boolean(playback), playback });
        } else downloadFile(file);
      } catch (error) { if (current()) api.reportError(error); }
      finally { control.disabled = false; }
    };
    const download = button(t('creator.download'), () => act(false, download), { icon: icon('download', 16) });
    const save = saveImage ? button(t('creator.saveToLibrary'), () => act(true, save), { icon: icon('save', 16) }) : null;
    const share = (sale, label) => {
      const control = button(t(label), () => {
        const id = read(api.design());
        if (id) api.resourceIntent(control, { sale, preview: api.assetUrl(id) });
      });
      return control;
    };
    node = save ? html('div', 'cs-creator-row', download, save,
      api.resourceIntent ? share(false, 'creator.shareFreeAsset') : null,
      api.resourceIntent ? share(true, 'creator.sellInBundle') : null) : download;
    node.hidden = true;
    void api.creatorLibrary.then(client => {
      if (!api.signal.aborted && client?.personal) {
        enabled = true;
        node.hidden = !read(api.design());
      }
    });
  }
  return { node, update(design) { if (node) node.hidden = !enabled || !read(design); } };
}

function creatorOnly(api, node, enable) {
  node.hidden = true;
  if (!api.creatorLibrary) return node;
  void api.creatorLibrary.then(client => {
    if (!client?.personal || api.signal.aborted) return;
    enable?.(client);
    node.hidden = false;
  });
  return node;
}

// All selections are bound to the exact panel and page that started the action.
function uploadAction(api, host, title, apply) {
  let pending = false;
  return async (file, signal = api.signal) => {
    if (pending || !host.isConnected || signal.aborted) return;
    pending = true;
    const page = api.pageKey();
    const current = () => !signal.aborted && !api.signal.aborted && host.isConnected && api.pageKey() === page;
    try {
      const result = await editCreatorImage({ file, title, signal, maxInputBytes: STUDIO_IMAGE_INPUT_BYTES });
      if (result && current()) await apply(result.file, current);
    } catch (error) {
      if (current()) api.reportError(error);
    } finally { pending = false; }
  };
}

export function editUploadedSticker(api, model, target) {
  const row = html('div', 'cs-creator-row');
  const readAsset = design => {
    const items = target === 'card' ? design.card.elements : design.envelope.stickers;
    return items.find(item => item.id === model.id)?.props.assetId;
  };
  const read = () => readAsset(api.design());
  const download = assetDownload(api, readAsset, { saveImage: true });
  const edit = uploadAction(api, row, copy('adjust'), async (file, current) => {
    const previous = read();
    if (!previous) return;
    const id = await api.uploadPhoto(file);
    if (current() && previous === read()) api.replaceSticker(model.id, previous, id);
  });
  row.append(button(copy('adjust'), async () => {
    const previous = read();
    if (!previous) return;
    try {
      const key = api.pageKey();
      const current = () => row.isConnected && previous === read() && api.pageKey() === key;
      const exported = await api.exportAsset?.(previous, current);
      if (exported && current()) await edit(exported.file);
    } catch (error) {
      if (!api.signal.aborted) api.reportError(error);
    }
  }, { icon: icon('sliders', 16) }),
  button(copy('replace'), () => edit(), { icon: icon('upload', 16) }), download.node);
  return creatorOnly(api, row);
}

export function creatorEnclosures(api) {
  if (!api.creatorLibrary) return null;
  const row = html('div', 'cs-creator-row');
  const attach = uploadAction(api, row, copy('item'), async (file, current) => {
    await api.attachItem('photo', file);
    if (current() && api.design().items.photo) api.showTab('photo');
  });
  row.append(button(copy('item'), () => attach(), { icon: icon('upload', 17) }),
    button(copy('sticker'), () => api.showTab('stickers'), { icon: icon('heart', 16) }));
  return creatorOnly(api, row);
}

// open: mọi người gửi đều tải được ảnh riêng lên bề mặt này (lót phong thư); không thì chỉ creator.
// Nút "Thư viện của tôi" và tải ảnh về vẫn chỉ dành cho creator.
export function surfaceControl(api, set, target, { open = false, openFor } = {}) {
  if (!api.creatorLibrary && !open && !openFor && !api.design?.()?.[target]?.assetId) return null;
  const isEffect = target === 'backgroundEffect';
  const title = copy(target);
  const control = html('div', 'cs-creator-surface');
  control.dataset.creatorSurface = target;
  const read = design => design[target] || {};
  const setValue = key => value => api.editSurface(target, surface => {
    if (surface.assetId) surface[key] = value;
  }, { merge: 'surface.' + api.pageId() + '.' + target + '.' + key });
  const change = (id, frameDelays, frameSpeed) => api.editSurface(target, surface => {
    if (isEffect) clearBackgroundImageEffect(surface);
    else clearSurfaceImage(surface);
    if (id) surface.assetId = id;
    if (frameDelays) surface.frameDelays = frameDelays;
    if (frameSpeed && frameSpeed !== 1) surface.frameSpeed = frameSpeed;
  });
  const upload = uploadAction(api, control, title, async (file, current) => {
    const previous = read(api.design()).assetId;
    const id = await api.uploadPhoto(file);
    if (current() && read(api.design()).assetId === previous) change(id);
  });
  const picker = button(copy('add'), () => upload(), { icon: icon('upload', 17) });
  const mine = button(copy('library'), async () => {
    const key = api.pageKey();
    const { openLibrary } = await import('../../../creator/library.js');
    if (!control.isConnected || key !== api.pageKey()) return;
    openLibrary({ api: await api.creatorLibrary, signal: api.signal, includeEffects: isEffect, async onPick(asset, signal) {
      const response = await fetch('/api/designs/creator/assets/' + encodeURIComponent(asset.id), { signal });
      if (!response.ok) throw new Error(t('errors.unavailable'));
      const file = new File([await response.blob()], 'image.png', { type: 'image/png' });
      if (!control.isConnected || key !== api.pageKey()) throw new Error(t('creator.moved'));
      if (isEffect && asset.kind === 'effect') {
        const previous = read(api.design()).assetId;
        const id = await api.uploadPhoto(file);
        if (!signal.aborted && control.isConnected && key === api.pageKey() && read(api.design()).assetId === previous)
          change(id, asset.frameDelays, asset.frameSpeed);
      } else await upload(file, signal);
    } });
  }, { icon: icon('photos', 17) });
  const preview = html('img', 'cs-creator-sample');
  preview.alt = title;
  const remove = button(copy('remove'), () => change(null), { icon: icon('trash', 16) });
  const animated = isEffect ? animationUpload(api, control, change) : null;
  const fields = [];
  function range(key, name, min, max, fallback, scale = 1) {
    fields.push(slider({ label: copy(name), min, max, read: design => Math.round((read(design)[key] ?? fallback) * scale),
      write: value => setValue(key)(value / scale), format: value => value + (key === 'imageSize' ? ' px' : '%') }));
  }
  if (isEffect) {
    fields.push(choices({ label: copy('motion'), options: ['fall','float','spin'].map(key => [key, copy(key)]),
      columns: 3, read: design => read(design).motion || 'fall', write: setValue('motion') }));
    range('imageSize', 'size', 12, 96, 36);
  } else {
    range('imageOpacity', 'opacity', 0, 100, 100);
    range('imageZoom', 'zoom', 100, 300, 1, 100);
    range('focusX', 'x', 0, 100, .5, 100);
    range('focusY', 'y', 0, 100, .5, 100);
  }
  const speed = isEffect ? slider({
    label: copy('frameSpeed'), min: 50, max: 200, step: 10,
    read: design => Math.round((read(design).frameSpeed ?? 1) * 100),
    write: value => setValue('frameSpeed')(value / 100),
    format: value => value / 100 + '×',
  }) : null;
  const download = assetDownload(api, design => read(design).assetId, { saveImage: true });
  const options = html('div', 'cs-creator-settings', html('div', 'cs-creator-row', preview, remove, download.node), ...fields.map(field => field.node));
  if (speed) options.append(speed.node);
  const buttons = html('div', 'cs-creator-row', picker, mine);
  buttons.hidden = !open;
  mine.hidden = open;
  let enabled = open;
  control.hidden = !open;
  void api.creatorLibrary?.then(client => {
    if (!client?.personal || api.signal.aborted) return;
    enabled = true;
    buttons.hidden = control.hidden = mine.hidden = false;
    if (animated) animated.node.hidden = false;
  });
  control.append(html('strong', 'cs-field__label', title));
  if (animated) control.append(animated.node);
  control.append(buttons, options);
  let animationKey;
  let previous;
  set.add({ node: control, update(design) {
    const id = read(design).assetId;
    download.update(design);
    const allowed = Boolean(openFor?.(design));
    if (openFor) {
      buttons.hidden = !allowed && !enabled;
      control.hidden = !id && !allowed && !enabled;
      if (control.hidden) delete control.dataset.creatorSurface;
      else control.dataset.creatorSurface = target;
    } else control.hidden = !id && !enabled;
    options.hidden = !id;
    if (id !== previous) {
      picker.querySelector('span').textContent = copy(id ? 'replace' : 'add');
      if (id) preview.src = api.assetUrl(id);
      else preview.removeAttribute('src');
      previous = id;
    }
    if (animated) {
      const { frameDelays, frameSpeed } = read(design);
      const key = [id, frameDelays, frameSpeed].join(':');
      if (animationKey !== key) {
        animationKey = key;
        animated.update(Boolean(frameDelays));
        remove.querySelector('span').textContent = copy(frameDelays ? 'removeAnimation' : 'remove');
        playEffectFrames(preview, frameDelays, frameSpeed);
        speed.node.hidden = !frameDelays;
      }
      if (frameDelays) speed.update(design);
    }
    if (id) for (const field of fields) field.update(design);
  } });
  return control;
}
