import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createAdminAudit } from '../../../src/modules/admin-audit/index.mjs';
import { JsonDesignRepository } from '../../../src/modules/designs/json.repository.mjs';
import { GiftService } from '../../../src/modules/gifts/gifts.service.mjs';
import { MySqlGiftsRepository } from '../../../src/modules/gifts/mysql.repositories.mjs';
import { hashGiftPassword } from '../../../src/modules/gifts/password.mjs';
import { MySqlClient } from '../../../src/infrastructure/mysql/client.mjs';
import { createModerationService } from '../../../src/modules/support/moderation.mjs';

const ticketId = randomUUID();
const giftId = randomUUID();
const owner = { sub: randomUUID(), role: 'sender' };
const admins = Array.from({ length: 2 }, () => ({ sub: randomUUID(), role: 'admin' }));
const [admin] = admins;
const secret = randomBytes(32).toString('hex');
const password = 'QA-only-card-password';
const inviteToken = randomBytes(32).toString('base64url');
const gift = { id: giftId, userId: owner.sub, slug: randomBytes(24).toString('base64url'),
  access: { open: 'invite', send: 'invite', read: 'invite' }, inviteToken,
  expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
  passwordHash: await hashGiftPassword(password, owner.sub, randomUUID(), secret) };
const getGift = id => id === giftId ? gift : null;
const supportRepository = { async workItem(id) { return id === ticketId ? { reportKind: 'gift', reportTarget: giftId } : null; } };
const change = (action, expectedRevision) => ({ action, expectedRevision, reason: 'security_review' });

async function exercise(mode, options) {
  const gifts = new GiftService({ giftsRepo: { get: getGift, getBySlug: slug => slug === gift.slug ? gift : null },
    config: { jwtSecret: secret } });
  const moderation = createModerationService({ supportRepository, lookupModerationGift: id => gifts.moderationTarget(id), mode, ...options });
  const audit = options.adminAudit;
  if (mode === 'json') audit.addSource(() => moderation.auditEvents());
  gifts.moderationBlocked = id => moderation.blocked(id);
  try {
    assert.equal(await gifts.hasModerationTarget(giftId), true);
    const initial = await moderation.info(admin, ticketId);
    assert.equal(initial.status, 'active');
    assert.equal(initial.giftStatus, 'active');
    assert(!JSON.stringify(initial).includes(gift.slug));
    assert(!JSON.stringify(initial).includes(inviteToken));
    await assert.rejects(moderation.info(owner, ticketId), { status: 403 });
    await assert.rejects(moderation.transition(admin, randomUUID(), change('block', 0)), { status: 404 });
    await assert.rejects(moderation.transition(admin, ticketId, { action: 'block', expectedRevision: 0 }), { status: 422 });
    const originalExpiry = gift.expiresAt;
    const results = await Promise.allSettled(admins.map(actor => moderation.transition(actor, ticketId, change('block', 0))));
    assert.equal(results.filter(result => result.status === 'fulfilled').length, 1);
    assert.equal(results.find(result => result.status === 'rejected').reason.status, 409);
    const blocked = await moderation.info(admin, ticketId);
    assert.equal(blocked.status, 'blocked');
    assert.equal(blocked.giftStatus, 'active');
    await assert.rejects(gifts.publicStatus(gift.slug, inviteToken), { status: 410, code: 'GIFT_MODERATED' });
    await assert.rejects(gifts.unlock(gift.slug, inviteToken, null, password), { status: 410, code: 'GIFT_MODERATED' });
    await assert.rejects(gifts.publicStatus(gift.slug, 'invalid'), { status: 403 });
    const own = await gifts.ownGift(owner, gift.slug);
    assert.equal(own.id, giftId);
    await moderation.transition(admin, ticketId, change('restore', 1));
    await assert.rejects(gifts.publicStatus(gift.slug, inviteToken), { status: 403, code: 'GIFT_PASSWORD_REQUIRED' });
    const grant = await gifts.unlock(gift.slug, inviteToken, null, password);
    assert.equal((await gifts.publicStatus(gift.slug, inviteToken, null, grant)).status, 'active');
    await assert.rejects(gifts.publicStatus(gift.slug, null, null, grant), { status: 403 });
    await moderation.transition(admin, ticketId, change('block', 2));
    gift.expiresAt = new Date(Date.now() - 1000).toISOString();
    assert.equal((await moderation.info(admin, ticketId)).giftStatus, 'expired');
    await moderation.transition(admin, ticketId, change('restore', 3));
    assert.equal((await moderation.info(admin, ticketId)).giftStatus, 'expired');
    await assert.rejects(gifts.publicStatus(gift.slug, inviteToken, null, grant), { status: 410, code: 'GIFT_EXPIRED' });
    gift.expiresAt = originalExpiry;
    gift.revokedAt = new Date().toISOString();
    assert.equal((await moderation.info(admin, ticketId)).giftStatus, 'revoked');
    delete gift.revokedAt;
    const { items } = await audit.query({ targetId: giftId });
    assert.equal(items.length, 4);
    assert(!JSON.stringify(items).includes(gift.slug));
    assert(!JSON.stringify(items).includes(inviteToken));
    assert(!JSON.stringify(items).includes(password));
    assert.equal((await moderation.info(admin, ticketId)).history.length, 4);
    console.log(`PASS ${mode} moderation lock, audit, recipient status, expiry, invitation and password`);
  } finally { await moderation.close(); }
}

const directory = await mkdtemp(path.join(os.tmpdir(), 'momevia-admin-moderation-'));
try {
  const filepath = path.join(directory, 'moderation.json');
  await exercise('json', { filepath, adminAudit: createAdminAudit({ filepath: path.join(directory, 'audit.json') }) });
  const reopened = createModerationService({ supportRepository, lookupModerationGift: id => Boolean(getGift(id)), filepath });
  const legacy = await reopened.info(admin, ticketId);
  assert.equal(legacy.revision, 4);
  assert.equal(legacy.giftStatus, null);

  const repository = new JsonDesignRepository(path.join(directory, 'canvas.json'));
  const state = repository.read();
  state.publications.qa = { result: { gift: { ...gift } } };
  repository.write(state);
  const studioGifts = new GiftService({ giftsRepo: { get: async () => null }, canvas: { profile: { mode: 'json' }, repository } });
  assert.deepEqual(await studioGifts.moderationTarget(giftId), { giftStatus: 'active' });
  assert.equal(await studioGifts.moderationTarget(randomUUID()), null);
  await repository.mutateGift(giftId, current => { current.expiresAt = new Date(Date.now() - 1000).toISOString(); });
  assert.deepEqual(await studioGifts.moderationTarget(giftId), { giftStatus: 'expired' });
  await repository.mutateGift(giftId, current => { current.revokedAt = new Date().toISOString(); });
  assert.deepEqual(await studioGifts.moderationTarget(giftId), { giftStatus: 'revoked' });
  console.log('PASS JSON Card Studio moderation lifecycle projection');
} finally { await rm(directory, { recursive: true, force: true }); }

if (process.argv.includes('--mysql')) {
  const { MYSQL_HOST, MYSQL_PORT, MYSQL_DATABASE } = process.env;
  assert.equal(MYSQL_HOST, '127.0.0.1');
  assert.match(MYSQL_PORT, /^34[0-9]{3}$/);
  assert.match(MYSQL_DATABASE, /^momevia_admin_ops_qa(?:_[a-z0-9_]+)?$/);
  const client = new MySqlClient();
  try {
    const [[identity]] = await client.execute('SELECT DATABASE() AS db');
    assert.equal(identity.db, MYSQL_DATABASE);
    const templateId = 'qa-moderation-' + randomUUID();
    await client.withTransaction(async tx => {
      await tx.execute(`INSERT INTO users(id,provider,provider_id,name,created_at,legacy_payload)
        VALUES (?,'local-admin',?,'QA Owner',UTC_TIMESTAMP(3),'{}')`, [owner.sub, owner.sub]);
      await tx.execute(`INSERT INTO templates(id,title,style,theme,status,created_at,payload)
        VALUES (?,'QA template','qa','qa','published',UTC_TIMESTAMP(3),'{}')`, [templateId]);
      await tx.execute(`INSERT INTO gifts(id,slug,user_id,template_id,recipient_name,sender_name,message,created_at,expires_at,payload)
        VALUES (?,?,?,?,'QA Recipient','QA Owner','QA private',UTC_TIMESTAMP(3) - INTERVAL 1 DAY,UTC_TIMESTAMP(3) + INTERVAL 1 DAY,'{}')`,
      [giftId, gift.slug, owner.sub, templateId]);
    });
    await exercise('mysql', { mysqlClient: client, adminAudit: createAdminAudit({ mysqlClient: client, mode: 'mysql' }) });
    const giftsRepo = new MySqlGiftsRepository(client);
    const mysqlGifts = new GiftService({ giftsRepo });
    assert.deepEqual(await mysqlGifts.moderationTarget(giftId), { giftStatus: 'active' });
    assert.equal(await mysqlGifts.moderationTarget(randomUUID()), null);
    await giftsRepo.mutateGift(giftId, current => { current.expiresAt = new Date(Date.now() - 1000).toISOString(); });
    assert.deepEqual(await mysqlGifts.moderationTarget(giftId), { giftStatus: 'expired' });
    await giftsRepo.mutateGift(giftId, current => { current.revokedAt = new Date().toISOString(); });
    assert.deepEqual(await mysqlGifts.moderationTarget(giftId), { giftStatus: 'revoked' });
    console.log('PASS MySQL gift moderation lifecycle projection');
  } finally { await client.close(); }
}
