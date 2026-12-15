import { HttpError, parseJson, sendJson, localizedError } from '../../shared/http.mjs';
import { RateLimiter } from '../../shared/rate-limit.mjs';
import { requireGiftPermission } from '../gifts/access.mjs';
import { readGiftGrant, requireGiftGrant } from '../gifts/password.mjs';
import { receiptFor } from '../gifts/recipients.mjs';
import { cardTypes } from './report.mjs';
import { TRAFFIC_DEVICES, TRAFFIC_LANDINGS, TRAFFIC_SOURCES, validTrafficDetail } from '../../../web/js/shared/site-traffic.js';
import { sourceCard, uuid, randomId } from './service.mjs';
import { sessionFrom } from './hooks.mjs';

const actions = ['link_copied', 'share_opened', 'share_completed', 'image_downloaded'];
const invalid = () => new HttpError(400, 'Invalid journey observation.');
function fields(body, names) {
  if (Object.keys(body).length !== names.length || names.some(name => !Object.hasOwn(body, name))) throw invalid();
}

export function registerJourneyRoutes({ analytics, designs, gifts, resolveUser }) {
  const total = new RateLimiter({ limit: 600, windowMs: 60000, maxKeys: 1 });
  const sessions = new RateLimiter({ limit: 60, windowMs: 60000 });
  function accept(req, res) {
    if (!analytics?.enabled) {
      res.setHeader('x-momevia-journey', 'disabled');
      return false;
    }
    if (req.headers['sec-fetch-site'] !== 'same-origin' || !req.headers.origin) return false;
    const id = sessionFrom(req);
    const key = randomId(id) ? id.toLowerCase() : 'invalid';
    // A throttled session must not consume the shared quota on retries.
    const retry = Math.max(total.retryAfterSeconds('total'), sessions.retryAfterSeconds(key));
    if (retry) {
      res.setHeader('Retry-After', String(retry));
      throw localizedError(429, 'errors.rateLimit');
    }
    total.consume('total');
    sessions.consume(key);
    if (key === 'invalid') throw invalid();
    return true;
  }
  async function done(res, observation) {
    if (await observation === false) {
      res.setHeader('Retry-After', '1');
      throw localizedError(503, 'errors.unavailable');
    }
    sendJson(res, 200, {});
  }
  designs.router.on('POST', '/journey', async ({ req, res }) => {
    if (!accept(req, res)) return done(res);
    const body = await parseJson(req, 512);
    const session = sessionFrom(req);
    if (body.type === 'visit') {
      fields(body, ['type']);
      return done(res, analytics.record('visit', session));
    } else if (['sale_seen', 'sale_clicked', 'sale_quote'].includes(body.type)) {
      fields(body, ['type', 'id']);
      if (!randomId(body.id)) throw invalid();
      const actor = await resolveUser(req, undefined, false).catch(() => null);
      if (actor?.role !== 'admin') {
        const config = await designs.service.cardPlans.publicConfig();
        if (!config.purchasePaused && config.sale?.id === body.id)
          return done(res, analytics.record(body.type, body.id, 'unspecified', { session }));
      }
    } else if (body.type === 'site_visit') {
      fields(body, ['type', 'visitor', 'source', 'detail', 'device', 'landing', 'returning']);
      const { visitor, source, detail, device, landing, returning } = body;
      if (!randomId(visitor) || !TRAFFIC_SOURCES.includes(source) || !TRAFFIC_DEVICES.includes(device)
        || !TRAFFIC_LANDINGS.includes(landing) || typeof returning !== 'boolean'
        || (detail !== null && (source !== 'other' || !validTrafficDetail(detail)))) throw invalid();
      // Lượt vào của Admin không tính vào số khách.
      const actor = await resolveUser(req, undefined, false).catch(() => null);
      if (actor?.role !== 'admin') return done(res, analytics.recordSiteVisit({ session, visitor, source, detail, device, landing, returning }));
    } else if (body.type === 'trial_edited' || body.type === 'card_started') {
      fields(body, ['type','id','card']);
      if (!randomId(body.id) || !cardTypes.includes(body.card)) throw invalid();
      if (body.type === 'card_started' && body.card === 'unspecified') throw invalid();
      return done(res, analytics.record(body.type, body.id, body.card, { session }));
    } else {
      fields(body, ['type','id']);
      if (!uuid(body.id) || !(actions.includes(body.type) || body.type === 'edit_started')) throw invalid();
      const actor = await resolveUser(req);
      if (body.type === 'edit_started') {
        const design = await designs.service.get(actor, body.id);
        if (design.provenance?.purpose !== 'creator') return done(res, analytics.record(body.type, design.id, sourceCard(design), { session }));
      } else {
        const gift = await gifts.service.giftsRepo.get(body.id);
        if (!gift || gift.userId !== actor.sub) throw localizedError(404, 'errors.gift.notFound');
        return done(res, analytics.record(body.type, gift.id, sourceCard(gift)));
      }
    }
    return done(res);
  });
  gifts.router.on('POST', '/gifts/:slug/interactive-open', async ({ req, res, params, url }) => {
    if (!accept(req, res)) return done(res);
    const at = analytics.now();
    fields(await parseJson(req, 128), []);
    const invite = url.searchParams.get('invite');
    const gift = gifts.service.validatePublicSlug
      ? await gifts.service.validatePublicSlug(params.slug, invite)
      : await gifts.service.validateSlug(params.slug);
    requireGiftPermission(gift, invite);
    const token = url.searchParams.get('r');
    const receipt = receiptFor(gift, token, gift.recipientMode === 'list' || Boolean(token));
    requireGiftGrant(gift, readGiftGrant(req), gifts.service.config?.jwtSecret);
    const actor = await resolveUser(req, undefined, false);
    if (actor?.sub !== gift.userId && (gift.recipientMode !== 'self' || receipt)) {
      return done(res, analytics.record('interactive_open', gift.id, sourceCard(gift), { session: sessionFrom(req), at }));
    }
    return done(res);
  });
  designs.router.on('GET', '/admin/journey', async ({ req, res, url }) => {
    if ((await resolveUser(req)).role !== 'admin') throw localizedError(403, 'errors.forbidden');
    if (!analytics) return sendJson(res, 200, { storageConfigured: false, collectionEnabled: false });
    try { sendJson(res, 200, await analytics.report(url.searchParams.get('from'), url.searchParams.get('to'), url.searchParams.get('days'),
      url.searchParams.get('day'))); }
    catch (error) {
      if (error instanceof RangeError) throw invalid();
      throw localizedError(503, 'errors.unavailable');
    }
  });
  return { close() { sessions.close(); total.close(); } };
}
