import { selectMarkup } from '../../ui/select.js';
import { fieldMarkup as field, inputMarkup } from '../../ui/controls.js';
import { escapeHtml as e } from '../../core/api.js';
import { attr, currentLocale, message, t, text } from '../../core/i18n.js';
import { trapDialog } from '../../ui/editor-dom.js';

const path = '/designs/admin/studio-catalog';
const types = ['sticker-new', 'sticker-existing', 'set-existing', 'set-copy', 'resource-existing', 'resource-audio'];
const route = { sticker: 'media', set: 'cover', resource: 'preview' };
const publicRoute = { sticker: 'sticker-media', set: 'set-covers', resource: 'resource-previews' };
const imageMimes = new Set(['image/png', 'image/jpeg', 'image/webp']);
const imageLimit = 2 * 1024 * 1024;
const copy = (key, params) => text('admin.studioResources.upload.' + key, params);
const catalogCopy = key => text('admin.studioCatalog.' + key);
const itemPath = (kind, id) => path + '/' + kind + '/' + encodeURIComponent(id);
const mediaPath = (item, asset) => itemPath(item.kind, item.id) + '/' + (asset === 'audio' ? 'audio' : route[item.kind]);
const publicMedia = (item, asset) => path.replace('/admin/', '/') + '/' + (asset === 'audio' ? 'resource-audio' : publicRoute[item.kind]) +
  '/' + encodeURIComponent(item.id) + '/' + item.publishedRevision;
const option = (value, label) => `<option value="${e(value)}">${label}</option>`;

function choiceField() {
  return `<fieldset data-upload-choose><legend>${copy('choose')}</legend>
    <div class="admin-resource-upload__lookup">
      ${field(text('adminLibrary.search'), inputMarkup({ name: 'find', type: 'search', maxlength: 120, placeholder: message('adminLibrary.searchHint') }))}
      <button type="button" class="btn btn--outline" data-upload-find>${catalogCopy('search')}</button>
    </div>
    ${field(copy('destination'), selectMarkup({ name: 'itemId' }))}
    <div class="admin-resource-upload__paging">
      <button type="button" class="btn btn--outline" data-upload-page="-1">${text('catalog.pagination.prev')}</button>
      <span data-upload-found role="status"></span>
      <button type="button" class="btn btn--outline" data-upload-page="1">${text('catalog.pagination.next')}</button>
    </div>
    <div data-upload-current aria-live="polite"></div>
  </fieldset>`;
}

function editorMarkup(destinations, newItem) {
  return `<section class="admin-resource-upload" id="admin-resource-upload" hidden aria-labelledby="admin-resource-upload-heading">
    <div class="admin-resource-upload__heading">
      <h2 id="admin-resource-upload-heading" tabindex="-1">${copy('title')}</h2>
      <button type="button" class="btn btn--outline" data-upload-dismiss>${text('common.actions.close')}</button>
    </div>
    <form data-resource-upload>
      ${field(newItem ? text('admin.accounts.action') : copy('destinationType'), selectMarkup({ name: 'destination' }, destinations.map(type =>
        `<option value="${type}">${copy(type)}</option>`).join('')))}
      <div class="admin-resource-upload__columns">
        <div>
          ${field(catalogCopy('resourceType'), selectMarkup({ name: 'audioType' }, ['music', 'sfx'].map(type => option(type, catalogCopy('resource.' + type))).join('')))}
          ${choiceField()}
          <fieldset data-upload-create><legend>${copy('newDetails')}</legend>
            ${newItem?.fields ?? `${field(catalogCopy('id'), inputMarkup({ name: 'newId', maxlength: 80, pattern: '[a-z0-9][a-z0-9_\\-]{0,79}' }))}
            ${field(text('adminLibrary.nameVi'), inputMarkup({ name: 'nameVi', maxlength: 160 }))}
            ${field(text('adminLibrary.nameEn'), inputMarkup({ name: 'nameEn', maxlength: 160 }))}`}
          </fieldset>
          ${field(catalogCopy('motion'), selectMarkup({ name: 'motion' }, ['none','bob'].map(value => option(value, catalogCopy('motion.' + value))).join('')))}
        </div>
        <div>
          ${destinations.includes('resource-new') ? field(copy('fileKind'), selectMarkup({ name: 'newAsset' }, `<option value="image">${copy('resource-existing')}</option><option value="audio">${copy('resource-audio')}</option>`)) : ''}
          ${field(`<span data-upload-file-label>${catalogCopy('file')}</span>`, '<input type="file" name="file" accept="image/png,image/jpeg,image/webp" required>')}
          <p id="admin-resource-file-limit">${copy('fileLimit')}</p>
          <img class="admin-resource-upload__image" hidden data-upload-local ${attr('alt', 'admin.studioResources.upload.localPreview')}>
          <audio controls hidden preload="none" data-upload-local-audio ${attr('aria-label', 'admin.studioResources.upload.localAudio')}></audio>
          <fieldset data-upload-rights><legend>${copy('rights')}</legend>
            ${field(catalogCopy('rightsAuthor'), inputMarkup({ name: 'author', maxlength: 160, required: true }))}
            ${field(catalogCopy('rightsLicense'), inputMarkup({ name: 'license', maxlength: 160, required: true }))}
            ${field(catalogCopy('rightsSource'), inputMarkup({ name: 'sourceUrl', type: 'url', maxlength: 600 }))}
          </fieldset>
        </div>
      </div>
      <button class="btn btn--dark" type="submit" data-upload-save>${copy('saveDraft')}</button>
      <progress max="100" hidden data-upload-progress ${attr('aria-label', 'admin.studioResources.upload.progress')}></progress>
      <p role="status" data-upload-status></p>
      <div role="alert" data-upload-error></div>
    </form>
    <section data-upload-result aria-live="polite"></section>
  </section>`;
}

function previewOf(item, asset, published = false) {
  const revision = published ? item.publishedRevision : item.revision;
  const url = published ? publicMedia(item, asset) : mediaPath(item, asset) + '?revision=' + revision;
  if (asset === 'audio') return `<audio controls preload="none" src="/api${url}" ${attr('aria-label', 'admin.studioResources.upload.savedAudio')}></audio>`;
  return `<img loading="lazy" decoding="async" class="admin-resource-upload__image" src="/api${url}" alt="">`;
}

function storedMedia(item, asset) {
  if (asset === 'audio') return Boolean(item.draft.audioSample);
  return item.kind === 'sticker' ? item.draft.definition?.type === 'image' : Boolean(item.draft.cover);
}

export function resourceMediaRights(rights) {
  if (!rights) return '';
  return `<dl class="admin-resource-media-rights"><div><dt>${catalogCopy('rightsAuthor')}</dt><dd>${e(rights.author)}</dd></div>
    <div><dt>${catalogCopy('rightsLicense')}</dt><dd>${e(rights.license)}</dd></div>
    ${rights.sourceUrl ? `<div><dt>${catalogCopy('rightsSource')}</dt><dd>${e(rights.sourceUrl)}</dd></div>` : ''}</dl>`;
}

function validFile(file, asset) {
  if (!file?.size || file.size > imageLimit) return false;
  return asset === 'audio' ? /\.wav$/i.test(file.name) : imageMimes.has(file.type);
}

function readMedia(file, signal, onProgress) {
  const reader = new FileReader();
  return new Promise((resolve, reject) => {
    signal.addEventListener('abort', () => { if (reader.readyState === reader.LOADING) reader.abort(); }, { once: true });
    reader.addEventListener('progress', event => {
      if (event.lengthComputable) onProgress(100 * event.loaded / event.total);
    });
    reader.addEventListener('load', () => resolve(reader.result), { once: true });
    reader.addEventListener('error', () => reject(reader.error), { once: true });
    reader.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true });
    reader.readAsDataURL(file);
  });
}

function resultMarkup(item, asset, stage, reasons) {
  const draft = item.draft;
  const rights = asset === 'audio' ? draft.audioSample?.rights : item.kind === 'sticker' ? draft.rights : draft.cover?.rights;
  const name = e(draft.name?.[currentLocale()] || item.id);
  const ready = stage === 'published';
  const button = stage === 'needsReload' ? `<button class="btn btn--outline" type="button" data-upload-reload>${copy('reloadSaved')}</button>` : '';
  const publish = stage === 'saved' && draft.definition && reasons.length ? `<form data-upload-publish>
    ${field(catalogCopy('reason'), selectMarkup({ name: 'reason', required: true }, `<option value=""></option>
      ${reasons.map(reason => option(reason, text('admin.audit.reason.' + reason))).join('')}`))}
    <button class="btn btn--outline" type="submit">${catalogCopy('action.publish')}</button>
  </form>` : '';
  return `<div class="admin-resource-upload__result">
    <div>${storedMedia(item, asset) ? previewOf(item, asset, ready) : ''}</div>
    <div><h3>${name}</h3>
      <p>${catalogCopy('status.' + item.status)} · ${catalogCopy('revision')} ${item.revision}</p>
      <p>${copy(asset === 'audio' && ['saved','published'].includes(stage) ? stage + 'Audio' : stage)}</p>
      ${resourceMediaRights(rights)}
      ${ready ? `<a href="/api${publicMedia(item, asset)}" target="_blank" rel="noopener">${copy(asset === 'audio' ? 'openPublishedAudio' : 'openPublished')}</a>` : ''}
      ${button}${publish}
    </div>
  </div>`;
}

export function mountAdminResourceUpload(host, { api, signal, onSaved, onDismiss, getReasons, destinations = types, newItem, fixedItem, onCommitted }) {
  host.innerHTML = editorMarkup(destinations, newItem);
  const section = host.querySelector('section');
  const form = host.querySelector('form');
  const result = host.querySelector('[data-upload-result]');
  const progress = host.querySelector('progress');
  const status = host.querySelector('[data-upload-status]');
  const errorBox = host.querySelector('[data-upload-error]');
  const destination = form.elements.destination;
  destination.closest('label').hidden = destinations.length === 1;
  const candidates = form.elements.itemId;
  const find = form.elements.find;
  const file = form.elements.file;
  const filePreview = host.querySelector('[data-upload-local]');
  const audioPreview = host.querySelector('[data-upload-local-audio]');
  const columns = host.querySelector('.admin-resource-upload__columns');
  const submit = host.querySelector('[data-upload-save]');
  file.setAttribute('aria-describedby', 'admin-resource-file-limit');
  let available = false, selection, activeLookup, page = 1, lookupItems = [];
  let mediaUrl, previewRead, previewImage, busy = false, pendingDraft, pendingMetadata, lastSaved, lastAsset;

  function destinationKind() { return destination.value.split('-')[0]; }
  const newEntry = () => destination.value.endsWith('-new');
  const creating = () => newEntry() || destination.value === 'set-copy';
  const optionalFile = () => Boolean(newItem && newEntry());
  const newAudioChoice = () => destination.value === 'resource-new' && ['music', 'sfx'].includes(form.elements.resourceType?.value);
  const currentAsset = () => destination.value === 'resource-audio' || (newAudioChoice() && form.elements.newAsset.value === 'audio') ? 'audio' : 'image';

  function syncFileFields() {
    file.required = !optionalFile();
    const rightsRequired = file.required || Boolean(file.files[0]);
    form.elements.author.required = rightsRequired;
    form.elements.license.required = rightsRequired;
    host.querySelector('[data-upload-file-label]').innerHTML = optionalFile() ? copy('optionalFile')
      : currentAsset() === 'audio' ? copy('audioFile') : catalogCopy('file');
    submit.innerHTML = optionalFile() ? text('editor.actions.saveDraft') : copy(currentAsset() === 'audio' ? 'saveAudio' : 'saveDraft');
  }

  function error(key, err, retry = '') {
    const message = err?.messageKey ? text(err.messageKey) : err?.message ? e(err.message) : '';
    errorBox.innerHTML = `<p>${copy(key)} ${message}</p>${retry}`;
  }
  function currentItem(item) {
    selection = item;
    const preview = host.querySelector('[data-upload-current]');
    const asset = currentAsset();
    preview.querySelector('audio')?.pause();
    preview.innerHTML = item && storedMedia(item, asset) ? `<div class="admin-resource-upload__current">
      <span>${copy(asset === 'audio' ? 'currentAudio' : 'current')}</span>${previewOf(item, asset)}</div>` : '';
    if (item?.kind === 'sticker') form.elements.motion.value = item.draft.definition?.motion === 'bob' ? 'bob' : 'none';
  }

  async function lookup(requestedPage = 1, desired = '') {
    activeLookup?.abort();
    const request = activeLookup = new AbortController();
    const lookupSignal = AbortSignal.any([request.signal, signal]);
    const type = destinationKind();
    const count = host.querySelector('[data-upload-found]');
    count.innerHTML = copy('loadingChoices');
    candidates.disabled = true;
    currentItem(null);
    try {
      const query = new URLSearchParams({ kind: type, q: find.value.trim(), page: requestedPage });
      if (currentAsset() === 'audio') query.set('resourceType', form.elements.audioType.value);
      const { items, pagination } = await api.get(path + '?' + query, { signal: lookupSignal });
      if (lookupSignal.aborted) return;
      lookupItems = items;
      page = pagination.page;
      candidates.innerHTML = option('', copy('select')) + items.map(item =>
        option(item.id, e((item.draft.name?.[currentLocale()] || item.id) + ' · ' + item.id))).join('');
      candidates.value = items.some(item => item.id === desired) ? desired : '';
      currentItem(items.find(item => item.id === candidates.value));
      count.innerHTML = items.length ? copy('choicePage', { page, pages: pagination.totalPages }) : copy('noChoices');
      host.querySelector('[data-upload-page="-1"]').disabled = page <= 1;
      host.querySelector('[data-upload-page="1"]').disabled = page >= pagination.totalPages;
    } catch (err) {
      if (!lookupSignal.aborted) {
        count.innerHTML = copy('lookupFailed');
        candidates.innerHTML = option('', copy('select'));
        lookupItems = [];
        error('lookupFailed', err);
      }
    } finally {
      if (!lookupSignal.aborted) candidates.disabled = !available;
    }
  }

  function changeDestination(desired = '') {
    errorBox.replaceChildren();
    const sticker = destinationKind() === 'sticker';
    const choose = !newEntry();
    const audio = currentAsset() === 'audio';
    form.elements.audioType.closest('label').hidden = destination.value !== 'resource-audio';
    if (form.elements.newAsset) form.elements.newAsset.closest('label').hidden = !newAudioChoice();
    section.querySelector('h2').innerHTML = optionalFile() ? catalogCopy(sticker ? 'addSticker' : 'addResource') : audio ? copy('audioTitle') : sticker ? catalogCopy('uploadSticker')
      : destinationKind() === 'set' ? catalogCopy('uploadCover') : copy('title');
    const choices = host.querySelector('[data-upload-choose]');
    const create = host.querySelector('[data-upload-create]');
    choices.hidden = !choose || Boolean(fixedItem);
    choices.disabled = choices.hidden;
    create.hidden = !creating();
    create.disabled = !creating();
    (form.elements.newId ?? form.elements.namedItem('id')).required = creating();
    for (const name of ['nameVi', 'nameEn']) {
      form.elements[name].closest('label').hidden = !newEntry();
      form.elements[name].required = newEntry();
    }
    form.elements.motion.closest('label').hidden = !sticker;
    host.querySelector('#admin-resource-file-limit').innerHTML = copy(audio ? 'audioLimit' : 'fileLimit');
    file.accept = audio ? '.wav,audio/wav,audio/x-wav' : 'image/png,image/jpeg,image/webp';
    if (file.files[0] && !validFile(file.files[0], currentAsset())) { file.value = ''; releasePreview(); }
    file.setCustomValidity('');
    syncFileFields();
    candidates.required = choose;
    form.elements.motion.value = 'none';
    find.value = desired;
    if (fixedItem) currentItem(fixedItem);
    else if (choose && available) void lookup(1, desired);
    else { activeLookup?.abort(); currentItem(null); }
  }

  function afterSave(item, asset, stage) {
    lastSaved = item;
    lastAsset = asset;
    result.querySelector('audio')?.pause();
    result.innerHTML = resultMarkup(item, asset, stage, getReasons());
    const image = result.querySelector('img, audio');
    image?.addEventListener('error', () => {
      const alert = document.createElement('p');
      alert.setAttribute('role', 'alert');
      alert.innerHTML = copy(asset === 'audio' ? 'audioUnavailable' : 'imageUnavailable');
      image.replaceWith(alert);
    }, { signal, once: true });
  }

  async function reloadSaved(item, asset, stage) {
    try {
      const { item: confirmed } = await api.get(itemPath(item.kind, item.id), { signal });
      if (signal.aborted) return;
      if (confirmed.revision !== item.revision) {
        afterSave(confirmed, asset, 'changedAfterSave');
        onSaved?.(confirmed);
      } else {
        afterSave(confirmed, asset, stage);
        onSaved?.(confirmed);
      }
    } catch {
      if (!signal.aborted) afterSave(item, asset, 'needsReload');
    }
  }

  async function saveImage() {
    if (busy || !available) return;
    const asset = currentAsset();
    const chosen = file.files[0];
    if ((chosen || !optionalFile()) && !validFile(chosen, asset)) { error(asset === 'audio' ? 'invalidAudio' : 'invalidFile'); return; }
    if (!newEntry() && !selection) { error('missingChoice'); return; }
    const values = Object.fromEntries(new FormData(form));
    const kind = destinationKind();
    const type = destination.value;
    const newId = values.newId ?? values.id;
    if (creating() && pendingDraft?.id !== newId) pendingDraft = null;
    const rights = values.author || values.license || values.sourceUrl
      ? { author: values.author, license: values.license, sourceUrl: values.sourceUrl } : null;
    let target = selection;
    busy = true;
    columns.inert = true;
    destination.disabled = true;
    submit.disabled = true;
    errorBox.replaceChildren();
    result.replaceChildren();
    progress.hidden = !chosen;
    progress.value = 0;
    status.innerHTML = chosen ? copy('reading') : '';
    try {
      const media = chosen && asset === 'audio' ? new Blob([chosen], { type: 'audio/wav' }) : chosen;
      const data = !media ? null : previewImage?.file === media ? previewImage.data : await readMedia(media, signal, value => { progress.value = value; });
      if (signal.aborted) return;
      progress.removeAttribute('value');
      if (data) status.innerHTML = copy(asset === 'audio' ? 'sendingAudio' : 'sending');
      if (creating()) {
        const id = newId;
        const metadata = newItem && newEntry() ? { ...newItem.read(form).input, rights } : null;
        if (pendingDraft?.kind === kind && pendingDraft.id === id) {
          target = pendingDraft;
          if (metadata && JSON.stringify(metadata) !== pendingMetadata) {
            ({ item: target } = await api.post(itemPath(kind, id), { ...metadata, expectedRevision: target.revision }, { signal }));
          }
        } else if (type === 'set-copy') {
          ({ item: target } = await api.post(itemPath(kind, id) + '/duplicate', { sourceId: selection.id }, { signal }));
        } else {
          const input = metadata ?? {
            expectedRevision: 0, name: { vi: values.nameVi, en: values.nameEn }, placements: ['card', 'envelope', 'insert', 'decor'],
          };
          ({ item: target } = await api.post(itemPath(kind, id), input, { signal }));
        }
        pendingDraft = target;
        pendingMetadata = JSON.stringify(metadata);
      }
      const { item } = data ? await api.post(mediaPath(target, asset), {
        expectedRevision: target.revision, data, rights,
        ...(kind === 'sticker' ? { motion: values.motion } : {}),
      }, { signal }) : { item: target };
      if (signal.aborted) return;
      if (fixedItem) fixedItem = item;
      onCommitted?.(target.revision, item.revision);
      pendingDraft = null;
      form.reset();
      releasePreview();
      if (!data) {
        destination.value = asset === 'audio' ? 'resource-audio' : kind + '-existing';
        if (asset === 'audio') form.elements.audioType.value = item.draft.resourceType;
      }
      changeDestination(data ? '' : item.id);
      await reloadSaved(item, asset, data ? 'saved' : 'savedEntry');
    } catch (err) {
      if (!signal.aborted) {
        const stale = err?.status === 409;
        const retry = stale && target && (!creating() || pendingDraft)
          ? `<button class="btn btn--outline" type="button" data-upload-refresh-choice>${copy('reloadChoice')}</button>` : '';
        error(stale ? 'conflict' : 'failed', err, retry);
        if (pendingDraft) status.innerHTML = copy('createdPending', { id: pendingDraft.id });
      }
    } finally {
      busy = false;
      columns.inert = false;
      destination.disabled = !available;
      submit.disabled = !available;
      progress.hidden = true;
      if (!pendingDraft || !errorBox.children.length) status.replaceChildren();
    }
  }

  function releasePreview() {
    previewRead?.abort();
    previewImage = null;
    if (mediaUrl) URL.revokeObjectURL(mediaUrl);
    mediaUrl = null;
    filePreview.hidden = true;
    filePreview.removeAttribute('src');
    audioPreview.hidden = true;
    if (audioPreview.hasAttribute('src')) {
      audioPreview.pause();
      audioPreview.removeAttribute('src');
      audioPreview.load();
    }
  }

  file.addEventListener('change', async () => {
    releasePreview();
    file.setCustomValidity('');
    syncFileFields();
    errorBox.replaceChildren();
    const selectedFile = file.files[0];
    if (!selectedFile) return;
    const asset = currentAsset();
    if (!validFile(selectedFile, asset)) {
      const key = asset === 'audio' ? 'invalidAudio' : 'invalidFile';
      file.setCustomValidity(t('admin.studioResources.upload.' + key));
      error(key);
      return;
    }
    if (asset === 'audio') {
      mediaUrl = URL.createObjectURL(new Blob([selectedFile], { type: 'audio/wav' }));
      audioPreview.src = mediaUrl;
      audioPreview.hidden = false;
      return;
    }
    const request = previewRead = new AbortController();
    const readSignal = AbortSignal.any([request.signal, signal]);
    try {
      const data = await readMedia(selectedFile, readSignal, () => {});
      if (readSignal.aborted) return;
      previewImage = { file: selectedFile, data };
      filePreview.src = data;
      filePreview.hidden = false;
    } catch {
      if (!readSignal.aborted) error('imageUnavailable');
    }
  }, { signal });
  signal.addEventListener('abort', () => { releasePreview(); activeLookup?.abort(); }, { once: true });
  destination.addEventListener('change', () => { pendingDraft = null; changeDestination(); }, { signal });
  form.elements.audioType.addEventListener('change', () => changeDestination(), { signal });
  form.elements.resourceType?.addEventListener('change', () => changeDestination(), { signal });
  form.elements.newAsset?.addEventListener('change', () => changeDestination(), { signal });
  candidates.addEventListener('change', () => currentItem(lookupItems.find(item => item.id === candidates.value)), { signal });
  find.addEventListener('keydown', event => {
    if (event.key === 'Enter') { event.preventDefault(); void lookup(); }
  }, { signal });
  form.addEventListener('submit', event => { event.preventDefault(); void saveImage(); }, { signal });
  host.addEventListener('click', async event => {
    const button = event.target.closest('button');
    if (!button || busy) return;
    if (button.hasAttribute('data-upload-dismiss')) {
      for (const audio of section.querySelectorAll('audio')) audio.pause();
      section.hidden = true;
      onDismiss?.();
    }
    if (button.hasAttribute('data-upload-find')) void lookup();
    if (button.dataset.uploadPage) void lookup(page + Number(button.dataset.uploadPage));
    if (button.hasAttribute('data-upload-reload') && lastSaved)
      await reloadSaved(lastSaved, lastAsset, lastSaved.publishedRevision === lastSaved.revision ? 'published' : 'saved');
    if (button.hasAttribute('data-upload-refresh-choice')) {
      const item = pendingDraft ?? selection;
      if (!item) return;
      button.disabled = true;
      try {
        const { item: current } = await api.get(itemPath(item.kind, item.id), { signal });
        if (pendingDraft) pendingDraft = current;
        else currentItem(current);
        errorBox.replaceChildren();
        status.innerHTML = copy('choiceRefreshed');
      } catch (err) { if (!signal.aborted) error('lookupFailed', err); }
    }
  }, { signal });
  result.addEventListener('submit', async event => {
    if (!event.target.matches('[data-upload-publish]') || !lastSaved || busy) return;
    event.preventDefault();
    const target = lastSaved;
    const reason = event.target.elements.reason.value;
    const button = event.submitter;
    busy = true;
    if (button) button.disabled = true;
    errorBox.replaceChildren();
    try {
      const { item } = await api.post(itemPath(target.kind, target.id) + '/publish', { expectedRevision: target.revision, reason }, { signal });
      if (!signal.aborted) await reloadSaved(item, lastAsset, 'published');
    } catch (err) {
      if (!signal.aborted) {
        error(err?.status === 409 ? 'conflict' : 'publishFailed', err);
        if (err?.status === 409) afterSave(target, lastAsset, 'needsReload');
      }
    } finally { busy = false; if (button) button.disabled = false; }
  }, { signal });

  return {
    get busy() { return busy; },
    setAvailable(value) { available = value; submit.disabled = !available; destination.disabled = !available; },
    open(item, asset = 'image') {
      if (busy) return;
      const wasHidden = section.hidden;
      section.hidden = false;
      if (item) {
        destination.value = asset === 'audio' ? 'resource-audio' : item.kind + '-existing';
        if (['music', 'sfx'].includes(item.draft.resourceType)) form.elements.audioType.value = item.draft.resourceType;
        pendingDraft = null;
      }
      if (item || wasHidden) changeDestination(item?.id);
      section.querySelector('h2').focus();
    },
  };
}

export function openCatalogUpload({ api, signal, destinations, item, asset, getReasons, onSaved, newItem, onCommitted }) {
  const dialog = document.createElement('dialog');
  dialog.className = 'catalog-upload-dialog';
  dialog.setAttribute('aria-labelledby', 'admin-resource-upload-heading');
  document.body.append(dialog);
  const lifetime = new AbortController();
  const close = trapDialog(dialog, null, { signal, lifetime });
  const upload = mountAdminResourceUpload(dialog, { api, signal: lifetime.signal, destinations, getReasons, onSaved, newItem,
    fixedItem: item, onCommitted, onDismiss: close });
  dialog.addEventListener('cancel', event => {
    if (upload.busy) { event.preventDefault(); event.stopImmediatePropagation(); }
  }, { capture: true, signal: lifetime.signal });
  upload.setAvailable(true);
  upload.open(item, asset);
}
