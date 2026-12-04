import { parseJson, sendJson, localizedError } from '../../shared/http.mjs';
import { currentUser } from '../../shared/security.mjs';
import { clientIp } from '../../shared/proxy.mjs';

export function registerRoutes(router, { config, globalAttempts, service, moderation, resolveUser = currentUser }) {
  router.on('GET', '/health', ({res}) => sendJson(res, 200, { name: 'support', ok: true }));
  router.on('POST', '/requests', async ({req, res}) => {
    if (!globalAttempts.consume('all')) throw localizedError(429, 'errors.support.busy');
    const user = await resolveUser(req, config.jwtSecret, false);
    const data = await parseJson(req, 8192);
    const result = await service.create(data, user, clientIp(req));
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
