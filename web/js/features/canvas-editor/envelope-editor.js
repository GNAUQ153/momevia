import { node, trapDialog } from './dom.js';
import { t } from '../../core/i18n.js';
import { envelopeDraftSettings, ENVELOPE_TEXT_LIMITS } from '../../shared/canvas/envelope-studio.js';
import { createElement } from '../../shared/canvas/registry.js';
import { assetIds } from '../../shared/canvas/schema.js';

const CHANNEL = 'momevia-envelope-studio';
const FRAME = '/assets/envelope-studio/index.html?embedded=1';
const PHOTO_FIELDS = ['photoData', 'photoData2', 'photoData3'];
const PHOTO_NAMES = ['sender-envelope-photo', 'sender-envelope-photo-2', 'sender-envelope-photo-3'];
const EVENT_DETAILS = 'sender-envelope-event-details';

async function draftMedia(id, value) {
  const db = await new Promise((resolve, reject) => {
    const request = indexedDB.open('momevia-envelope-drafts', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('drafts');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction('drafts', value ? 'readwrite' : 'readonly');
      const store = transaction.objectStore('drafts');
      const request = value ? store.put(value, id) : store.get(id);
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}

export function envelopePhotoIds(document) {
  const photos = document.elements.filter(element => element.type === 'image');
  return PHOTO_NAMES.map(name => photos.find(photo => photo.name === name)?.props.assetId || null);
}

function updateCardElement(document, name, type, props, layout, title, localize) {
  let element = document.elements.find(element => element.name === name && element.type === type);
  if (!props) {
    if (element) {
      document.elements = document.elements.filter(item => item !== element);
      for (const scene of document.scenes) scene.elementIds = scene.elementIds.filter(id => id !== element.id);
    }
    return;
  }
  if (!element) {
    element = createElement(type, { name, layout, props }, localize);
    const scene = document.scenes.find(item => item.elementIds.includes(title?.id)) || document.scenes[1] || document.scenes[0];
    document.elements.push(element);
    scene.elementIds.push(element.id);
  } else {
    Object.assign(element.layout, layout);
    Object.assign(element.props, props);
  }
}

export function applyEnvelopeChanges(draft, { state, colors }, photoIds) {
  const { document } = draft;
  const invitation = state.mode === 'invitation';
  const cardTitle = invitation ? state.event : state.title;
  const title = document.elements.find(element => element.type === 'text' && element.accessibility.role === 'heading' && !element.props.textBinding);
  const envelope = document.elements.find(element => element.type === 'envelope');
  const previousPhotos = new Set(envelopePhotoIds(document));
  document.envelopeStudio = envelopeDraftSettings(state);
  draft.title = cardTitle.trim() || draft.title;
  document.bindings.recipientName.value = state.to;
  document.bindings.senderName.value = state.from;
  document.bindings.message.value = invitation ? state.invite.trim() || cardTitle : state.message;
  if (title) title.props.text = cardTitle;
  if (envelope) {
    envelope.props.color = colors.envelope;
    envelope.props.sealColor = colors.seal;
  }
  const response = document.elements.find(element => element.type === 'reply');
  if (response) response.visible = state.response;
  const eventDetails = [state.date, state.time, state.place, state.schedule].filter(Boolean).join('\n');
  updateCardElement(document, EVENT_DETAILS, 'text', invitation && eventDetails ? { text: eventDetails, fontSize: 19, align: 'center' } : null,
    { x: 25, y: 464, width: 340, height: 82 }, title, t);
  const count = state.photoLayout || 1;
  const width = count === 1 ? 160 : count === 2 ? 130 : 102;
  const gap = 12;
  const left = (390 - (count * width + (count - 1) * gap)) / 2;
  PHOTO_NAMES.forEach((name, index) => {
    const assetId = photoIds[index];
    const props = assetId ? { assetId, caption: state['photoCaption28_' + (index + 1)] || (index === 0 ? state.photoCaption : '') } : null;
    updateCardElement(document, name, 'image', props,
      { x: left + index * (width + gap), y: 120, width, height: count === 1 ? 170 : 140 }, title, t);
    if (assetId && !document.assets.some(asset => asset.assetId === assetId)) document.assets.push({ kind: 'image', assetId });
  });
  const usedAssets = new Set(assetIds(document));
  document.assets = document.assets.filter(asset => !previousPhotos.has(asset.assetId) || usedAssets.has(asset.assetId));
}

function encodePhoto(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error);
    reader.onload = () => resolve(reader.result);
    reader.readAsDataURL(blob);
  });
}

async function readyPhoto(assetUrl, signal) {
  const response = await fetch(assetUrl, { signal });
  if (!response.ok) throw new Error(t('editor.envelope.failure'));
  return encodePhoto(await response.blob());
}

export async function openEnvelopeEditor({
  key, seed, initialPhotoIds, assetUrl, uploadPhoto, saveCanvas, publish, exit, message, signal, onClose, onDirty,
}) {
  let media;
  try { media = await draftMedia(key); }
  catch { /* Local media is optional when resuming a server draft. */ }
  let photoIds = initialPhotoIds;
  let photos = await Promise.all(PHOTO_FIELDS.map((field, index) =>
    photoIds[index] ? readyPhoto(assetUrl(photoIds[index]), signal) : media?.[field] || ''));
  if (signal.aborted) return;

  const frame = node('iframe', { title: message('editor.envelope.title'), src: FRAME });
  const dialog = node('dialog', { class: 'editor-envelope-dialog', 'aria-label': message('editor.envelope.title') }, frame);
  const lifetime = new AbortController();
  let saving = false;
  const pendingPhotos = new Map();

  function send(type, fields = {}) {
    frame.contentWindow?.postMessage({ channel: CHANNEL, type, ...fields }, location.origin);
  }

  async function persistPhoto(data, index) {
    if (!data) return null;
    if (data === photos[index] && photoIds[index]) return photoIds[index];
    let pending = pendingPhotos.get(index);
    if (pending?.data !== data) {
      pending = { data, mutationId: crypto.randomUUID() };
      pendingPhotos.set(index, pending);
    }
    pending.assetId ??= await uploadPhoto(data, pending.mutationId);
    return pending.assetId;
  }

  frame.addEventListener('load', () => {
    send('init', {
      state: { ...seed, ...media, ...Object.fromEntries(PHOTO_FIELDS.map((field, index) => [field, photos[index]])) },
      limits: ENVELOPE_TEXT_LIMITS,
      labels: Object.fromEntries(['save', 'publish', 'saved', 'exit', 'to', 'from', 'localMedia', 'content', 'photoHint'].map(key => [key, t('editor.envelope.' + key)])),
    });
  }, { signal: lifetime.signal });
  window.addEventListener('message', async event => {
    const data = event.data;
    if (event.origin !== location.origin || event.source !== frame.contentWindow || data?.channel !== CHANNEL) return;
    if (data.type === 'dirty') onDirty(data.dirty === true);
    if (data.type === 'exit' && !saving) await exit();
    if (data.type !== 'save' || saving) return;
    saving = true;
    try {
      const { state } = data.snapshot;
      const count = state.photo ? state.photoLayout || 1 : 0;
      const nextPhotos = PHOTO_FIELDS.map(field => state[field] || '');
      // The existing asset endpoint limits concurrent image decoding.
      const nextPhotoIds = [];
      for (const [index, value] of nextPhotos.entries()) {
        nextPhotoIds.push(index < count ? await persistPhoto(value, index) : null);
      }
      const mediaFields = ['materialData', 'materialOrigin', 'cardMaterialData', 'audio', 'audioName', 'videoData', 'videoName'];
      const nextMedia = Object.fromEntries(mediaFields.map(field => [field, state[field]]));
      // Retain unused attachments on this browser without exposing them on the shared card.
      PHOTO_FIELDS.forEach((field, index) => {
        if (index >= count && nextPhotos[index]) nextMedia[field] = nextPhotos[index];
      });
      if (Object.values(nextMedia).some(Boolean) || media) {
        await draftMedia(key, nextMedia);
        media = nextMedia;
      }
      await saveCanvas(data.snapshot, nextPhotoIds);
      photos = nextPhotos;
      photoIds = nextPhotoIds;
      pendingPhotos.clear();
      onDirty(false);
      send('committed');
      if (data.publish) await publish();
      if (!signal.aborted) send('saved');
    } catch (error) {
      send('error', { text: error.message || t('editor.envelope.failure') });
    } finally {
      saving = false;
    }
  }, { signal: lifetime.signal });

  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    event.stopImmediatePropagation();
  }, { signal: lifetime.signal });
  document.body.append(dialog);
  trapDialog(dialog, onClose, { signal, lifetime });
}
