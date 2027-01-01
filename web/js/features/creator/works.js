import { bindEffectPreview, effectThumb } from './effect-preview.js';
import { onLocaleChange } from '../../core/i18n.js';
import { escapeHtml as e } from '../../shared/locale.js';
import { icon } from '../../ui/icons.js';
import { creatorCopy as c } from './copy.js';
import { openCreatorIntent, publicationPanel, publishAction } from './publication.js';
import { openLibrary } from './library.js';
import { node, trapDialog } from '../../ui/editor-dom.js';

const worksPath = '/designs/creator/works';
const draftPath = '/designs/creator/drafts?limit=100';
const fieldLabels = { photo: 'workPhoto', message: 'workMessage', senderName: 'workSender', recipientName: 'workRecipient' };
const addFieldLabels = { photo: 'addPhotoSlot', message: 'addMessageSlot', senderName: 'addSenderSlot', recipientName: 'addRecipientSlot' };
const requiredFields = ['photo', 'message'];
const workStatuses = { draft: 'workDraftState', pending: 'pending', active: 'active', changes: 'changes', suspended: 'suspended' };
const artworkStatuses = { private: 'artworkPrivate', pending: 'pending', approved: 'artworkApproved', changes: 'changes', rejected: 'artworkRejected', hidden: 'artworkHidden' };
const canSubmitArtwork = status => ['private', 'changes', 'rejected'].includes(status);
const maxArtwork = 20;

function values(work, draft) {
  return {
    id: work?.id ?? null,
    expectedRevision: work?.revision ?? 0,
    designId: work?.designId ?? draft?.id ?? '',
    designRevision: work?.designRevision ?? draft?.revision ?? 0,
    title: work?.title ?? (draft?.title ?? '').trim().slice(0, 80).replace(/[\uD800-\uDBFF]$/u, ''),
    topic: work?.topic ?? '',
    style: work?.style ?? '',
    collection: work?.collection ?? '',
    fields: [...(work?.fields ?? requiredFields)],
    artworkIds: [...(work?.artworkIds ?? [])],
    rights: Boolean(work),
  };
}

// Giống bước gửi duyệt: ảnh phải là khung ảnh, chữ phải có liên kết đúng trường.
export function missingWorkFields(cardStudio, fields) {
  if (!cardStudio) return [];
  const elements = [cardStudio.card, ...(cardStudio.pages ?? []).map(page => page.card).filter(Boolean)]
    .flatMap(page => page.elements);
  return fields.filter(field => !elements.some(item => field === 'photo'
    ? item.type === 'image' : item.type === 'text' && item.props.binding === field));
}

function action(copy, name, symbol, appearance = 'outline', disabled = false) {
  return `<button type="button" class="btn btn--${appearance}" data-work="${name}"${disabled ? ' disabled' : ''}>${icon(symbol, 17)} ${c(copy)}</button>`;
}

function workCard(work, selected) {
  const status = Object.hasOwn(workStatuses, work.status) ? workStatuses[work.status] : 'workDraftState';
  const cover = `/api${worksPath}/${encodeURIComponent(work.id)}/cover?revision=${encodeURIComponent(work.revision)}`;
  return `<button type="button" class="creator-work-card" data-work="edit" data-id="${e(work.id)}" aria-pressed="${selected}">
    <span class="creator-work-card__art" aria-hidden="true"><img src="${e(cover)}" alt="" decoding="async" loading="lazy" data-work-cover></span>
    <span class="creator-work-card__content">
      <strong>${e(work.title)}</strong>
      <span class="creator-help">${c(status)} · ${c('revision')} ${e(work.revision)}</span>
      ${work.collection ? `<span class="creator-help">${e(work.collection)}</span>` : ''}
    </span>${icon('chevron', 17)}
  </button>`;
}

function workInput(key, label, text, max) {
  return `<div class="creator-field"><label for="creator-work-${key}">${c(label)}</label>
    <input id="creator-work-${key}" name="${key}" maxlength="${max}" value="${e(text)}"${key === 'title' ? ' minlength="2" required' : ''}>
  </div>`;
}

function draftOptions(drafts, edit) {
  const option = draft => `<option value="${e(draft.id)}"${draft.id === edit.designId ? ' selected' : ''}>${e(draft.title)} · ${c('revision')} ${e(draft.revision)}</option>`;
  const old = edit.designId && !drafts.some(draft => draft.id === edit.designId)
    ? option({ id: edit.designId, title: edit.title, revision: edit.designRevision }) : '';
  return `<option value="">${c('workChooseDraft')}</option>${old}${drafts.map(option).join('')}`;
}

function latestDesignRevision(edit, drafts, artwork) {
  const draft = drafts.find(item => item.id === edit.designId);
  return Math.max(edit.designRevision, draft?.revision ?? 0, artwork?.revision ?? 0);
}

function eligibleArtwork(view) {
  return new Set(view?.images?.filter(image => image.status === 'approved' && image.id).map(image => image.id));
}

function artworkBlocked(edit, view) {
  if (view?.submitting) return true;
  if (!edit.artworkIds.length) return false;
  if (!view || view.loading || view.error || view.revision !== edit.designRevision) return true;
  const eligible = eligibleArtwork(view);
  return edit.artworkIds.some(id => !eligible.has(id));
}

function artworkPanel(edit, view, changed) {
  const selected = new Set(edit.artworkIds);
  const eligible = eligibleArtwork(view);
  const ready = view?.images && !view.loading && !view.error && !changed && view.revision === edit.designRevision;
  const missing = ready && edit.artworkIds.some(id => !eligible.has(id));
  const blocked = !ready || Boolean(view?.submitting);
  const cards = ready ? view.images.map((image, index) => {
    const asset = e(image.assetId);
    const src = `/api/designs/designs/${encodeURIComponent(edit.designId)}/assets/${encodeURIComponent(image.assetId)}`;
    const checked = selected.has(image.id);
    const consent = view.consents.has(image.assetId);
    const status = Object.hasOwn(artworkStatuses, image.status) ? c(artworkStatuses[image.status]) : c('artworkPrivate');
    return `<article class="creator-artwork-card" data-artwork-row data-asset-id="${asset}">
      ${effectThumb(image.effect, `<img class="creator-artwork-image" src="${e(src)}" alt="${c('artworkImage')} ${index + 1}" loading="lazy" decoding="async">`)}
      <div class="creator-artwork-card__content">
        <p class="creator-help">${status}</p>
        ${image.reason ? `<p>${e(image.reason)}</p>` : ''}
        ${eligible.has(image.id) && image.status === 'approved' ? `<label class="creator-artwork-choice">
          <input type="checkbox" id="creator-artwork-pick-${index}" name="artworkId" value="${e(image.id)}"${checked ? ' checked' : ''}${blocked || !checked && selected.size >= maxArtwork ? ' disabled' : ''}>
          ${c('artworkChoose')}
        </label>` : canSubmitArtwork(image.status) ? `<label class="creator-artwork-choice">
          <input type="checkbox" id="creator-artwork-consent-${index}" name="artworkConsent" value="${asset}"${consent ? ' checked' : ''}${blocked ? ' disabled' : ''}>
          ${c('artworkConsent')}
        </label><button type="button" class="btn btn--outline" data-work="artworkSubmit" data-asset-id="${asset}"${blocked || !consent ? ' disabled' : ''}>
          ${c(image.status === 'private' ? 'artworkSubmit' : 'artworkResubmit')}
        </button>` : ''}
      </div>
    </article>`;
  }).join('') : '';
  return `<section class="creator-artwork" data-work-artwork aria-labelledby="creator-artwork-title">
    <div class="creator-artwork-heading">
      <h3 id="creator-artwork-title">${c('artworkTitle')}</h3>
      ${action('artworkRefresh', 'artworkRefresh', 'refresh', 'outline', Boolean(view?.loading || view?.submitting))}
    </div>
    <p class="creator-help">${c('artworkHelp')}</p>
    <p class="creator-artwork-count" data-artwork-count role="status">${c('artworkSelected')} <strong>${selected.size} / ${maxArtwork}</strong></p>
    ${selected.size === maxArtwork ? `<p class="creator-help">${c('artworkLimit')}</p>` : ''}
    ${view?.message ? `<p data-artwork-message role="${view.success ? 'status' : 'alert'}" tabindex="-1">${c(view.message)}</p>` : ''}
    ${view?.loading ? `<p role="status">${c('artworkLoading')}</p>` : ''}
    ${view?.error ? `<p role="alert">${c('artworkLoadError')} ${selected.size ? c('artworkKeepOnError') : ''}</p>` : ''}
    ${changed && selected.size ? `<p role="status">${c('artworkStale')}</p>` : ''}
    ${missing ? `<p role="alert">${c('artworkMissing')}</p>${action('artworkRemoveMissing', 'artworkRemoveMissing', 'trash')}` : ''}
    ${cards ? `<div class="creator-artwork-grid">${cards}</div>` : ready ? `<p>${c('artworkEmpty')}</p>` : ''}
  </section>`;
}

function workForm(edit, { options, loading, failed, nextOffset, conflict, saving, artwork, showArtwork, changed, lockedDraft, accepting }) {
  return `<section class="creator-panel creator-work-form" aria-labelledby="creator-work-form-title">
    <h2 id="creator-work-form-title">${c(edit.id ? 'worksEdit' : 'worksNew')}</h2>
    <form data-work-form>
      <fieldset class="creator-fields"${saving || !accepting ? ' disabled' : ''}>
        <div class="creator-field">
          <label for="creator-work-design">${c('workDraft')}</label>
          <select id="creator-work-design" name="designId" required aria-describedby="creator-work-draft-help"${edit.id || lockedDraft ? ' disabled' : ''}>${draftOptions(options, edit)}</select>
          <span class="creator-help" id="creator-work-draft-help">${c(lockedDraft ? 'workSteps' : edit.id ? 'workDraftFixed' : 'workDraftHelp')}</span>
          ${loading ? `<p class="creator-help" role="status">${c('workDraftLoading')}</p>` : ''}
          ${failed ? `<p class="creator-help" role="alert">${c('workDraftError')}</p>` : !loading && !options.length && !edit.id ? `<p class="creator-help">${c('workDraftEmpty')}</p>` : ''}
          ${lockedDraft ? '' : `<div class="creator-actions">
            <a class="btn btn--outline" href="/design/new" data-link>${icon('pencil', 16)} ${c('workNewDraft')}</a>
            ${edit.designId ? `<a class="btn btn--outline" href="/design/${e(encodeURIComponent(edit.designId))}" data-link>${icon('arrow-up-right', 16)} ${c('workOpenDraft')}</a>` : ''}
            ${failed ? action('retry', 'retryDrafts', 'refresh', 'outline', loading)
              : nextOffset !== null ? action('workMoreDrafts', 'more', 'layers', 'outline', loading) : ''}
          </div>`}
          ${changed ? `<p class="creator-help" role="status">${c('workDraftChanged')}</p>${action('latest', 'latestDraft', 'refresh')}` : ''}
        </div>
        ${workInput('title', 'workTitle', edit.title, 80)}
        <div class="creator-work-properties">
          ${workInput('topic', 'workTopic', edit.topic, 50)}
          ${workInput('style', 'workStyle', edit.style, 50)}
          ${workInput('collection', 'workCollection', edit.collection, 50)}
        </div>
        <fieldset class="creator-work-fields" aria-describedby="creator-work-fields-help">
          <legend>${c('workFields')}</legend>
          <p class="creator-help" id="creator-work-fields-help">${c('workFieldsRequired')}</p>
          <p class="creator-help" data-work-missing role="status" hidden></p>
          <div class="creator-actions" data-work-corrections hidden></div>
          <div class="creator-work-checks">${Object.entries(fieldLabels).map(([key, label]) => `<label>
            <input type="checkbox" name="field" value="${key}"${requiredFields.includes(key) ? ' checked disabled' : edit.fields.includes(key) ? ' checked' : ''}> ${c(label)}
          </label>`).join('')}</div>
        </fieldset>
        ${showArtwork && edit.designId ? artworkPanel(edit, artwork, changed) : ''}
        <label class="creator-work-rights"><input type="checkbox" name="rights" required${edit.rights ? ' checked' : ''}> ${c('workRights')}</label>
        <div class="creator-actions">
          <button class="btn btn--dark" type="submit"${conflict || changed || showArtwork && artworkBlocked(edit, artwork) ? ' disabled' : ''}>${icon('check', 17)} ${c(saving ? 'saving' : 'workSave')}</button>
          ${action('setPrice', 'price', 'lock')}${action('sellInBundle', 'bundle', 'layers')}
        </div>
      </fieldset>
    </form>
  </section>`;
}

function showPrice(trigger, signal) {
  if (signal?.aborted) return;
  const dialog = document.createElement('dialog');
  dialog.className = 'confirm-dialog creator-page creator-price';
  dialog.setAttribute('aria-labelledby', 'creator-price-title');
  dialog.innerHTML = `<form method="dialog" class="confirm-dialog__body">
    <span class="confirm-dialog__icon" aria-hidden="true">${icon('lock', 22)}</span>
    <h2 id="creator-price-title">${c('priceTitle')}</h2>
    <p class="confirm-dialog__lead">${c('priceLead')}</p>
    <dl class="confirm-dialog__rows">
      <div><dt>${c('priceAnnual')}</dt><dd>${c('priceUndecided')}</dd></div>
      <div><dt>${c('priceCap')}</dt><dd>${c('priceProfit')}</dd></div>
    </dl>
    <p class="confirm-dialog__note">${c('priceNote')}</p>
    <div class="confirm-dialog__actions">
      <button type="submit" class="btn btn--outline">${c('dialogClose')}</button>
      <button type="submit" class="btn btn--dark" autofocus>${c('priceContinue')}</button>
    </div>
  </form>`;
  const close = () => { if (dialog.open) dialog.close(); };
  dialog.addEventListener('click', event => { if (event.target === dialog) close(); });
  dialog.addEventListener('close', () => {
    signal?.removeEventListener('abort', close);
    dialog.remove();
    if (!signal?.aborted && trigger.isConnected) trigger.focus({ preventScroll: true });
  }, { once: true });
  signal?.addEventListener('abort', close, { once: true });
  document.body.append(dialog);
  dialog.showModal();
}

export function openDraftPublication(trigger, { api, signal, draft, onClose, onCorrect }) {
  if (signal.aborted || !trigger?.isConnected) return;
  const lifetime = new AbortController();
  const dialog = node('dialog', { class: 'creator-page creator-library creator-publication', 'aria-labelledby': 'creator-publish-draft-title' });
  const content = node('div');
  const closeButton = node('button', { type: 'button', class: 'btn btn--outline' }, c('dialogClose'));
  dialog.append(node('div', { class: 'creator-library__content' },
    node('header', { class: 'creator-library__header' }, node('h2', { id: 'creator-publish-draft-title' }, c('publishTemplate')), closeButton),
    content));
  document.body.append(dialog);
  let dirty = () => false;
  const close = trapDialog(dialog, onClose, { signal, lifetime });
  const requestClose = () => {
    if (!dialog.open) return true;
    if (dirty() && !globalThis.confirm(c('workDiscard'))) return false;
    close();
    return true;
  };
  closeButton.addEventListener('click', requestClose, { signal: lifetime.signal });
  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    event.stopImmediatePropagation();
    requestClose();
  }, { capture: true, signal: lifetime.signal });
  window.addEventListener('beforeunload', event => {
    if (!dirty()) return;
    event.preventDefault();
    event.returnValue = true;
  }, { signal: lifetime.signal });
  const correct = onCorrect && ((field, edit) => {
    const changed = dirty();
    close();
    onCorrect(field, {
      edit: structuredClone(edit), changed,
      canLeave: () => !changed || globalThis.confirm(c('workDiscard')),
    });
  });
  void mountWorks(content, { api, signal: lifetime.signal, draft, onCorrect: correct, onGuard: check => { dirty = check; } });
  return requestClose;
}

export async function mountWorks(host, { api, signal, draft: lockedDraft, onGuard, onCorrect }) {
  if (signal?.aborted) return;
  const root = document.createElement('div');
  bindEffectPreview(root, signal);
  root.className = 'creator-page';
  host.replaceChildren(root);
  const current = () => host.contains(root) && !signal?.aborted;
  const draftsByWork = new Map();
  const artworkByDesign = new Map();
  let works;
  let available = true, accepting = true, community = false, simulation = false;
  let acceptingPublication = true;
  let drafts = lockedDraft ? [lockedDraft] : [];
  let nextOffset = null;
  let failed = false;
  let loadingWorks = false;
  let loadingDrafts = false;
  let saving = false;
  let feedback = '';
  let success = false;
  const conflicts = new Map();
  let selected = null;
  // Quay lại từ Studio sau khi bổ sung trường. Giữ nguyên metadata và phiên bản
  // tác phẩm để máy chủ vẫn phát hiện thay đổi đồng thời.
  if (lockedDraft?.resume?.designId === lockedDraft.id) {
    const edit = structuredClone(lockedDraft.resume);
    if (edit.designRevision !== lockedDraft.revision) {
      edit.designRevision = lockedDraft.revision;
      edit.rights = false;
    }
    selected = edit.id;
    draftsByWork.set(selected, edit);
  }

  function activeEdit() {
    if (!draftsByWork.has(selected)) {
      const edit = values(works?.find(work => work.id === selected), lockedDraft);
      draftsByWork.set(selected, edit);
    }
    return draftsByWork.get(selected);
  }

  function changedSinceSave(edit) {
    const original = values(works?.find(work => work.id === edit.id), lockedDraft);
    return JSON.stringify(edit) !== JSON.stringify(original);
  }
  onGuard?.(() => saving || changedSinceSave(activeEdit()));

  function showMissingFields(edit) {
    const note = root.querySelector('[data-work-missing]');
    if (!note) return;
    const missing = lockedDraft && edit.designRevision === lockedDraft.revision
      ? missingWorkFields(lockedDraft.cardStudio, edit.fields) : [];
    const submit = root.querySelector('[data-publish="submit"]');
    if (submit) submit.disabled = missing.length > 0 || changedSinceSave(edit);
    note.hidden = !missing.length && !submit?.disabled;
    note.textContent = c(missing.length ? 'workMissingFields' : 'workSaveBeforeReview');
    const shortcuts = root.querySelector('[data-work-corrections]');
    if (!onCorrect || !shortcuts) return;
    shortcuts.hidden = !missing.length;
    shortcuts.replaceChildren(...missing.map(field => {
      const button = node('button', { type: 'button', class: 'btn btn--outline', 'data-add-template-field': field,
        disabled: Boolean(artworkByDesign.get(edit.designId)?.submitting) },
        c(addFieldLabels[field]));
      button.addEventListener('click', () => {
        if (!saving && current() && !artworkByDesign.get(edit.designId)?.submitting) onCorrect(field, edit);
      });
      return button;
    }));
  }

  function artworkPath(designId) {
    return `/designs/creator/drafts/${encodeURIComponent(designId)}/artwork`;
  }

  function render({ focusFeedback = false, focusForm = false } = {}) {
    if (!current()) return;
    const focused = root.contains(document.activeElement) ? document.activeElement : null;
    const edit = activeEdit();
    const conflict = conflicts.get(selected);
    const artwork = artworkByDesign.get(edit.designId);
    const changed = latestDesignRevision(edit, drafts, artwork) !== edit.designRevision;
    const usedDrafts = new Set(works?.map(work => work.designId));
    const options = edit.id ? drafts.filter(draft => draft.id === edit.designId)
      : drafts.filter(draft => draft.id === edit.designId || !usedDrafts.has(draft.id));
    root.innerHTML = `<div class="${lockedDraft ? 'creator-publication__body' : 'creator-wrap creator-works'}">
      ${lockedDraft ? '' : `
      <a class="creator-back" href="/studio/creator" data-link>${icon('arrow-left', 17)} ${c('title')}</a>
      <header class="creator-works-hero">
        <div><h1>${c('worksTitle')}</h1><p>${c('worksLead')}</p>
          ${works && available ? `<div class="creator-actions">${action('libraryTitle', 'library', 'image', 'dark')}
            ${simulation ? action('bundlesTitle', 'manageBundles', 'layers') : ''}</div>` : ''}
        </div>
        <img src="/assets/stationery-kit/stickers/bouquet.webp" alt="" aria-hidden="true">
      </header>`}
      ${!accepting ? `<p class="creator-panel" role="status">${c('intakePaused')}</p>` : ''}
      ${feedback ? `<div class="creator-feedback" data-tone="${success ? 'success' : 'error'}" role="${success ? 'status' : 'alert'}" tabindex="-1">
        <p>${c(feedback)}</p>
        ${feedback === 'worksError' ? action('retry', 'retry', 'refresh', 'outline', loadingWorks) : ''}
      </div>` : ''}
      ${conflict ? `<section class="creator-panel creator-work-conflict" aria-labelledby="creator-work-latest">
        <h2 id="creator-work-latest" tabindex="-1">${c(conflict.ready ? 'workLatest' : 'workConflict')}</h2>
        ${conflict.ready ? `${conflict.work ? `<p><strong>${e(conflict.work.title)}</strong> · ${c('revision')} ${e(conflict.work.revision)}</p>` : ''}
          ${conflict.source ? `<p>${e(conflict.source.title)} · ${c('revision')} ${e(conflict.source.revision)}</p>` : ''}
          <div class="creator-actions">${action('keepDraft', 'keep', 'check')}${conflict.work ? action('useLatest', 'use', 'refresh') : ''}</div>`
          : action(loadingWorks || loadingDrafts ? 'worksLoading' : 'latest', 'refresh', 'refresh', 'outline', loadingWorks || loadingDrafts)}
      </section>` : ''}
      ${!available ? `<p class="creator-panel" role="status">${c('unavailable')}</p>` : loadingWorks && !works ? `<p class="creator-panel" role="status">${c('worksLoading')}</p>` : works ? `
      <div class="${lockedDraft ? 'creator-publication__form' : 'creator-work-grid'}">
        ${lockedDraft ? '' : `<section class="creator-panel creator-work-list" aria-labelledby="creator-work-list-title">
          <h2 id="creator-work-list-title">${c('worksList')}</h2>
          ${action('worksNew', 'new', 'pencil', 'outline', saving || !accepting)}
          ${works.length ? `<div class="creator-work-list__items">${works.map(work => workCard(work, work.id === selected)).join('')}</div>` : `<p>${c('worksEmpty')}</p>`}
        </section>`}
        <div>${workForm(edit, { options, loading: loadingDrafts, failed, nextOffset, conflict, saving, artwork, showArtwork: community, changed, lockedDraft, accepting })}
        ${community && edit.id ? publicationPanel(works.find(w => w.id === edit.id), { accepting: acceptingPublication }) : ''}</div>
      </div>` : ''}
    </div>`;
    showMissingFields(edit);
    if (focusFeedback) root.querySelector('.creator-feedback, #creator-work-latest')?.focus();
    else if (focusForm) root.querySelector(edit.id ? '#creator-work-title' : '#creator-work-design')?.focus();
    else if (focused?.id) root.querySelector(`#${focused.id}`)?.focus({ preventScroll: true });
  }

  async function loadArtwork(designId = activeEdit().designId, { preserveMessage = false } = {}) {
    if (!community || !designId || !current()) return;
    const view = artworkByDesign.get(designId) || { consents: new Set() };
    if (view.loading || view.submitting) return;
    artworkByDesign.set(designId, view);
    view.loading = true;
    view.error = false;
    if (!preserveMessage) view.message = '';
    if (activeEdit().designId === designId) render();
    try {
      const result = await api.get(artworkPath(designId), { signal });
      if (!current()) return;
      if (!Number.isSafeInteger(result.revision) || !Array.isArray(result.images)) throw new Error('Invalid artwork response');
      if (view.revision !== result.revision) view.consents.clear();
      view.revision = result.revision;
      view.images = result.images;
    } catch {
      if (current()) view.error = true;
    } finally {
      view.loading = false;
      if (current() && activeEdit().designId === designId) render();
    }
  }

  async function sendArtwork(assetId) {
    const edit = activeEdit();
    const { designId, designRevision } = edit;
    const view = artworkByDesign.get(designId);
    const image = view?.images?.find(item => item.assetId === assetId);
    if (!community || !view || view.loading || view.submitting || view.error || view.revision !== designRevision ||
      latestDesignRevision(edit, drafts, view) !== designRevision || !image || !canSubmitArtwork(image.status) || !view.consents.has(assetId)) return;
    view.submitting = true;
    view.message = '';
    render();
    try {
      await api.post(artworkPath(designId), { assetId, designRevision, confirmed: true }, { signal });
      if (!current()) return;
      view.consents.delete(assetId);
      view.message = 'artworkSubmitted';
      view.success = true;
    } catch {
      if (current()) {
        view.message = 'artworkSubmitError';
        view.success = false;
      }
    } finally {
      view.submitting = false;
      if (current()) {
        await loadArtwork(designId, { preserveMessage: true });
        if (activeEdit().designId === designId) root.querySelector('[data-artwork-message]')?.focus({ preventScroll: true });
      }
    }
  }

  async function loadWorks() {
    if (loadingWorks || !current()) return false;
    loadingWorks = true;
    render();
    try {
      const result = await api.get(worksPath, { signal });
      if (!current()) return false;
      if (lockedDraft && !works && !lockedDraft.resume) {
        const existing = result.works.find(work => work.designId === lockedDraft.id);
        selected = existing?.id ?? null;
      }
      works = result.works;
      community = result.flags?.publish;
      simulation = result.flags?.simulation;
      available = result.flags?.assets !== false;
      accepting = result.flags?.accepting !== false && result.flags?.profileIntake !== false;
      acceptingPublication = accepting && result.flags?.publicationIntake !== false;
      return true;
    } catch (error) {
      if (current()) {
        feedback = error.status === 401 ? 'signIn' : 'worksError';
        success = false;
      }
      return false;
    } finally {
      loadingWorks = false;
      render();
    }
  }

  let checking = false;
  async function refreshReviewStatus() {
    if (checking || !works || saving || loadingWorks || document.hidden || !current() ||
        document.activeElement?.matches('[data-work-form] input, [data-work-form] select')) return;
    checking = true;
    try {
      const result = await api.get(worksPath, { signal });
      if (!current() || saving || loadingWorks || JSON.stringify(result.works) === JSON.stringify(works)) return;
      for (const next of result.works) {
        const previous = works.find(work => work.id === next.id);
        const edit = draftsByWork.get(next.id);
        if (!previous || !edit || edit.expectedRevision !== previous.revision) continue;
        if (JSON.stringify({ ...values(previous), expectedRevision: next.revision }) === JSON.stringify(values(next)))
          edit.expectedRevision = next.revision;
      }
      works = result.works;
      render();
    } catch { /* Keep local form values when the review status cannot be refreshed. */ }
    finally { checking = false; }
  }

  async function loadDrafts(offset = 0) {
    if (lockedDraft) return true;
    if (loadingDrafts || !current()) return false;
    loadingDrafts = true;
    failed = false;
    render();
    try {
      const data = await api.get(offset ? `${draftPath}&offset=${offset}` : draftPath, { signal });
      if (!current()) return false;
      drafts = offset ? [...new Map([...drafts, ...data.designs].map(draft => [draft.id, draft])).values()] : data.designs;
      nextOffset = Number.isSafeInteger(data.nextOffset) ? data.nextOffset : null;
      return true;
    } catch {
      failed = true;
      return false;
    } finally {
      loadingDrafts = false;
      render();
    }
  }

  async function updateConflict() {
    const key = selected;
    const [loadedWorks, loadedDrafts] = await Promise.all([loadWorks(), loadDrafts()]);
    if (!current() || !loadedWorks || !loadedDrafts) return;
    const local = draftsByWork.get(key);
    conflicts.set(key, {
      ready: true,
      work: works.find(work => key ? work.id === key : work.designId === local.designId),
      source: drafts.find(draft => draft.id === local.designId),
    });
    render({ focusFeedback: true });
  }

  function resolveConflict(keep) {
    const conflict = conflicts.get(selected);
    if (!conflict?.ready) return;
    const local = activeEdit();
    const next = keep || !conflict.work ? local : values(conflict.work);
    next.id = conflict.work?.id ?? next.id;
    next.expectedRevision = conflict.work?.revision ?? 0;
    const revision = latestDesignRevision(next, drafts, artworkByDesign.get(next.designId));
    if (next.designRevision !== revision) {
      next.designRevision = revision;
      next.artworkIds = [];
      next.rights = false;
    }
    conflicts.delete(selected);
    draftsByWork.delete(selected);
    selected = next.id;
    draftsByWork.set(selected, next);
    feedback = keep ? 'keptDraft' : 'loadedLatest';
    success = true;
    render({ focusFeedback: true });
    void loadArtwork(next.designId);
  }

  async function save(event) {
    event.preventDefault();
    const active = activeEdit();
    const artwork = artworkByDesign.get(active.designId);
    if (!accepting || saving || conflicts.has(selected) || !active.rights || latestDesignRevision(active, drafts, artwork) !== active.designRevision ||
      community && artworkBlocked(active, artwork)) return;
    const body = { ...active, title: active.title.trim(), topic: active.topic.trim(), style: active.style.trim(), collection: active.collection.trim() };
    if (body.title.length < 2) {
      feedback = 'workSaveError';
      success = false;
      render({ focusFeedback: true });
      return;
    }
    saving = true;
    feedback = '';
    render();
    try {
      const { work } = await api.post(worksPath, body, { signal });
      if (!current()) return;
      works = works.some(item => item.id === work.id) ? works.map(item => item.id === work.id ? work : item) : [work, ...works];
      draftsByWork.delete(selected);
      selected = work.id;
      draftsByWork.set(selected, values(work));
      feedback = 'workSaved';
      success = true;
    } catch (error) {
      if (!current()) return;
      if (error.status === 409) conflicts.set(selected, { ready: false });
      feedback = error.status === 401 ? 'signIn' : error.status === 409 ? ''
        : error.code === 'CREATOR_SOURCE' ? 'workSourceError' : 'workSaveError';
      success = false;
    } finally {
      saving = false;
      render({ focusFeedback: true });
    }
  }

  root.addEventListener('input', event => {
    const input = event.target;
    const edit = activeEdit();
    if (['title', 'topic', 'style', 'collection'].includes(input.name)) edit[input.name] = input.value;
    if (input.name === 'rights') edit.rights = input.checked;
    if (input.name === 'field') {
      edit.fields = [...requiredFields, ...Array.from(input.form.querySelectorAll('[name="field"]:checked:not(:disabled)'), field => field.value)];
    }
    if (['title', 'topic', 'style', 'collection', 'field', 'rights'].includes(input.name)) showMissingFields(edit);
    if (input.name === 'artworkId' || input.name === 'artworkConsent') {
      const view = artworkByDesign.get(edit.designId);
      if (!view || view.error || view.loading || view.submitting || view.revision !== edit.designRevision) return;
      if (input.name === 'artworkId') {
        if (input.checked && edit.artworkIds.length < maxArtwork && eligibleArtwork(view).has(input.value)) {
          edit.artworkIds = [...new Set([...edit.artworkIds, input.value])];
        } else if (!input.checked) edit.artworkIds = edit.artworkIds.filter(id => id !== input.value);
      } else if (input.checked) view.consents.add(input.value);
      else view.consents.delete(input.value);
      render();
    }
    if (input.name === 'designId') {
      const source = drafts.find(draft => draft.id === input.value);
      edit.designId = source?.id ?? '';
      edit.designRevision = source?.revision ?? 0;
      edit.artworkIds = [];
      edit.rights = false;
      render();
      void loadArtwork();
    }
  }, { signal });
  root.addEventListener('submit', save, { signal });
  root.addEventListener('error', event => {
    if (event.target.matches('[data-work-cover]')) {
      event.target.removeAttribute('data-work-cover');
      event.target.src = '/assets/stationery-kit/stickers/love-letter.webp';
    }
  }, { capture: true, signal });
  root.addEventListener('click', event => {
    const button = event.target.closest('[data-work]');
    if (!button || saving) return;
    const actionName = button.dataset.work;
    if (actionName === 'publication') {
      saving = true;
      void publishAction(button, works.find(w => w.id === selected), api, signal).then(work => {
        if (!work || !current()) return;
        works = works.map(item => item.id === work.id ? work : item);
        activeEdit().expectedRevision = work.revision;
        feedback = '';
        saving = false;
        render();
      }).finally(() => { saving = false; });
      return;
    }
    if (actionName === 'library') openLibrary({ api, signal });
    if (actionName === 'manageBundles') void import('./bundles.js').then(({ openBundles }) => openBundles(button, { api, signal }));
    if (actionName === 'bundle') void openCreatorIntent({
      trigger: button, signal, sale: { api },
      access: () => api.get('/designs/creator/me', { signal }),
      onFree: () => root.querySelector('[data-work="publication"]')?.focus(),
      async proceed() {
        const { openBundles } = await import('./bundles.js');
        openBundles(button, { api, signal });
      },
    });
    if (actionName === 'price') {
      if (!simulation) return showPrice(button, signal);
      void import('./membership.js').then(({ openMembership }) => {
        if (signal.aborted || !button.isConnected) return;
        openMembership(button, { api, signal, work: works.find(item => item.id === selected),
          onChange(work) {
            if (!current()) return;
            works = works.map(item => item.id === work.id ? { ...item, ...work } : item);
            activeEdit().expectedRevision = work.revision;
            render();
            root.querySelector('[data-work=price]')?.focus();
          } });
      }).catch(() => showPrice(button, signal));
    }
    if (actionName === 'retry') { feedback = ''; void loadWorks(); }
    if (actionName === 'retryDrafts') void loadDrafts();
    if (actionName === 'more' && nextOffset !== null) void loadDrafts(nextOffset);
    if (actionName === 'refresh') void updateConflict();
    if (actionName === 'keep' || actionName === 'use') resolveConflict(actionName === 'keep');
    if (actionName === 'artworkRefresh') void loadArtwork();
    if (actionName === 'artworkSubmit') void sendArtwork(button.dataset.assetId);
    if (actionName === 'artworkRemoveMissing') {
      const edit = activeEdit();
      const view = artworkByDesign.get(edit.designId);
      if (!view?.images || view.loading || view.error || view.revision !== edit.designRevision) return;
      const eligible = eligibleArtwork(view);
      edit.artworkIds = edit.artworkIds.filter(id => eligible.has(id));
      render();
    }
    if (actionName === 'latestDraft') {
      const edit = activeEdit();
      const revision = latestDesignRevision(edit, drafts, artworkByDesign.get(edit.designId));
      if (revision !== edit.designRevision) {
        edit.designRevision = revision;
        edit.artworkIds = [];
        edit.rights = false;
        render({ focusForm: true });
        void loadArtwork();
      }
    }
    if (actionName === 'new' || actionName === 'edit') {
      selected = actionName === 'edit' ? button.dataset.id : null;
      feedback = '';
      render({ focusForm: true });
      void loadArtwork();
    }
  }, { signal });
  const unlocalize = onLocaleChange(() => current() ? render() : unlocalize());
  const timer = setInterval(() => {
    if (works?.some(work => work.status === 'pending')) void refreshReviewStatus();
  }, 15000);
  window.addEventListener('focus', () => void refreshReviewStatus(), { signal });
  signal?.addEventListener('abort', () => { unlocalize(); clearInterval(timer); }, { once: true });
  await Promise.all([loadWorks(), loadDrafts()]);
  if (lockedDraft) void loadArtwork();
}
