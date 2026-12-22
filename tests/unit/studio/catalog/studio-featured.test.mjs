import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { createAdminAudit } from '../../../../src/modules/admin-audit/index.mjs';
import { createStudioFeatured, selectFeatured } from '../../../../src/modules/studio-featured/index.mjs';

const at = '2026-12-04T08:00:00.000Z';
const ends = '2026-12-05T08:00:00.000Z';
const older = '2026-12-03T08:00:00.000Z';
const sets = ['cherry-post', 'editorial-noir', 'ivory-romance'].map(id => ({ id }));
const base = { enabled: true, startsAt: at, endsAt: ends, position: 1, occasion: 'general' };

test('Featured placement resolves conflicting slots, duplicate sets, hidden sets and the exact end instant', () => {
  const rows = [
    { ...base, id: '1', setId: 'editorial-noir', startsAt: older },
    { ...base, id: '2', setId: 'cherry-post' },
    { ...base, id: '3', setId: 'cherry-post', position: 2 },
    { ...base, id: '4', setId: 'hidden', position: 2 },
    { ...base, id: '5', setId: 'ivory-romance', position: 3 },
  ];
  assert.deepEqual(selectFeatured(rows, sets, at).map(row => [row.position, row.setId]), [[1, 'cherry-post'], [3, 'ivory-romance']]);
  assert.deepEqual(selectFeatured(rows, sets, ends), []);
});

test('Featured JSON changes use revisions and leave a safe audit entry', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'momevia-featured-'));
  try {
    const adminAudit = createAdminAudit({ filepath: path.join(root, 'audit.json') });
    const catalog = { publicList: async () => ({ sets }), getPublished: async (_, id) => sets.find(set => set.id === id) };
    const featured = createStudioFeatured({ catalog, adminAudit, mode: 'json', filepath: path.join(root, 'placements.json'), now: () => Date.parse(at) });
    const actor = { sub: 'admin-id', role: 'admin' };
    const data = { ...base, location: 'explore', timeZone: 'Asia/Ho_Chi_Minh', expectedRevision: 0, setId: 'cherry-post', reason: 'scheduled' };
    await assert.rejects(featured.save({ ...actor, role: 'sender' }, null, data), { status: 403 });
    await assert.rejects(featured.save(actor, null, { ...data, setId: 'hidden' }), { status: 422 });
    const row = await featured.save(actor, null, data);
    const writes = await Promise.allSettled([
      featured.save(actor, row.id, { ...data, expectedRevision: 1, enabled: false }),
      featured.save(actor, row.id, { ...data, expectedRevision: 1, enabled: false }),
    ]);
    assert.equal(writes.filter(value => value.status === 'fulfilled').length, 1);
    assert.equal(writes.find(value => value.status === 'rejected').reason.status, 409);
    assert.deepEqual(await featured.placements('explore'), []);
    const { items } = await adminAudit.query({ targetType: 'studio_featured' });
    assert.equal(items.length, 2);
    assert(items.every(item => item.reason === 'scheduled' && item.targetId === row.id));
  } finally { await rm(root, { recursive: true, force: true }); }
});
