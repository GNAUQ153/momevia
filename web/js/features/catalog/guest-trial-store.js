import { guestTrialTemplates, validTrialText } from '../../shared/guest-trial.js';

const key = 'momevia:guest-trial:v1';
const uuid = /^[\da-f]{8}-[\da-f]{4}-[1-8][\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i;

export function trialPath(templateId) {
  if (!guestTrialTemplates.includes(templateId)) throw new Error('Unknown trial template');
  return `/create/${templateId}?mode=trial`;
}

export function newGuestTrial(source, ownerId = null, bindings = { recipientName: '', senderName: '', message: '' }) {
  return { source, bindings, mutationId: crypto.randomUUID(), ownerId, pending: false };
}

export function readGuestTrial(storage) {
  const raw = storage.getItem(key);
  if (!raw) return null;
  const value = JSON.parse(raw);
  if (!uuid.test(value?.mutationId) || !guestTrialTemplates.includes(value.source?.templateId) ||
      value.source.kind !== 'template' || !uuid.test(value.source.templateVersionId) ||
      (value.saveId !== undefined && !uuid.test(value.saveId)) ||
      !validTrialText(value.bindings) || typeof value.pending !== 'boolean' ||
      !(value.ownerId === null || typeof value.ownerId === 'string') || (value.pending && !value.ownerId))
    throw new Error('Invalid saved trial');
  return value;
}

export function writeGuestTrial(storage, trial) {
  storage.setItem(key, JSON.stringify(trial));
}

export function clearGuestTrial(storage, mutationId) {
  if (readGuestTrial(storage)?.mutationId === mutationId) storage.removeItem(key);
}

// Browsers copy sessionStorage when duplicating a tab. Both tabs may continue
// the same trial, but their first confirmed writes are independent. Once sent,
// both copies of an uncertain write must replay the original key and payload.
export function beginGuestClaim(trial, ownerId) {
  if (!ownerId || (trial.pending && trial.ownerId !== ownerId)) throw new Error('Unconfirmed trial owner');
  return trial.pending ? trial : { ...trial, ownerId, pending: true, saveId: crypto.randomUUID() };
}

export function claimPayload(trial, ownerId) {
  if (!ownerId || trial.ownerId !== ownerId || !trial.pending) throw new Error('Unconfirmed trial owner');
  return { mutationId: trial.saveId || trial.mutationId, source: trial.source, trialBindings: trial.bindings, trialOwnerId: ownerId,
    ...(trial.saveId ? { trialId: trial.mutationId } : {}),
    ...(trial.trialPreview ? { trialPreview: trial.trialPreview } : {}) };
}
