import { currentLocale, onLocaleChange } from '../../core/i18n.js';
import { escapeHtml as e } from '../../shared/locale.js';
import { icon } from '../../ui/icons.js';
import { creatorCopy as c } from './copy.js';
import { CREATOR_IMAGE_BYTES, CREATOR_IMAGE_TYPES, editCreatorImage } from './image-editor.js';
import { openCreatorIntent } from './publication.js';
import { bindEffectPreview, effectThumb } from './effect-preview.js';

const assetsPath = '/designs/creator/assets';
const imageTypes = CREATOR_IMAGE_TYPES.split(',');

function validFile(file, source, animated = false) {
  return file instanceof Blob && file.size > 0 && file.size <= CREATOR_IMAGE_BYTES &&
    (animated ? ['image/gif', 'image/webp'].includes(file.type)
      : source === 'ink' ? file.type === 'image/png' : imageTypes.includes(file.type));
}

function readImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener('load', () => resolve(reader.result), { once: true });
    reader.addEventListener('error', () => reject(reader.error), { once: true });
    reader.readAsDataURL(file);
  });
}

function stickerCard(asset, index, { picker, busy }) {
  const source = asset.kind === 'effect' ? 'libraryEffect' : asset.source === 'ink' ? 'libraryInk' : 'libraryUpload';
  const path = `/api${assetsPath}/${encodeURIComponent(asset.id)}`;
  const text = (vi, en) => currentLocale() === 'en' ? en : vi;
  const shared = asset.submission;
  const disabled = busy ? ' disabled' : '';
  return `<article class="creator-sticker">
    <div class="creator-sticker__art">${asset.canUse !== false ? effectThumb(asset.kind === 'effect' ? asset : null,
      `<img src="${e(path)}" alt="" loading="lazy" decoding="async" draggable="false">`) : ''}</div>
    <div class="creator-sticker__body">
      <h3>${e(asset.name)}</h3>
      <p class="creator-help">${c(source)}${asset.collection ? ` · ${e(asset.collection)}` : ''}</p>
      <div class="creator-actions">
        ${picker && asset.canUse !== false ? `<button class="btn btn--dark" type="button" data-library="pick" data-index="${index}" aria-label="${e(`${c('libraryPick')} · ${asset.name}`)}"${disabled}>${c('libraryPick')}</button>` : ''}
        ${asset.canDownload ? `<a class="btn btn--outline" href="${e(path)}/download" download>${c('downloadAsset')}</a>`
          : asset.downloadReason ? `<span class="creator-help">${c('downloadRestricted')}</span>` : ''}
        <button type="button" class="btn btn--outline" data-library="rename" data-index="${index}"${disabled}>${c('libraryRename')}</button>
        ${asset.canUse === false || asset.kind === 'effect' ? '' : shared?.status === 'pending' && asset.share ? `<span role="status">${c('pending')}</span>`
          : `<button type="button" class="btn btn--outline" data-library="share" data-index="${index}"${disabled}>${asset.share && shared?.published ? text('Ngừng chia sẻ','Stop sharing') : c('shareFreeAsset')}</button>`}
        ${asset.canUse !== false && asset.kind !== 'effect' ? `<button type="button" class="btn btn--outline" data-library="sell" data-index="${index}"${disabled}>${c('sellInBundle')}</button>` : ''}
        ${shared?.reason ? `<p>${e(shared.reason)}</p>` : ''}
        ${['pending','approved'].includes(shared?.status) ? '' : `<button class="btn btn--outline" type="button" data-library="archive" data-index="${index}" aria-label="${e(`${c('libraryArchive')} · ${asset.name}`)}"${disabled}>${icon('inbox', 16)} ${c('libraryArchive')}</button>`}
      </div>
    </div>
  </article>`;
}

export function openSharedStickers({ signal, onPick }) {
  if (signal.aborted) return;
  const dialog = document.createElement('dialog');
  dialog.className = 'creator-page creator-library';
  const vi = currentLocale() === 'vi';
  const life = new AbortController();
  const request = AbortSignal.any([signal, life.signal]);
  dialog.setAttribute('aria-labelledby', 'shared-sticker-title');
  dialog.innerHTML = `<div class="creator-library__content">
    <header class="creator-library__header"><h2 id="shared-sticker-title">${vi ? 'Sticker cộng đồng' : 'Community stickers'}</h2>
      <button class="btn btn--outline" type="button" data-close>${c('dialogClose')}</button></header>
    <p>${vi ? 'Chỉ dùng trong thiệp cá nhân.' : 'For personal cards only.'}</p>
    <p role="status"></p><div class="creator-sticker-grid"></div></div>`;
  const status = dialog.querySelector('[role=status]');
  const grid = dialog.querySelector('.creator-sticker-grid');
  const close = dialog.querySelector('[data-close]');
  let busy = false;
  async function load() {
    status.textContent = c('libraryLoading');
    try {
      const response = await fetch('/api/designs/community/stickers', { signal: request });
      if (!response.ok) throw new Error();
      const { stickers } = await response.json();
      status.textContent = stickers.length ? '' : c('libraryEmpty');
      grid.innerHTML = stickers.map(row => `<button class="creator-sticker" data-share-id="${e(row.id)}">
        <span class="creator-sticker__art"><img loading="lazy" alt="" src="/api/designs/community/stickers/${e(row.id)}"></span>
        <span>${e(row.name)} · @${e(row.author.handle)}</span></button>`).join('');
    } catch {
      status.textContent = c('libraryError');
      grid.innerHTML = `<button class="btn btn--outline" data-retry>${c('retry')}</button>`;
    }
  }
  dialog.addEventListener('click', async event => {
    if (busy) return;
    if (event.target === close || event.target === dialog) return dialog.close();
    if (event.target.closest('[data-retry]')) return load();
    const id = event.target.closest('[data-share-id]')?.dataset.shareId;
    if (!id) return;
    close.disabled = busy = true;
    try { await onPick({ id }, request); dialog.close(); }
    catch { status.textContent = c('libraryPickError'); }
    finally { close.disabled = busy = false; }
  });
  dialog.addEventListener('cancel', event => { if (busy) event.preventDefault(); });
  signal.addEventListener('abort', () => dialog.close(), { once: true, signal: life.signal });
  dialog.addEventListener('close', () => { life.abort(); dialog.remove(); }, { once: true });
  document.body.append(dialog);
  dialog.showModal();
  void load();
}

export function openLibrary({ api, signal, onPick, ink, file: initialFile, animated = false, playback, includeEffects = !onPick }) {
  if (signal?.aborted) return () => {};
  const lifetime = new AbortController();
  const trigger = document.activeElement;
  const dialog = document.createElement('dialog');
  dialog.className = 'creator-page creator-library';
  dialog.setAttribute('aria-labelledby', 'creator-library-title');
  const current = () => dialog.open && !lifetime.signal.aborted;
  bindEffectPreview(dialog, lifetime.signal);
  let assets;
  let loading = false;
  let busy = false;
  let feedback = '';
  let success = false;
  let search = '';
  let filter = '';
  let name = '';
  let collection = '';
  let pendingArchive;
  let editing;
  let page = 0;
  const pageSize = 12;
  let file;
  let preview;
  let source = 'upload';
  let mode = animated ? 'effect' : 'image';

  function setFile(next, nextSource) {
    if (preview) URL.revokeObjectURL(preview);
    file = next;
    source = nextSource;
    preview = next ? URL.createObjectURL(next) : undefined;
  }

  function renderList() {
    const list = dialog.querySelector('[data-library-list]');
    const query = search.trim().toLocaleLowerCase(currentLocale());
    const results = assets?.flatMap((asset, index) => {
      const text = `${asset.name} ${asset.collection || ''}`.toLocaleLowerCase(currentLocale());
      const show = includeEffects || asset.kind !== 'effect';
      const matches = !filter || (filter === 'effect' ? asset.kind === 'effect' : asset.kind !== 'effect' && asset.source === filter);
      return show && matches && text.includes(query) ? [{ asset, index }] : [];
    });
    const pages = Math.max(1, Math.ceil((results?.length ?? 0) / pageSize));
    page = Math.min(page, pages - 1);
    const cards = results?.slice(page * pageSize, (page + 1) * pageSize)
      .map(({ asset, index }) => stickerCard(asset, index, { picker: Boolean(onPick), busy: busy || Boolean(pendingArchive || editing) }));
    list.innerHTML = loading ? `<p role="status">${c('libraryLoading')}</p>` : !results ? '' : results.length
      ? `<div class="creator-sticker-grid">${cards.join('')}</div>${pages > 1 ? `<div class="creator-actions">
        <button class="btn btn--outline" type="button" data-library="previous"${page === 0 ? ' disabled' : ''}>${c('communityPrevious')}</button>
        <span role="status">${page + 1} / ${pages}</span>
        <button class="btn btn--outline" type="button" data-library="next"${page + 1 >= pages ? ' disabled' : ''}>${c('communityNext')}</button>
        </div>` : ''}` : `<p>${c(assets.length ? 'libraryNoResults' : 'libraryEmpty')}</p>`;
  }

  function render({ focusFeedback = false } = {}) {
    if (!current()) return;
    const active = dialog.contains(document.activeElement) ? document.activeElement : null;
    dialog.innerHTML = `<div class="creator-library__content">
      <header class="creator-library__header">
        <div><h2 id="creator-library-title">${c('libraryTitle')}</h2><p>${c('libraryLead')}</p></div>
        <button type="button" class="btn btn--outline" data-library="close" aria-label="${c('dialogClose')}"${busy ? ' disabled' : ''}>${icon('close', 20)}</button>
      </header>
      ${feedback ? `<p class="creator-feedback" data-tone="${success ? 'success' : 'error'}" role="${success ? 'status' : 'alert'}" tabindex="-1">${c(feedback)}</p>` : ''}
      ${pendingArchive ? `<section class="creator-notice" aria-labelledby="creator-library-archive-title">
        <h3 id="creator-library-archive-title">${c('libraryArchiveTitle')}</h3>
        <p><strong>${e(pendingArchive.name)}</strong></p>
        <p>${c('libraryArchiveNote')}</p>
        <div class="creator-actions">
          <button type="button" class="btn btn--outline" data-library="cancelArchive">${c('cancel')}</button>
          <button type="button" class="btn btn--dark" data-library="confirmArchive">${c('libraryArchive')}</button>
        </div>
      </section>` : ''}
      ${editing ? `<form class="creator-panel creator-fields" data-library-metadata>
        <div class="creator-field"><label for="creator-rename-name">${c('libraryName')}</label><input id="creator-rename-name" name="rename" value="${e(editing.name)}" required maxlength="80"></div>
        <div class="creator-field"><label for="creator-rename-collection">${c('workCollection')}</label><input id="creator-rename-collection" name="renameCollection" value="${e(editing.collection)}" maxlength="60"></div>
        <div class="creator-actions"><button type="submit" class="btn btn--dark"${busy ? ' disabled' : ''}>${c('save')}</button>
        <button type="button" class="btn btn--outline" data-library="cancelRename"${busy ? ' disabled' : ''}>${c('cancel')}</button></div>
      </form>` : ''}
      <form class="creator-panel" data-library-form>
        <fieldset class="creator-fields"${busy || loading || pendingArchive ? ' disabled' : ''}>
          <legend>${c('libraryAdd')}</legend>
          <div class="creator-library__fields">
            <div class="creator-field"><label for="creator-library-name">${c('libraryName')}</label><input id="creator-library-name" name="name" required maxlength="80" value="${e(name)}"></div>
            <div class="creator-field"><label for="creator-library-collection">${c('workCollection')}</label><input id="creator-library-collection" name="collection" maxlength="60" value="${e(collection)}"></div>
          </div>
          ${includeEffects && !ink ? `<label class="creator-field">${c('exploreKind')}
            <select name="mode"><option value="image">${c('libraryImage')}</option>
            <option value="effect"${mode === 'effect' ? ' selected' : ''}>${c('libraryEffect')}</option></select>
          </label>` : ''}
          <div class="creator-library__fields">
            <div class="creator-field"><label for="creator-library-file">${c('libraryFile')}</label><input type="file" accept="${mode === 'effect' ? 'image/gif,image/webp' : CREATOR_IMAGE_TYPES}" id="creator-library-file" name="file" aria-describedby="creator-library-file-help"><span class="creator-help" id="creator-library-file-help">${c(mode === 'effect' ? 'libraryEffectHelp' : 'libraryFileHelp')}</span></div>
            ${preview ? `<div class="creator-library-preview"><img src="${e(preview)}" alt=""><span>${e(source === 'ink' ? c('libraryInk') : file.name)}</span></div>` : ''}
          </div>
          <div class="creator-actions">
            ${ink ? `<button type="button" class="btn btn--outline" data-library="ink">${icon('pencil', 17)} ${c('libraryUseInk')}</button>` : ''}
            <button type="submit" class="btn btn--dark">${icon('upload-cloud', 17)} ${c(busy ? 'saving' : 'librarySave')}</button>
          </div>
        </fieldset>
      </form>
      <div class="creator-library__fields">
        <div class="creator-field"><label for="creator-library-search">${c('librarySearch')}</label><input type="search" name="search" id="creator-library-search" value="${e(search)}"></div>
        <div class="creator-field"><label for="creator-library-source">${c('librarySource')}</label><select name="filter" id="creator-library-source">
          <option value="">${c('libraryAll')}</option><option value="upload"${filter === 'upload' ? ' selected' : ''}>${c('libraryUpload')}</option><option value="ink"${filter === 'ink' ? ' selected' : ''}>${c('libraryInk')}</option>
          ${includeEffects ? `<option value="effect"${filter === 'effect' ? ' selected' : ''}>${c('libraryEffect')}</option>` : ''}
        </select></div>
      </div>
      ${!assets && !loading ? `<div><button class="btn btn--outline" type="button" data-library="retry">${c('retry')}</button></div>` : ''}
      <div data-library-list></div>
    </div>`;
    renderList();
    if (pendingArchive) dialog.querySelector('[data-library="cancelArchive"]')?.focus();
    else if (focusFeedback) dialog.querySelector('.creator-feedback')?.focus();
    else if (active?.id) dialog.querySelector(`#${active.id}`)?.focus({ preventScroll: true });
    else if (active?.dataset.library === 'close') dialog.querySelector('[data-library="close"]')?.focus({ preventScroll: true });
  }

  async function load() {
    if (loading || busy || !current()) return;
    loading = true;
    feedback = '';
    render();
    try {
      const data = await api.get(assetsPath, { signal: lifetime.signal });
      if (current()) assets = data.assets;
    } catch (error) {
      if (!current()) return;
      success = false;
      feedback = error.status === 401 ? 'signIn' : 'libraryError';
    } finally {
      loading = false;
      render({ focusFeedback: Boolean(feedback) });
    }
  }

  function notify(message, good = false) {
    feedback = message;
    success = good;
  }

  async function modify(action, operation) {
    if (busy || loading || !current()) return;
    busy = true;
    feedback = '';
    render();
    try {
      await operation();
    } catch (error) {
      if (!current()) return;
      const message = error.status === 401 ? 'signIn' : error.code === 'CREATOR_ASSET_QUOTA' ? 'libraryLimit'
        : ['CREATOR_ASSET_INVALID', 'CREATOR_ASSET_TOO_LARGE'].includes(error.code) ? 'libraryFileError' : action;
      notify(message);
    } finally {
      busy = false;
      render({ focusFeedback: Boolean(feedback) });
    }
  }

  async function save() {
    const animated = mode === 'effect';
    if (!validFile(file, source, animated) || !name.trim()) {
      notify(validFile(file, source, animated) ? 'librarySaveError' : 'libraryFileError');
      render({ focusFeedback: true });
      return;
    }
    await modify('librarySaveError', async () => {
      const image = await readImage(file);
      if (!current()) return;
      const data = await api.post(assetsPath, { name: name.trim(), collection: collection.trim(), source,
        ...(animated ? { animation: image.split(',')[1], ...(file === initialFile && playback ? { playback } : {}) } : { image }) },
      { signal: lifetime.signal });
      if (!current()) return;
      if (data.asset) ({ assets } = await api.get(assetsPath, { signal: lifetime.signal }));
      name = '';
      collection = '';
      search = '';
      filter = '';
      setFile(undefined, 'upload');
      notify('librarySaved', true);
    });
  }

  async function archive(asset) {
    await modify('libraryArchiveError', async () => {
      await api.post(`${assetsPath}/${encodeURIComponent(asset.id)}/archive`, { expectedRevision: asset.revision }, { signal: lifetime.signal });
      if (!current()) return;
      assets = assets.filter(item => item.id !== asset.id);
      notify('libraryArchived', true);
    });
  }

  dialog.addEventListener('input', event => {
    const input = event.target;
    if (input.name === 'name') name = input.value;
    if (input.name === 'collection') collection = input.value;
    if (input.name === 'search') { search = input.value; page = 0; renderList(); }
    if (input.name === 'filter') { filter = input.value; page = 0; renderList(); }
    if (input.name === 'rename' && editing) editing.name = input.value;
    if (input.name === 'renameCollection' && editing) editing.collection = input.value;
  }, { signal: lifetime.signal });
  dialog.addEventListener('change', event => {
    if (event.target.name === 'mode') {
      mode = event.target.value;
      setFile(undefined, 'upload');
      render();
      dialog.querySelector('[name=mode]')?.focus();
      return;
    }
    if (event.target.name !== 'file') return;
    const uploaded = event.target.files?.[0];
    if (!uploaded) return;
    if (!validFile(uploaded, 'upload', mode === 'effect')) {
      notify('libraryFileError');
      render({ focusFeedback: true });
      return;
    }
    if (mode === 'effect') {
      setFile(uploaded, 'upload');
      render();
      return;
    }
    void modify('libraryFileError', async () => {
      const image = await editCreatorImage({ file: uploaded, signal: lifetime.signal });
      if (image && current()) setFile(image.file, 'upload');
    });
  }, { signal: lifetime.signal });
  dialog.addEventListener('submit', event => {
    event.preventDefault();
    if (event.target.matches('[data-library-metadata]') && editing) {
      void modify('librarySaveError', async () => {
        const { asset } = await api.post(assetsPath + '/' + encodeURIComponent(editing.id) + '/metadata',
          { name: editing.name.trim(), collection: editing.collection.trim(), expectedRevision: editing.revision }, { signal: lifetime.signal });
        if (!current()) return;
        assets = assets.map(item => item.id === asset.id ? { ...item, ...asset } : item);
        editing = undefined;
        notify('librarySaved', true);
      });
      return;
    }
    if (!busy && !loading && !pendingArchive) void save();
  }, { signal: lifetime.signal });
  dialog.addEventListener('cancel', event => { if (busy) event.preventDefault(); }, { signal: lifetime.signal });
  dialog.addEventListener('click', event => {
    const button = event.target.closest('[data-library]');
    const action = button?.dataset.library;
    if (busy) return;
    if (action === 'close' || event.target === dialog) dialog.close();
    if (action === 'cancelArchive') {
      const index = assets.indexOf(pendingArchive);
      pendingArchive = undefined;
      render();
      dialog.querySelector(`[data-library="archive"][data-index="${index}"]`)?.focus();
    }
    if (action === 'confirmArchive' && pendingArchive) {
      const asset = pendingArchive;
      pendingArchive = undefined;
      void archive(asset);
    }
    if (action === 'retry') void load();
    if (action === 'previous' || action === 'next') {
      page += action === 'next' ? 1 : -1;
      renderList();
      (dialog.querySelector(`[data-library="${action}"]:enabled`) || dialog.querySelector('#creator-library-search'))?.focus();
    }
    if (action === 'cancelRename') { editing = undefined; render(); }
    if (action === 'ink') void modify('libraryInkError', async () => {
      const drawing = await ink();
      if (!current()) return;
      if (!validFile(drawing, 'ink')) { notify('libraryInkError'); return; }
      setFile(drawing, 'ink');
      notify('libraryInkReady', true);
    });
    const asset = assets?.[Number(button?.dataset.index)];
    if (!asset) return;
    if (action === 'rename') {
      editing = { ...asset };
      render();
      dialog.querySelector('#creator-rename-name')?.focus();
    }
    const share = () => {
      const reviewed = asset.submission?.status === 'approved';
      const hiding = reviewed && asset.submission.published;
      const vi = currentLocale() === 'vi';
      const name = reviewed ? asset.submission.name : asset.name;
      const collection = reviewed ? asset.submission.collection : asset.collection;
      const question = hiding ? (vi ? 'Ngừng chia sẻ sticker này cho lượt sử dụng mới?' : 'Stop sharing this sticker for new use?')
        : reviewed ? (vi ? 'Công bố sticker đã duyệt để người khác dùng trong thiệp cá nhân?' : 'Publish the reviewed sticker for use in personal cards?')
          : (vi ? 'Tôi sở hữu ảnh và đồng ý gửi duyệt để chuẩn bị chia sẻ.' : 'I own this image and consent to submit it for sharing review.');
      if (!globalThis.confirm(question + '\n\n' + [name, collection].filter(Boolean).join(' · '))) return;
      void modify('librarySaveError', async () => {
        await api.post(reviewed ? '/designs/creator/stickers/' + asset.submission.id + (hiding ? '/hide' : '/publish')
          : assetsPath + '/' + asset.id + '/submit',
          reviewed ? { expectedRevision: asset.submission.revision } : { confirmed: true, expectedRevision: asset.revision }, { signal: lifetime.signal });
        ({ assets } = await api.get(assetsPath, { signal: lifetime.signal }));
        notify('librarySaved', true);
      });
    };
    if (action === 'share' || action === 'sell') {
      if (action === 'share' && asset.share && asset.submission?.published) return share();
      const preview = '/api' + assetsPath + '/' + encodeURIComponent(asset.id);
      void openCreatorIntent({ trigger: button, signal: lifetime.signal, preview,
        access: () => api.access ? api.access({ signal: lifetime.signal })
          : api.get('/designs/creator/me', { signal: lifetime.signal }),
        ...(action === 'share' ? { proceed: share } : { sale: { api }, onFree: share, async proceed() {
          const { openBundles } = await import('./bundles.js');
          openBundles(button, { api, signal: lifetime.signal, asset });
        } }),
        privateAction: asset.canDownload ? { href: preview + '/download', copy: 'downloadAsset' } : null,
      });
    }
    if (action === 'pick' && onPick) void modify('libraryPickError', async () => {
      await onPick(asset, lifetime.signal);
      if (current()) dialog.close();
    });
    if (action === 'archive') { pendingArchive = asset; render(); }
  }, { signal: lifetime.signal });

  const close = () => { if (dialog.open) dialog.close(); };
  const unlocalize = onLocaleChange(render);
  dialog.addEventListener('close', () => {
    lifetime.abort();
    if (preview) URL.revokeObjectURL(preview);
    signal?.removeEventListener('abort', close);
    unlocalize();
    dialog.remove();
    if (!signal?.aborted && trigger?.isConnected) trigger.focus({ preventScroll: true });
  }, { once: true });
  signal?.addEventListener('abort', close, { once: true });
  document.body.append(dialog);
  dialog.showModal();
  const seeded = validFile(initialFile, 'upload', animated);
  if (seeded) setFile(initialFile, 'upload');
  void load().then(() => { if (seeded && current() && !feedback) dialog.querySelector('#creator-library-name')?.focus(); });
  dialog.querySelector('[data-library="close"]')?.focus();
  return close;
}
