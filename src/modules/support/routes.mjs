import { parseJson, sendJson, localizedError } from '../../shared/http.mjs';
import { currentUser } from '../../shared/security.mjs';
import { clientIp } from '../../shared/access/proxy.mjs';
import { requestLocale } from '../../shared/locale.mjs';

export function registerRoutes(router, { config, globalAttempts, service, moderation, resolveUser = currentUser }) {
  router.on('GET', '/health', ({res}) => sendJson(res, 200, { name: 'support', ok: true }));
  const threads = service.conversations;
  router.on('GET', '/contact-options', async ({ res }) => {
    sendJson(res, 200, await service.contactOptions());
  });
  router.on('GET', '/admin/mail-settings', async ({ req, res }) => {
    const user = await resolveUser(req, config.jwtSecret);
    sendJson(res, 200, await service.mailSettings(user));
  });
  router.on('POST', '/admin/mail-settings', async ({ req, res }) => {
    const user = await resolveUser(req, config.jwtSecret);
    sendJson(res, 200, await service.mailSettings(user, await parseJson(req, 1024)));
  });
  router.on('GET', '/inbox', async ({ req, res, url }) => {
    const user = await resolveUser(req, config.jwtSecret);
    sendJson(res, 200, await threads.inbox(user, Number(url.searchParams.get('page') || 1)));
  });
  router.on('POST', '/guest/challenge', async ({ req, res }) => {
    sendJson(res, 200, await threads.challenge(await parseJson(req, 2048), clientIp(req), requestLocale(req)));
  });
  router.on('POST', '/guest/verify', async ({ req, res }) => {
    sendJson(res, 200, threads.verify(await parseJson(req, 2048), clientIp(req)));
  });
  router.on('POST', '/inbox/:id/read', async ({ req, res, params }) => {
    const user = await resolveUser(req, config.jwtSecret, false);
    const { token } = await parseJson(req, 2048);
    sendJson(res, 200, { ticket: await threads.detail(params.id, user, token) });
  });
  router.on('POST', '/inbox/:id/reply', async ({ req, res, params }) => {
    const user = await resolveUser(req, config.jwtSecret, false);
    sendJson(res, 201, await threads.reply(params.id, await parseJson(req, 16384), { user }));
  });
  router.on('POST', '/admin/work-items/:id/reply', async ({ req, res, params }) => {
    const admin = await resolveUser(req, config.jwtSecret);
    sendJson(res, 201, await threads.reply(params.id, await parseJson(req, 16384), { admin, locale: requestLocale(req) }));
  });
  router.on('GET', '/admin/scheduled-replies', async ({ req, res, url }) => {
    const admin = await resolveUser(req, config.jwtSecret);
    sendJson(res, 200, await threads.scheduledQueue(admin, url.searchParams.get('category') || 'support'));
  });
  router.on('POST', '/admin/work-items/:id/scheduled-replies', async ({ req, res, params }) => {
    const admin = await resolveUser(req, config.jwtSecret);
    sendJson(res, 201, await threads.schedule(params.id, await parseJson(req, 16384), { admin, locale: requestLocale(req) }));
  });
  router.on('POST', '/admin/work-items/:id/scheduled-replies/:scheduleId', async ({ req, res, params }) => {
    const admin = await resolveUser(req, config.jwtSecret);
    sendJson(res, 200, await threads.changeScheduled(params.id, params.scheduleId, await parseJson(req, 16384),
      { admin, locale: requestLocale(req) }));
  });
  router.on('POST', '/requests', async ({req, res}) => {
    if (!globalAttempts.consume('all')) throw localizedError(429, 'errors.support.busy');
    const user = await resolveUser(req, config.jwtSecret, false, { supportContact: true });
    const data = await parseJson(req, 2_820_000); // 2 MiB photo in base64 plus the form.
    const result = await service.create(data, user, clientIp(req), requestLocale(req));
    sendJson(res, 201, { ticket: result });
  });
  router.on('GET', '/privacy-requests', async ({ req, res }) => {
    const user = await resolveUser(req, config.jwtSecret);
    sendJson(res, 200, { requests: await service.privacyRequests(user) });
  });
  router.on('GET', '/admin/requests', async ({req, res}) => {
    const user = await resolveUser(req, config.jwtSecret);
    sendJson(res, 200, { requests: await service.requests(user) });
  });
  router.on('GET', '/admin/assignees', async ({ req, res }) => {
    const user = await resolveUser(req, config.jwtSecret);
    sendJson(res, 200, { users: await service.assignees(user) });
  });
  router.on('GET', '/admin/work-items', async ({ req, res, url }) => {
    const user = await resolveUser(req, config.jwtSecret);
    sendJson(res, 200, await service.workItems(user, url));
  });
  router.on('GET', '/admin/work-items/:id', async ({ req, res, params }) => {
    const user = await resolveUser(req, config.jwtSecret);
    sendJson(res, 200, await service.workItem(user, params.id));
  });
  router.on('POST', '/admin/work-items/:id/transition', async ({ req, res, params }) => {
    const user = await resolveUser(req, config.jwtSecret);
    sendJson(res, 200, await service.transitionWorkItem(user, params.id, await parseJson(req, 4096)));
  });
  if (moderation) {
    router.on('GET', '/admin/work-items/:id/moderation', async ({ req, res, params }) => {
      const user = await resolveUser(req, config.jwtSecret);
      sendJson(res, 200, { moderation: await moderation.info(user, params.id) });
    });
    router.on('POST', '/admin/work-items/:id/moderation', async ({ req, res, params }) => {
      const user = await resolveUser(req, config.jwtSecret);
      const body = await parseJson(req, 4096);
      sendJson(res, 200, { moderation: await moderation.transition(user, params.id, body) });
    });
  }
  // Keep the historical /resolve endpoint for existing clients; it now handles
  // both reports and ordinary support tickets.
  router.on('POST', '/admin/requests/:id/resolve', async ({req, res, params}) => {
    const user = await resolveUser(req, config.jwtSecret);
    sendJson(res, 200, await service.updateRequest(user, params.id, await parseJson(req, 4096)));
  });
}
