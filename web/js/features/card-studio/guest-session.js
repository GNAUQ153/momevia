import { message, t } from '../../core/i18n.js';
import { icon } from '../../ui/icons.js';
import { validateDocument } from '../../shared/canvas/index.js';
import { forgetRemovedPrints } from '../../shared/card-studio/media/paper-prints.js';
import { forgetRemovedStickers } from '../../shared/card-studio/stickers.js';
import { node, trapDialog } from '../../ui/editor-dom.js';
import { trackCardStart, trackTrialEdit } from '../analytics/journey.js';
import { createGuestDesign, guestCatalogAssetUrl, claimGuestDesign } from './guest-design.js';
import { readGuestDraft, removeGuestDraft, writeGuestDraft } from './guest-storage.js';

function choose(signal, title, hint, choices, fallback) {
  return new Promise(resolve => {
    const [primary, ...secondary] = choices;
    const choiceButton = ([value, key], style) => node('button', {
      type: 'button', class: 'guest-prompt__' + style, 'data-guest-choice': value,
    }, message(key));
    const mainAction = choiceButton(primary, 'primary');
    mainAction.insertAdjacentHTML('beforeend', icon('arrow', 18));
    const register = secondary.find(([value]) => value === 'register');
    const other = secondary.filter(choice => choice !== register);
    const dialog = node('dialog', {
      class: 'guest-prompt', 'aria-labelledby': 'guest-title', 'aria-describedby': 'guest-hint',
    },
    node('div', { class: 'guest-prompt__art', 'aria-hidden': 'true' },
      node('img', { src: '/assets/stationery-kit/stickers/love-letter.webp', alt: '', width: 80, height: 80 })),
    node('h2', { id: 'guest-title', tabindex: '-1', autofocus: '' }, message(title)),
    node('p', { id: 'guest-hint' }, message(hint)),
    mainAction,
    register ? node('div', { class: 'guest-prompt__signup' },
      node('span', {}, message('auth.login.noAccount')), choiceButton(register, 'register')) : null,
    node('div', { class: 'guest-prompt__footer' }, ...other.map(choice => choiceButton(choice, 'secondary'))));
    document.body.append(dialog);
    let result = fallback;
    const close = trapDialog(dialog, () => resolve(result), { signal });
    if (fallback === 'stay') {
      const dismiss = node('button', { type: 'button', class: 'guest-prompt__close', 'aria-label': message('common.actions.close') });
      dismiss.innerHTML = icon('close', 19);
      dismiss.addEventListener('click', close);
      dialog.append(dismiss);
    }
    dialog.addEventListener('click', event => {
      const choice = event.target.closest('[data-guest-choice]');
      if (!choice) return;
      result = choice.dataset.guestChoice;
      close();
    });
  });
}

const storageError = () => new Error(t('guestDraft.storage'));
const unavailable = () => new Error(t('guestDraft.unavailable'));

async function readMatching(id, cardMode, cardSet) {
  const draft = await readGuestDraft(id).catch(() => { throw storageError(); });
  if (!draft || draft.cardMode !== cardMode || draft.cardSet !== cardSet) throw unavailable();
  // Bản nháp khách lưu trước khi gỡ Da cá sấu: đổi về mặc định để mở lại được.
  forgetRemovedPrints(draft.document?.cardStudio);
  // Bản nháp khách có sticker Pixel art (đã gỡ 02/01/2027): bỏ các sticker đó để mở lại được.
  forgetRemovedStickers(draft.document?.cardStudio);
  validateDocument(draft.document);
  return draft;
}

export async function claimLocalDraft({ intent, ownerId, cardMode, cardSet, request, signal }) {
  const draft = await readMatching(intent.id, cardMode, cardSet);
  if (intent.action === 'recover' && !draft.ownerId) throw unavailable();
  if (draft.ownerId && draft.ownerId !== ownerId) throw new Error(t('trial.otherPending'));
  signal.throwIfAborted();
  // Bind before the first network write. Retries must belong to the same account.
  if (!draft.ownerId) {
    draft.ownerId = ownerId;
    await writeGuestDraft(draft).catch(error => {
      if (error.name === 'InvalidStateError') throw new Error(t('trial.otherPending'));
      throw storageError();
    });
  }
  signal.throwIfAborted();
  return claimGuestDesign({ draft, ownerId, request });
}

export { removeGuestDraft };

// The site's image policy allows data URLs, while audio and video can use object URLs.
function mediaUrl({ body, type }) {
  if (!type.startsWith('image/')) return URL.createObjectURL(body);
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(body);
  });
}

export async function openGuestDraft({ intent, cardMode, cardSet, catalogSets, title, signal }) {
  // Only this editor's history entry may resume a guest session, e.g. after cancelling login.
  const id = intent?.id;
  signal.throwIfAborted();
  const draft = id ? await readMatching(id, cardMode, cardSet)
    : createGuestDesign({ id: crypto.randomUUID(), title, cardMode, cardSet, catalogSets });
  if (draft.ownerId) throw new Error(t('trial.otherPending'));
  signal.throwIfAborted();
  return draft;
}

export async function guestSession({ draft, store, signal, markStatus, authenticate, warn }) {
  const urls = new Map();
  const assets = new Map(draft.assets.map(asset => [asset.id, asset]));
  const revoke = () => {
    for (const url of urls.values()) if (url.startsWith('blob:')) URL.revokeObjectURL(url);
  };
  signal.addEventListener('abort', revoke, { once: true });
  async function prepare(asset) {
    const url = await mediaUrl(asset);
    urls.set(asset.id, url);
    if (signal.aborted) revoke();
    signal.throwIfAborted();
    assets.set(asset.id, asset);
    return asset.id;
  }
  for (const asset of draft.assets) await prepare(asset);
  signal.throwIfAborted();
  history.replaceState({ ...history.state, guest: { id: draft.id } }, '', location.href);
  let edited = Boolean(draft.edited), busy = false, leaving = false;
  let pending, queued = false, failure, timer, deadline;
  const feedback = () => {
    const saving = queued || pending;
    if (!signal.aborted) markStatus(failure || (saving ? 'guestDraft.pending' : 'guestDraft.local'),
      failure ? 'warning' : saving ? 'pending' : 'guest');
  };
  function clearTimers() {
    clearTimeout(timer);
    clearTimeout(deadline);
    timer = deadline = undefined;
  }
  function flush() {
    clearTimers();
    if (queued && !pending) {
      pending = (async () => {
        while (queued) {
          queued = false;
          const value = store.get();
          const used = new Set(value.document.assets.map(item => item.assetId));
          const media = [...assets.values()].filter(asset => used.has(asset.id));
          try {
            draft.savedAt = await writeGuestDraft({ ...draft, ...value, assets: media, edited });
            failure = undefined;
          } catch (error) {
            failure = error.name === 'QuotaExceededError' ? 'guestDraft.quota'
              : error.name === 'InvalidStateError' ? 'guestDraft.conflict' : 'guestDraft.storage';
          }
        }
      })().finally(() => { pending = null; feedback(); });
      feedback();
    }
    return pending;
  }
  const unsubscribe = store.subscribe(() => {
    if (leaving) return;
    edited = true;
    trackTrialEdit(draft.id, draft.cardMode);
    queued = true;
    // Bound the delay even during continuous typing. A write in progress drains its own queue.
    if (pending) return;
    clearTimeout(timer);
    timer = setTimeout(flush, 300);
    deadline ??= setTimeout(flush, 1200);
    feedback();
  });
  signal.addEventListener('abort', () => { unsubscribe(); void flush(); }, { once: true });
  document.addEventListener('visibilitychange', () => { if (document.hidden) void flush(); }, { signal });
  globalThis.addEventListener('pagehide', flush, { signal });
  globalThis.addEventListener('beforeunload', flush, { signal });
  if (!draft.savedAt) {
    trackCardStart(draft.id, draft.cardMode);
    queued = true;
    void flush();
  }
  async function prompt(action, resume, returnTo) {
    if (busy || signal.aborted) return;
    busy = true;
    try {
      const exit = action === 'leave';
      await flush();
      if (signal.aborted) return;
      const options = [['login', exit ? 'guestDraft.loginSave' : 'shell.pages.login'],
        ['register', 'auth.register.switch'], ['stay', 'guestDraft.continue']];
      if (exit) options.push(['delete', 'guestDraft.discard']);
      const community = action === 'community';
      const result = await choose(signal, exit ? 'guestDraft.leave' : action === 'publish' ? 'guestDraft.publish'
        : community ? 'creator.publishTemplate' : 'guestDraft.login',
        failure || (exit ? 'guestDraft.leaveHint' : community ? 'creator.publishAfterSignIn' : 'guestDraft.hint'), options, 'stay');
      if (signal.aborted || result === 'stay') return;
      if (result === 'delete') {
        const confirmed = await choose(signal, 'guestDraft.confirmDelete', 'guestDraft.deleteHint',
          [['stay', 'guestDraft.continue'], ['confirm-delete', 'guestDraft.discard']], 'stay');
        if (signal.aborted || confirmed !== 'confirm-delete') return;
        // Discard only this tab's version. A different tab may have saved or claimed it.
        if (draft.savedAt) await removeGuestDraft(draft.id, null, draft.savedAt).catch(error => {
          if (error.name !== 'InvalidStateError') throw storageError();
        });
        if (signal.aborted) return;
        history.replaceState({ ...history.state, guest: undefined }, '', location.href);
      } else {
        if (failure) queued = true;
        await flush();
        if (failure) throw new Error(t(failure));
      }
      if (signal.aborted) return;
      leaving = true;
      if (result === 'delete') return resume();
      const params = new URLSearchParams({ type: draft.cardMode });
      if (draft.cardSet) params.set('selectedSet', draft.cardSet);
      authenticate('/design/new?' + params, { id: draft.id, action, ...(exit && { returnTo }) }, result);
    } catch (error) {
      leaving = false;
      warn(error);
    } finally { busy = false; }
  }
  return {
    prompt, feedback,
    get dirty() { return edited && !leaving; },
    assetUrl: id => urls.get(id) || guestCatalogAssetUrl(draft, id),
    addAsset: (endpoint, type, body, headers) => prepare({
      id: crypto.randomUUID(), endpoint, type, body: new Blob([body], { type }), headers,
    }),
  };
}
