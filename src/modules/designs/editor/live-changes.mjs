import { sendJson } from '../../../shared/http.mjs';
import { canvasError, revision, uuid } from '../errors.mjs';

// Changes are relative to exactly one committed revision. Never accept paths from
// clients. Missing a notification (including a restart) only costs a fresh GET.
function operations(before, after, path = [], result = []) {
  if (JSON.stringify(before) === JSON.stringify(after)) return result;
  if (before && after && typeof before === 'object' && typeof after === 'object' &&
      Array.isArray(before) === Array.isArray(after) &&
      (!Array.isArray(before) || before.length === after.length)) {
    for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
      operations(before[key], after[key], [...path, key], result);
    }
  } else result.push(after === undefined ? { path } : { path, value: after });
  return result;
}

export function registerLiveChanges(router, service, user) {
  const rooms = new Map();
  const keyFor = (owner, id) => JSON.stringify([owner, id]);
  router.on('GET', '/designs/:id/changes', async ({ req, res, params, url }) => {
    const actor = await user(req);
    const id = uuid(params.id, 'designId');
    const after = revision(Number(url.searchParams.get('after')));
    const key = keyFor(actor.sub, id);
    const room = rooms.get(key) ?? new Set();
    if (room.size >= 12) throw canvasError(429, 'LIVE_LIMIT', 'Too many open editors.');
    let wake;
    const notification = new Promise(resolve => { wake = resolve; });
    // Subscribe before reading so a commit during the query cannot be missed.
    rooms.set(key, room);
    room.add(wake);
    const closed = () => wake(null);
    res.once('close', closed);
    let timer;
    try {
      const current = service.repository.currentRevision
        ? await service.repository.currentRevision(actor.sub, id)
        : (await service.get(actor, id)).revision;
      if (res.destroyed) return;
      if (current !== after) return sendJson(res, 200, { revision: current });
      // Other MySQL workers may have committed without waking this process.
      timer = setTimeout(closed, service.repository.mode === 'mysql' ? 2500 : 15000);
      const event = await notification;
      if (res.destroyed) return;
      if (!event) return sendJson(res, 200, { revision: after });
      if (event.previous !== after || (await user(req)).sub !== actor.sub)
        return sendJson(res, 200, { revision: event.revision });
      sendJson(res, 200, event);
    } finally {
      clearTimeout(timer);
      res.off('close', closed);
      room.delete(wake);
      if (!room.size) rooms.delete(key);
    }
  });

  return (before, next, ack) => {
    const room = rooms.get(keyFor(before.ownerId, before.id));
    if (!room) return;
    const event = { previous: before.revision, revision: ack.savedRevision, documentHash: ack.documentHash,
      baseHash: before.documentHash, operations: operations({ title: before.title, document: before.document }, next) };
    for (const wake of room) wake(event);
  };
}
