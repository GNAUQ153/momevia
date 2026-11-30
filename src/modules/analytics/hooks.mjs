import { receiptFor } from '../gifts/recipients.mjs';
import { sourceCard, randomId } from './service.mjs';

export const sessionFrom = req => req.headers['sec-fetch-site'] === 'same-origin' && req.headers.origin
  ? req.headers['x-momevia-journey-session'] : undefined;
export function recordDraft(service, req, result, input) {
  const design = result.design;
  if (design?.purpose === 'creator') return;
  const sourceTrial = input?.trialId ?? input?.mutationId;
  const trial = input?.trialBindings && randomId(sourceTrial) && req.headers['x-momevia-journey-trial'] === sourceTrial
    ? sourceTrial : null;
  service.analytics?.record('draft_created', design.id, sourceCard(design), {
    session: sessionFrom(req), related: trial, at: design.createdAt,
  });
  if (trial) service.analytics?.record('draft_saved', design.id, sourceCard(design), { at: design.createdAt });
}

export function recordGiftResponse(service, req, slug, type, { id, token, at } = {}) {
  const session = sessionFrom(req);
  if (!randomId(session)) return;
  service.analytics?.run(async () => {
    const gift = await service.validateSlug(slug);
    // The committed operation identifies a retry even if its browser session has changed.
    const operation = type === 'rsvp_sent' ? receiptFor(gift, token)?.id : id;
    if (typeof operation !== 'string' || !/^[a-f\d-]{36}$/i.test(operation) || !at) return;
    const committed = type === 'rsvp_sent' ? operation + ':' + at : operation;
    await service.analytics.write(type, gift.id, sourceCard(gift), { session, operation: committed, at });
  });
}
