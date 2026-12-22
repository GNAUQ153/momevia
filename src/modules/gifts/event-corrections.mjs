import { localizedError } from '../../shared/http.mjs';
import { requireActiveGift } from './access.mjs';
import { interactionKinds } from '../../../web/js/shared/canvas/interactions.js';
import {
  invitationDateText, invitationSlots, invitationVenue, publicInvitation, INVITATION_VENUE_LIMIT,
} from '../../../web/js/shared/canvas/scene/invitation.js';

export const eventVersion = gift => gift.eventCorrections?.at(-1)?.version || 0;

export function effectiveInvitation(gift) {
  const revision = gift.eventCorrections?.at(-1);
  return revision?.event || publicInvitation(gift.documentSnapshot);
}

export function eventClockIds(design) {
  const mapped = design.provenance?.slotMap?.elements?.['event-countdown'] || 'event-countdown';
  return design.document.elements.filter(e => e.type === 'interaction' &&
    (e.props.clockSource === 'invitation' || (e.id === mapped && e.props.kind === 'event-countdown'))).map(e => e.id);
}

const isClock = layer => layer.type === 'interaction' && interactionKinds[layer.props.kind]?.clock === true;
const sameSchedule = (a, b) => a.eventAt === b.eventAt && a.timeZone === b.timeZone;

export function unknownClockLayers(gift) {
  if (Array.isArray(gift.eventClockIds) || !gift.documentSnapshot?.invitation) return [];
  const doc = gift.documentSnapshot;
  const layers = new Map(doc.elements.filter(el => isClock(el) && el.props.clockSource !== 'invitation').map(el => [el.id, el]));
  return doc.scenes.flatMap((scene, sceneIndex) => scene.elementIds.flatMap((id, index) => {
    const layer = layers.get(id);
    return layer ? [{ id, scene: scene.name, sceneNumber: sceneIndex + 1, layerNumber: index + 1,
      label: layer.name || layer.props.entries?.[0]?.heading || layer.accessibility?.label || layer.props.kind }] : [];
  }));
}

export function unresolvedCorrectedSchedule(gift) {
  if (!eventVersion(gift) || Array.isArray(gift.eventClockIds)) return false;
  const original = publicInvitation(gift.documentSnapshot);
  return Boolean(original && !sameSchedule(original, effectiveInvitation(gift)));
}

export function effectiveSnapshot(gift) {
  const original = gift.documentSnapshot;
  if (!original || !eventVersion(gift)) return original;
  const doc = structuredClone(original);
  const event = effectiveInvitation(gift);
  const slots = invitationSlots(doc);
  slots.date.props.text = invitationDateText(event.eventAt, event.timeZone);
  slots.venue.props.text = event.venue;
  Object.assign(doc.invitation, { eventAt: event.eventAt, timeZone: event.timeZone });
  for (const el of doc.elements) {
    if (el.type !== 'interaction') continue;
    const p = el.props;
    const linked = Array.isArray(gift.eventClockIds) ? gift.eventClockIds.includes(el.id) : p.clockSource === 'invitation';
    if (linked) Object.assign(p, { eventAt: event.eventAt, timeZone: event.timeZone });
  }
  return doc;
}

function checkedInput(body) {
  const keys = ['mutationId', 'expectedVersion', 'eventAt', 'timeZone', 'venue'];
  if (!body || typeof body !== 'object' || Array.isArray(body) ||
    Object.keys(body).some(k => !keys.includes(k) && !['selectedClockIds','confirmClockLinks'].includes(k)) || !keys.every(key => Object.hasOwn(body, key)) ||
    (Object.hasOwn(body, 'confirmClockLinks') && (body.confirmClockLinks !== true || Object.hasOwn(body, 'selectedClockIds'))) ||
    (Object.hasOwn(body, 'selectedClockIds') && (!Array.isArray(body.selectedClockIds) || body.selectedClockIds.length > 400 ||
      body.selectedClockIds.some(id => typeof id !== 'string' || !/^[\w-]{1,128}$/.test(id)) ||
      new Set(body.selectedClockIds).size !== body.selectedClockIds.length)) ||
    typeof body.mutationId !== 'string' || !/^[a-zA-Z0-9_-]{16,64}$/.test(body.mutationId) ||
    !Number.isSafeInteger(body.expectedVersion) || body.expectedVersion < 0 ||
    typeof body.eventAt !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:00\.000Z$/.test(body.eventAt) ||
    !Number.isFinite(Date.parse(body.eventAt)) || new Date(body.eventAt).toISOString() !== body.eventAt ||
    typeof body.timeZone !== 'string' || body.timeZone.length > 65 || !/^[A-Za-z][\w+-]*(?:\/[\w+-]+)*$/.test(body.timeZone) ||
    typeof body.venue !== 'string' || !body.venue.trim() || body.venue.length > INVITATION_VENUE_LIMIT ||
    /[\u0000-\u001f\u007f]/.test(body.venue)) throw localizedError(422, 'gift.correction.invalid');
  try { new Intl.DateTimeFormat('en', { timeZone: body.timeZone }); }
  catch { throw localizedError(422, 'gift.correction.invalid'); }
  const venue = invitationVenue({ props: { text: body.venue.normalize('NFC') } });
  if (!venue || venue.length > INVITATION_VENUE_LIMIT) throw localizedError(422, 'gift.correction.invalid');
  return { eventAt: body.eventAt, timeZone: body.timeZone, venue };
}

const sameEvent = (left, right) => sameSchedule(left, right) && left.venue === right.venue;

// Caller holds the same gift write lock used by revoke, renew, and RSVP.
export function correctEvent(gift, ownerId, body, now = Date.now(), recoveredIds = null) {
  if (gift.userId !== ownerId) throw localizedError(404, 'errors.gift.notFound');
  requireActiveGift(gift);
  const current = effectiveInvitation(gift);
  if (!current) throw localizedError(422, 'gift.correction.invalid');
  const event = checkedInput(body);
  const selected = body.selectedClockIds?.slice().sort();
  const history = gift.eventCorrections || [];
  const prior = history.find(item => item.mutationId === body.mutationId);
  if (prior) {
    if (prior.expectedVersion !== body.expectedVersion || !sameEvent(prior.event, event) ||
      JSON.stringify(prior.selectedClockIds) !== JSON.stringify(selected) || prior.confirmClockLinks !== body.confirmClockLinks)
      throw localizedError(409, 'gift.correction.conflict');
    return { eventVersion: prior.version, invitation: prior.event, replayed: true };
  }
  if (eventVersion(gift) !== body.expectedVersion) throw localizedError(409, 'gift.correction.conflict');
  if (Date.parse(current.eventAt) <= now) throw localizedError(409, 'gift.correction.closed');
  if (Date.parse(event.eventAt) <= now || Date.parse(event.eventAt) >= Date.parse(gift.expiresAt))
    throw localizedError(422, 'gift.correction.invalid');
  const scheduleChanged = !sameSchedule(current, event);
  const same = sameEvent(current, event);
  const resolvingPrevious = same && unresolvedCorrectedSchedule(gift);
  let links = gift.eventClockIds ?? recoveredIds;
  if (body.confirmClockLinks && (!resolvingPrevious || recoveredIds == null))
    throw localizedError(409, 'gift.correction.conflict');
  if (scheduleChanged || resolvingPrevious) {
    const unknown = links == null ? unknownClockLayers(gift) : [];
    if (unknown.length) {
      if (!selected) throw localizedError(422, 'gift.correction.clockRequired');
      const candidates = new Set(unknown.map(layer => layer.id));
      if (selected.some(id => !candidates.has(id))) throw localizedError(422, 'gift.correction.clockInvalid');
      links = [...gift.documentSnapshot.elements.filter(el => isClock(el) && el.props.clockSource === 'invitation').map(el => el.id), ...selected];
    } else {
      if (selected || (same && !body.confirmClockLinks)) throw localizedError(409, 'gift.correction.conflict');
      links ??= gift.documentSnapshot.elements.filter(el => isClock(el) && el.props.clockSource === 'invitation').map(el => el.id);
    }
  } else if (same || selected) throw localizedError(422, 'gift.correction.invalid');
  const revision = { version: body.expectedVersion + 1, expectedVersion: body.expectedVersion,
    mutationId: body.mutationId, ownerId, updatedAt: new Date(now).toISOString(), event,
    ...(selected ? { selectedClockIds: selected } : {}), ...(body.confirmClockLinks ? { confirmClockLinks: true } : {}) };
  if (links != null && !Array.isArray(gift.eventClockIds)) gift.eventClockIds = links;
  (gift.eventCorrections ||= []).push(revision);
  return { eventVersion: revision.version, invitation: event, replayed: false };
}
