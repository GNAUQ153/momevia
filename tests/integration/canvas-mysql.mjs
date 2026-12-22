import { attemptLogin, checkLoginQuota } from './auth/auth-quota-contract.mjs';
// Explicit destructive fixture: requires an EMPTY, isolated QA schema and
// never takes connection details from .env/MYSQL_* or alters the app's data.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { randomBytes, randomUUID, createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { createAuthLimits } from '../../src/modules/identity/auth-limits.mjs';
import { MySqlClient } from '../../src/infrastructure/mysql/client.mjs';
import { MySqlDesignsRepository } from '../../src/modules/designs/mysql.repository.mjs';
import { MySqlPublicationUnitOfWork } from '../../src/modules/designs/persistence/mysql-publication.mjs';
import { MySqlGiftsRepository, MySqlRepliesRepository } from '../../src/modules/gifts/storage/mysql.repositories.mjs';
import { GiftService } from '../../src/modules/gifts/gifts.service.mjs';
import { DesignsService } from '../../src/modules/designs/designs.service.mjs';
import { auditRepository, assessSchema, readSchemaMetadata } from '../../database/scripts/migration-audit.mjs';
import { auditAuthSchema } from '../../database/scripts/auth-schema-audit.mjs';
import { MySqlUsersRepository, MySqlSessionStore } from '../../src/modules/identity/accounts/mysql.repositories.mjs';
import { CredentialsService } from '../../src/modules/identity/credentials.service.mjs';
import { sessionActionRef } from '../../src/modules/identity/sessions/session-inventory.mjs';
import { signSession, verifySession } from '../../src/shared/security.mjs';
import { registrationConsent } from '../../web/js/shared/registration-consent.js';

const require = createRequire(import.meta.url);
const driver = require('mysql2/promise');
const database = process.env.CANVAS_QA_MYSQL_DATABASE;
const port = Number(process.env.CANVAS_QA_MYSQL_PORT);
assert.equal(process.env.CANVAS_QA_MYSQL_ISOLATED, 'true', 'Set CANVAS_QA_MYSQL_ISOLATED=true only for an isolated empty QA schema.');
assert.match(database || '', /^momevia_canvas_qa_[a-z0-9_]+$/);
assert(Number.isSafeInteger(port) && port >= 1024 && port <= 65535, 'Explicit QA loopback port required.');
const options = { host: '127.0.0.1', port, database, user: process.env.CANVAS_QA_MYSQL_USER || 'root',
  password: process.env.CANVAS_QA_MYSQL_PASSWORD, timezone: 'Z', dateStrings: true, charset: 'utf8mb4',
  waitForConnections: true, connectionLimit: 8, decimalNumbers: false };
assert(options.password, 'Explicit QA password required.');
const admin = await driver.createConnection({ ...options, multipleStatements: true });
const [target] = await admin.query('SELECT DATABASE() AS db, VERSION() AS version');
assert.equal(target[0].db, database);
assert.match(target[0].version, /^8\.4\./);
const [tables] = await admin.query('SHOW TABLES');
assert.equal(tables.length, 0, 'Fixture refuses a nonempty database; use a new isolated schema.');
console.log(`TARGET isolated loopback schema=${database} mysql=${target[0].version}`);
const clients = [];
function client() {
  const pool = driver.createPool(options);
  const c = new MySqlClient({ env: { MYSQL_HOST: options.host, MYSQL_PORT: String(port), MYSQL_DATABASE: database,
    MYSQL_USER: options.user, MYSQL_PASSWORD: options.password }, createPool: () => pool });
  clients.push(c);
  return c;
}
let count = 0;
async function check(label, work) { await work(); count++; console.log(`PASS ${label}`); }
const uuid = randomUUID;
const hash = value => `sha256:${createHash('sha256').update(JSON.stringify(value)).digest('hex')}`;
const now = new Date().toISOString();
const later = new Date(Date.now() + 86400_000).toISOString();
const date = value => value.slice(0, 23).replace('T', ' ');
const owner = uuid(), other = uuid(), templateId = 'canvas-paid-template';
const record = (source = { kind: 'blank' }) => {
  const document = { schemaVersion: 1, bindings: { recipientName: { type: 'text', value: 'Mai' }, senderName: { type: 'text', value: 'An' }, message: { type: 'text', value: 'Chúc mừng sinh nhật Việt Nam!' } }, assets: [], scenes: [], elements: [] };
  return { id: uuid(), ownerId: owner, title: 'Quà tiếng Việt', source, provenance: { adapter: source.kind === 'blank' ? 'blank' : 'legacy-v1' },
    policy: { kind: 'sender-basic', lockedElements: {} }, revision: 1, schemaVersion: 1, document,
    documentHash: hash(document), createdAt: now, updatedAt: now, archivedAt: null };
};
const db = client(), db2 = client();
const repo = new MySqlDesignsRepository(db), repo2 = new MySqlDesignsRepository(db2);
const uow = new MySqlPublicationUnitOfWork(db), uow2 = new MySqlPublicationUnitOfWork(db2);
let legacySlug, design, asset;
function publishRequest(d, key = uuid()) { return { designId: d.id, expectedRevision: d.revision, expectedDocumentHash: d.documentHash, idempotencyKey: key }; }
function builder({ afterCheck, fail = false } = {}) {
  return async ctx => {
    const d = ctx.design;
    if (afterCheck) await afterCheck(ctx);
    if (fail) throw new Error('injected before commit');
    const versionId = uuid();
    return { gift: { id: uuid(), slug: uuid().replaceAll('-', ''), userId: owner,
      templateId: d.source.templateId || null, sourceKind: d.source.kind, designVersionId: versionId,
      title: d.title, templateTitle: d.title, theme: 'lavender', recipientName: 'Mai', senderName: 'An',
      message: 'Chúc mừng sinh nhật Việt Nam!', imageFile: null, replyCount: 0,
      documentSnapshot: d.document, runtimeVersion: 1, assetIds: d.document.assets.map(a => a.assetId), createdAt: now, expiresAt: later },
    version: { id: versionId, designId: d.id, revision: d.revision, schemaVersion: 1, runtimeVersion: 1,
      documentHash: d.documentHash, document: d.document, createdAt: now }, assetIds: d.document.assets.map(a => a.assetId) };
  };
}
try {
  for (const name of ['001_initial.sql','002_support_user_bridge.sql','003_identity_catalog.sql','004_gifts_checkout.sql','005_payment_receipts.sql']) {
    await admin.query(await fs.readFile(new URL(`../../database/migrations/${name}`, import.meta.url), 'utf8'));
  }
  for (const id of [owner, other]) await admin.execute(`INSERT INTO users(id,provider,provider_id,name,role,created_at,legacy_payload)
    VALUES (?,'demo',?,?,'sender',?,'{}')`, [id, id, 'Tài khoản tổng hợp', date(now)]);
  await admin.execute(`INSERT INTO templates(id,title,style,theme,price_vnd,status,created_at,payload)
    VALUES (?,'Mẫu thử','classic','lavender',10000,'published',?,'{}')`, [templateId, date(now)]);
  const legacy = { id: uuid(), slug: uuid().replaceAll('-', ''), userId: owner, templateId, recipientName: 'Mai', senderName: 'An', message: 'Legacy', imageFile: null, replyCount: 0, createdAt: now, expiresAt: later };
  legacySlug = legacy.slug;
  await new MySqlGiftsRepository(db).insert(legacy);
  await admin.query(await fs.readFile(new URL('../../database/migrations/006_canvas.sql', import.meta.url), 'utf8'));
  await admin.query(await fs.readFile(new URL('../../database/migrations/007_support_reports.sql', import.meta.url), 'utf8'));
  const oldReply = uuid();
  await admin.execute("INSERT INTO gift_replies(id,gift_id,name,message,created_at) VALUES (?,?,'QA','Lời cũ',?)", [oldReply, legacy.id, date(now)]);
  await admin.query(await fs.readFile(new URL('../../database/migrations/008_gift_reply_read_state.sql', import.meta.url), 'utf8'));
  const [[preservedReply]] = await admin.execute('SELECT message,read_status FROM gift_replies WHERE id=?', [oldReply]);
  assert.deepEqual({ ...preservedReply }, { message: 'Lời cũ', read_status: null });
  for (const name of ['009_payment_reconciliation_audit.sql', '010_refund_review.sql', '011_json_storage_imports.sql', '012_canvas_lossless_json.sql'])
    await admin.query(await fs.readFile(new URL(`../../database/migrations/${name}`, import.meta.url), 'utf8'));
  await check('C25 upgrade 001–012 preserves legacy gift/reply, excludes old replies from unread, and preserves FK rules', async () => {
    await repo.ready();
    const preservedGift = await new MySqlGiftsRepository(db).getBySlug(legacySlug);
    assert.equal(preservedGift.id, legacy.id);
    assert.equal(preservedGift.unreadCount, 0);
    const [rows] = await admin.query("SELECT COLLATION_NAME,IS_NULLABLE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='gifts' AND COLUMN_NAME='template_id'");
    assert.equal(rows[0].COLLATION_NAME, 'ascii_bin'); assert.equal(rows[0].IS_NULLABLE, 'YES');
    await assert.rejects(admin.execute(`INSERT INTO designs(id,owner_id,title,source_kind,provenance,policy,revision,schema_version,document,document_hash,created_at,updated_at)
      VALUES (?,?,'invalid','blank','{}','{}',1,1,'{}','hash',?,?)`, [uuid(), uuid(), date(now), date(now)]), { code: 'ER_NO_REFERENCED_ROW_2' });
  });
  const createKey = uuid(); const candidate = record();
  await check('C01/C06 create is owner scoped and idempotent across two adapter pools', async () => {
    const [a,b] = await Promise.all([repo.create(owner,createKey,'create-hash',candidate),repo2.create(owner,createKey,'create-hash',record())]);
    assert.equal(a.design.id,b.design.id); assert.equal(Number(a.replayed)+Number(b.replayed),1); design=a.design;
    assert.equal(await repo.get(other,design.id),null);
    await assert.rejects(repo.create(owner,createKey,'changed',record()),{status:409});
    assert.equal((await repo.get(owner,design.id)).document.bindings.message.value,'Chúc mừng sinh nhật Việt Nam!');
  });
  let winningSave;
  await check('C05/C06 two real connections CAS once; lost-ACK replay retains exact revision', async () => {
    const input = { expectedRevision:1, mutationId:uuid(), requestHash:'save-a', title:'Đã sửa', document:design.document, documentHash:design.documentHash, assetIds:[] };
    const input2 = { ...input,mutationId:uuid(),requestHash:'save-b',title:'Tab khác' };
    const results=await Promise.allSettled([repo.save(owner,design.id,input),repo2.save(owner,design.id,input2)]);
    assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
    assert.equal(results.find(r=>r.status==='rejected').reason.status,409);
    winningSave=results[0].status==='fulfilled'?input:input2;
    const ack=await repo2.save(owner,design.id,winningSave);
    assert.equal(ack.replayed,true); assert.equal(ack.savedRevision,2);
    assert.equal(await repo.currentRevision(owner, design.id), 2);
    await assert.rejects(repo2.currentRevision(other, design.id), { status: 404 });
    await assert.rejects(repo.save(owner,design.id,{...winningSave,requestHash:'bad'}),{status:409});
    design=await repo.get(owner,design.id);
  });
  await check('Phase 3.3: asynchronous save policy rejection preserves revision and mutation ledger', async () => {
    const before = await repo.get(owner, design.id);
    const input = { expectedRevision: before.revision, mutationId: uuid(), requestHash: 'policy-qa', title: before.title, document: before.document, documentHash: before.documentHash, assetIds: [] };
    await assert.rejects(repo.save(owner, design.id, input, async current => {
      await Promise.resolve();
      assert.equal(current.revision, before.revision);
      throw new Error('QA policy rejected');
    }), /QA policy rejected/);
    assert.deepEqual(await repo2.get(owner, design.id), before);
    const [rows] = await admin.execute('SELECT mutation_id FROM design_mutations WHERE owner_id=? AND design_id=? AND mutation_id=?', [owner, design.id, input.mutationId]);
    assert.equal(rows.length, 0);
  });
  await check('C08/C09 owner asset ACL, ready validation and draft refs', async () => {
    asset={id:uuid(),ownerId:owner,designId:design.id,status:'ready',mime:'image/png',bytes:68,width:1,height:1,contentHash:hash('synthetic-png'),storageKey:`${uuid()}.png`,createdAt:now};
    await repo.insertAsset(owner,design.id,asset);
    assert.equal(await repo.getAsset(other,asset.id),null);
    await assert.rejects(repo.insertAsset(other,design.id,{...asset,id:uuid()}),{status:404});
    const doc={...design.document,assets:[{assetId:asset.id,kind:'image'}]};
    await repo.save(owner,design.id,{expectedRevision:design.revision,mutationId:uuid(),requestHash:'add-asset',title:design.title,document:doc,documentHash:hash(doc),assetIds:[asset.id]});
    design=await repo.get(owner,design.id);
  });
  let publication, request;
  await check('C17 blank publication concurrent same key produces one gift and pins snapshot', async () => {
    request=publishRequest(design);
    const [a,b]=await Promise.all([uow.publish(owner,request,'pub-hash',builder()),uow2.publish(owner,request,'pub-hash',builder())]);
    assert.equal(a.gift.id,b.gift.id); assert.equal(Number(a.replayed)+Number(b.replayed),1); publication=a;
    assert.equal(a.gift.templateId,null); assert.equal((await uow.pinnedAsset(a.gift.slug,asset.id)).id,asset.id);
    await assert.rejects(uow.publish(owner,request,'changed',builder()),{status:409});
    const [[row]]=await admin.execute('SELECT COUNT(*) AS count FROM gifts WHERE design_version_id=?',[a.gift.designVersionId]); assert.equal(row.count,1);
  });
  await check('C18 DB fault after gift insert rolls back version/gift/pins/result; same key retries', async () => {
    const failRequest=publishRequest(design);
    const failing={withTransaction:work=>db2.withTransaction(tx=>work({execute:async(sql,args)=>{
      if(sql.includes('INSERT INTO gift_publication_requests')) throw new Error('injected before commit');
      return tx.execute(sql,args);
    }}))};
    const [[before]]=await admin.query('SELECT COUNT(*) AS count FROM gifts');
    await assert.rejects(new MySqlPublicationUnitOfWork(failing).publish(owner,failRequest,'fail-hash',builder()),/injected/);
    const [[after]]=await admin.query('SELECT COUNT(*) AS count FROM gifts'); assert.equal(before.count,after.count);
    const result=await uow.publish(owner,failRequest,'fail-hash',builder()); assert.equal(result.replayed,false);
    assert.equal((await uow2.publish(owner,failRequest,'fail-hash',builder())).gift.id,result.gift.id);
  });
  await check('Phase 3.5B: multi-asset create/save/publication preserve refs and rollback', async () => {
    const otherAsset = { ...asset, id: uuid(), storageKey: `${uuid()}.png` };
    await repo.insertAsset(owner, design.id, otherAsset);
    const assetIds = [asset.id, otherAsset.id].sort();
    const d = record();
    d.document.assets = assetIds.map(assetId => ({ assetId, kind: 'image' }));
    d.documentHash = hash(d.document);
    await repo.create(owner, uuid(), 'batch-create', d);
    const readRefs = async () => (await admin.execute('SELECT asset_id FROM design_asset_refs WHERE design_id=? ORDER BY asset_id', [d.id]))[0].map(row => row.asset_id);
    assert.deepEqual(await readRefs(), assetIds);
    const input = { expectedRevision: d.revision, mutationId: uuid(), requestHash: 'batch-save', title: d.title, document: d.document, documentHash: d.documentHash, assetIds };
    const failing = { withTransaction: work => db2.withTransaction(tx => work({ async execute(sql, args) {
      const result = await tx.execute(sql, args);
      if (sql.startsWith('INSERT INTO design_asset_refs')) throw new Error('batch rollback injection');
      return result;
    } })) };
    await assert.rejects(new MySqlDesignsRepository(failing).save(owner, d.id, input), /batch rollback injection/);
    assert.equal((await repo.get(owner, d.id)).revision, d.revision);
    assert.deepEqual(await readRefs(), assetIds);
    const [mutations] = await admin.execute('SELECT mutation_id FROM design_mutations WHERE design_id=? AND mutation_id=?', [d.id, input.mutationId]);
    assert.equal(mutations.length, 0);
    await repo.save(owner, d.id, input);
    assert.deepEqual(await readRefs(), assetIds);
    const current = await repo.get(owner, d.id);
    const result = await uow.publish(owner, publishRequest(current), 'batch-publish', builder());
    const [pins] = await admin.execute('SELECT asset_id FROM gift_asset_refs WHERE gift_id=? ORDER BY asset_id', [result.gift.id]);
    assert.deepEqual(pins.map(row => row.asset_id), assetIds);
  });
  await check('C19 archive draft keeps public snapshot/pins and replay after process adapter recreation', async () => {
    await repo.archive(owner,design.id); assert.equal(await repo.get(owner,design.id),null);
    const recreated=new MySqlPublicationUnitOfWork(client());
    const replay=await recreated.publish(owner,request,'pub-hash',builder({fail:true}));
    assert.equal(replay.gift.id,publication.gift.id); assert.equal(replay.replayed,true);
    assert.equal((await recreated.pinnedAsset(publication.gift.slug,asset.id)).id,asset.id);
  });
  await check('Studio trash: only the owner can restore or purge, published snapshots survive, stale creates stay consumed', async () => {
    const card = record(), key = uuid();
    card.document.cardStudio = { test: true };
    card.documentHash = hash(card.document);
    await repo.create(owner, key, 'trash-create', card);
    const posted = await uow.publish(owner, publishRequest(card), 'trash-publish', builder());
    await assert.rejects(repo.purge(owner, card.id), { status: 404 });
    await repo.archive(owner, card.id);
    const query = { page: 1, terms: [] };
    assert.deepEqual((await repo.studioPage(owner, query, true)).items.map(d => d.id), [card.id]);
    assert.deepEqual((await repo.studioPage(other, query, true)).items, []);
    await assert.rejects(repo2.restore(other, card.id), { status: 404 });
    await assert.rejects(repo2.purge(other, card.id), { status: 404 });
    await repo2.restore(owner, card.id);
    assert.deepEqual((await repo.get(owner, card.id)).document, card.document);
    await repo.archive(owner, card.id);
    const race = await Promise.allSettled([repo2.purge(owner, card.id), repo.restore(owner, card.id)]);
    assert.equal(race.filter(r => r.status === 'fulfilled').length, 1);
    if (race[1].status === 'fulfilled') { await repo.archive(owner, card.id); await repo.purge(owner, card.id); }
    assert.equal(await repo.get(owner, card.id), null);
    assert.deepEqual((await repo.studioPage(owner, query, true)).items, []);
    await assert.rejects(repo.restore(owner, card.id), { status: 404 });
    await assert.rejects(repo.findCreate(owner, key, 'trash-create'), { status: 404 });
    const [[remaining]] = await admin.execute('SELECT document,title FROM designs WHERE id=?', [card.id]);
    assert.deepEqual(JSON.parse(remaining.document), {});
    assert.equal(remaining.title, '');
    const gift = await new MySqlGiftsRepository(db).getBySlug(posted.gift.slug);
    assert.deepEqual(gift.documentSnapshot, posted.gift.documentSnapshot);
  });
  await check('C20 two connections: publication lock blocks GC protocol; committed refs prevent tombstone',async()=>{
    const sharing=record();sharing.document.assets=[{assetId:asset.id,kind:'image'}];sharing.documentHash=hash(sharing.document);
    await repo.create(owner,uuid(),'gc-sharing',sharing);
    let release,entered;const gate=new Promise(resolve=>{release=resolve;});const enteredGate=new Promise(resolve=>{entered=resolve;});
    const pending=uow.publish(owner,publishRequest(sharing),'gc-publish',builder({afterCheck:async()=>{entered();await gate;}}));
    await enteredGate;
    const tx=await driver.createConnection(options);await tx.beginTransaction();let locked=false;
    const gcLock=tx.execute('SELECT id FROM design_assets WHERE id=? FOR UPDATE',[asset.id]).then(()=>{locked=true;});
    await new Promise(resolve=>setTimeout(resolve,80));assert.equal(locked,false);
    release();await pending;await gcLock;
    const [[refs]]=await tx.execute('SELECT COUNT(*) AS count FROM gift_asset_refs WHERE asset_id=?',[asset.id]);assert(refs.count>=1);
    const [updated]=await tx.execute(`UPDATE design_assets SET status='delete_pending' WHERE id=?
      AND NOT EXISTS(SELECT 1 FROM gift_asset_refs WHERE asset_id=?)
      AND NOT EXISTS(SELECT 1 FROM design_asset_refs WHERE asset_id=?)`,[asset.id,asset.id,asset.id]);
    assert.equal(updated.affectedRows,0);await tx.commit();await tx.end();
    assert.equal((await repo.getAsset(owner,asset.id)).status,'ready');
  });
  await check('C25 blank FK/discriminator rejects missing snapshot version',async()=>{
    await assert.rejects(admin.execute(`INSERT INTO gifts(id,slug,user_id,template_id,recipient_name,sender_name,message,reply_count,created_at,expires_at,payload,source_kind)
      VALUES (?,?,?,NULL,'Mai','An','invalid',0,?,?,'{}','blank')`,[uuid(),uuid(),owner,date(now),date(later)]),{code:'ER_CHECK_CONSTRAINT_VIOLATED'});
  });
  // Hoàn tất chuỗi migration 013–019 trước 020; Auth acceptance kiểm tra đủ lịch sử schema.
  for (const name of ['013_canvas_library', '014_canvas_audio', '015_music_library', '016_recipient_naming',
    '017_payment_scope_keys', '018_publication_credits', '019_publication_repurchases'])
    await admin.query(await fs.readFile(new URL(`../../database/migrations/${name}.sql`, import.meta.url), 'utf8'));
  await check('Auth V5.2B: migration 020 through latest, legacy session preservation and exact schema metadata', async () => {
    const secret = 'isolated-auth-session-fixture-secret';
    const users = new MySqlUsersRepository(db);
    const user = await users.get(owner);
    const legacyToken = signSession(user, secret), claims = verifySession(legacyToken, secret);
    await admin.execute('INSERT INTO sessions(id,user_id,expires_at) VALUES (?,?,?)', [claims.jti, owner, date(new Date(claims.exp * 1000).toISOString())]);
    await admin.query(await fs.readFile(new URL('../../database/migrations/020_session_inventory.sql', import.meta.url), 'utf8'));
    const repository = await auditRepository();
    assert.deepEqual(repository.issues, []);
    for (const migration of repository.migrations.filter(row => row.version > '020_session_inventory'))
      await admin.query(await fs.readFile(new URL(`../../database/migrations/${migration.version}.sql`, import.meta.url), 'utf8'));
    const schema = assessSchema(repository.migrations, await readSchemaMetadata(db), { requireLatest: true });
    assert.equal(schema.status, 'latest');
    assert.equal((await auditAuthSchema(db, schema)).status, 'ok');
    const [[row]] = await admin.execute('SELECT credential_version, issued_at FROM sessions WHERE id=?', [claims.jti]);
    assert.deepEqual({ ...row }, { credential_version: null, issued_at: null });
    const sessions = new MySqlSessionStore(db, users, secret);
    assert.ok(await sessions.find(legacyToken));
    const fresh = await sessions.create(user);
    const inventory = await sessions.listActive(fresh);
    assert.equal(inventory.sessions.length, 1);
    assert.equal(inventory.unclassifiedCount, 1);
    assert.equal((await sessions.listActive(legacyToken)).sessions.find(row => row.current).issuedAt, null);
    await sessions.revokeOthers(fresh);
    assert.equal(await sessions.find(legacyToken), null);
    assert.ok(await sessions.find(fresh));
  });
  await check('Auth quotas survive a restart and serialize concurrent requests across two pools', async () => {
    const secret = randomBytes(32).toString('hex');
    const create = client => createAuthLimits(client, secret, { AUTH_RATE_LIMIT_STORE: 'mysql' });
    const a = await create(db), b = await create(db2);
    try {
      await checkLoginQuota(a, b);
      const restarted = await create(db2);
      try { assert.equal(await attemptLogin(restarted, 'user@example.test'), false); }
      finally { restarted.close(); }
      const [rows] = await db.execute('SELECT bucket, attempts FROM auth_rate_limits');
      assert.equal(rows.length, 3);
      assert.doesNotMatch(JSON.stringify(rows), /example|192\.0\.2/);
      await db.execute("UPDATE auth_rate_limits SET expires_ms=0, attempts=JSON_ARRAY() WHERE bucket <> 'global'");
      await a.store.prune();
      assert.equal(await attemptLogin(a, 'user@example.test'), true);
    } finally { a.close(); b.close(); }
  });
  await check('Session renewal across two connections preserves the idle device and respects revocation', async () => {
    const secret = uuid();
    const users = new MySqlUsersRepository(db);
    const sessions = new MySqlSessionStore(db, users, secret);
    const second = new MySqlSessionStore(db2, new MySqlUsersRepository(db2), secret);
    const user = await users.get(owner);
    const device = await sessions.create(user);
    const expiring = signSession(user, secret, 120);
    const claims = verifySession(expiring, secret);
    await admin.execute('INSERT INTO sessions(id,user_id,expires_at,credential_version,issued_at) VALUES (?,?,?,?,?)',
      [claims.jti, owner, date(new Date(claims.exp * 1000).toISOString()), claims.cv, date(now)]);
    const before = await sessions.listActive(device);
    const [a, b] = await Promise.all([sessions.renew(expiring, owner), second.renew(expiring, owner)]);
    assert.ok(a.token && a.exp > claims.exp);
    assert.equal(a.token, b.token);
    assert.equal((await second.find(a.token)).jti, claims.jti);
    const after = await second.listActive(device);
    assert.deepEqual(after.sessions.find(s => s.current), before.sessions.find(s => s.current));
    assert.equal(after.sessions.length, before.sessions.length);
    assert.equal((await sessions.renew(a.token, owner)).token, null);
    assert.equal(await sessions.renew(a.token, other), null);
    await second.revokeOthers(device);
    assert.equal(await sessions.renew(a.token, owner), null);
    assert.equal(await sessions.find(expiring), null);
    assert.ok(await sessions.find(device));
  });
  await check('Auth V5.2B: two MySQL connections, scoped revocation and concurrent credential change', async () => {
    const secret = 'isolated-auth-concurrent-fixture-secret';
    const users = new MySqlUsersRepository(db), users2 = new MySqlUsersRepository(db2);
    const credentials = new CredentialsService(users), credentials2 = new CredentialsService(users2);
    const sessions = new MySqlSessionStore(db, users, secret), sessions2 = new MySqlSessionStore(db2, users2, secret);
    const old = 'FixtureOld123', first = 'FixtureFirst123', second = 'FixtureSecond123';
    const account = await credentials.registerPublic({ name: 'Auth QA', email: `auth-${uuid()}@example.test`, password: old, consent: registrationConsent(true, true) }, 'vi');
    const unrelated = await users.get(other);
    const a = await sessions.create(account), b = await sessions2.create(account), c = await sessions.create(account);
    const d = await sessions2.create(unrelated);
    const ca = verifySession(a, secret), cb = verifySession(b, secret);
    const ref = sessionActionRef(ca, cb.jti, secret);
    assert.equal(await sessions2.revokeOne(d, ref), false);
    assert.equal(await sessions2.revokeOne(c, ref), false);
    assert.equal(await sessions.revokeOne(a, ref), true);
    assert.equal(await sessions2.find(b), null);
    assert.ok(await sessions.find(a)); assert.ok(await sessions2.find(c)); assert.ok(await sessions2.find(d));
    // Hai connection cạnh tranh ghi credential; không giữ khóa lúc chạy scrypt.
    const claimsA = await sessions.find(a), claimsC = await sessions2.find(c);
    const change = (service, store, token, claims, password) => service.changePassword(claims,
      { currentPassword: old, password, confirmPassword: password }, update => store.mutateAuthenticated(token, update));
    const results = await Promise.allSettled([change(credentials, sessions, a, claimsA, first), change(credentials2, sessions2, c, claimsC, second)]);
    assert.equal(results.filter(result => result.status === 'fulfilled').length, 1);
    assert.ok([401, 409].includes(results.find(result => result.status === 'rejected').reason.status));
    const persisted = await users2.get(account.id);
    assert.equal(persisted.credentialVersion, 1);
    assert.deepEqual(persisted.registrationConsent, account.registrationConsent);
    assert.equal(await sessions.find(a), null); assert.equal(await sessions2.find(c), null); assert.ok(await sessions2.find(d));
    await assert.rejects(credentials.login({ email: account.email, password: old }), { status: 401 });
    const winner = results[0].status === 'fulfilled' ? first : second;
    const loser = winner === first ? second : first;
    await assert.rejects(credentials2.login({ email: account.email, password: loser }), { status: 401 });
    const fresh = await sessions2.create(await credentials2.login({ email: account.email, password: winner }));
    assert.equal((await sessions.listActive(fresh)).sessions.length, 1);
  });
  await check('Card Studio: a password survives MySQL publication, replay and reload', async () => {
    const config = { jwtSecret: uuid(), giftTtlDays: 365 };
    const flags = { read: true, edit: true, publish: true };
    const profile = { mode: 'mysql', supported: true };
    const designs = new DesignsService({ repository: repo, publication: uow, config, flags, profile });
    const actor = { sub: owner };
    const { design: draft } = await designs.create(actor, { editor: 'card', source: { kind: 'blank' },
      presetId: 'envelope-basic', cardTemplate: 'cherry-post', mutationId: uuid() });
    for (const [key, text] of Object.entries({ senderName: 'An', recipientName: 'Mai', message: 'Quà MySQL' }))
      draft.document.bindings[key].value = text;
    await designs.save(actor, draft.id, { expectedRevision: draft.revision, mutationId: uuid(), document: draft.document, title: draft.title });
    const request = { ...publishRequest(await designs.get(actor, draft.id)), password: 'Mở🎁!' };
    const published = await designs.publish(actor, request);
    assert.equal((await designs.publish(actor, request)).gift.id, published.gift.id);
    const reader = new GiftService({ giftsRepo: new MySqlGiftsRepository(db2), config, canvas: { flags, profile } });
    const { stats } = await reader.giftsRepo.studioPage(owner, { page: 1, terms: [] });
    assert.equal(stats.templates, 1, 'Count the published Card Studio set with a blank design source');
    const { slug } = published.gift;
    await assert.rejects(reader.publicGift(slug), { code: 'GIFT_PASSWORD_REQUIRED' });
    const grant = await reader.unlock(slug, null, null, request.password);
    const opened = await reader.publicGift(slug, null, null, grant);
    assert.equal(opened.message, 'Quà MySQL');
    assert(!Object.hasOwn(opened, 'passwordHash'));
    const [[row]] = await admin.execute('SELECT payload FROM gifts WHERE slug=?', [slug]);
    assert(!JSON.stringify(row.payload).includes(request.password));
    await admin.execute('UPDATE gifts SET expires_at=UTC_TIMESTAMP(3) WHERE slug=?', [slug]);
    await assert.rejects(reader.publicGift(slug, null, null, grant), { status: 410, code: 'GIFT_EXPIRED' });
  });
  await check('Card Studio: single-link attendance is visible to the MySQL owner without a text reply', async () => {
    const config = { jwtSecret: uuid(), giftTtlDays: 365, baseUrl: 'http://fixture.test' };
    const flags = { read: true, edit: true, publish: true };
    const profile = { mode: 'mysql', supported: true };
    const actor = { sub: owner, role: 'sender' };
    const designs = new DesignsService({ repository: repo, publication: uow, config, flags, profile });
    const { design: draft } = await designs.create(actor, { editor: 'card', source: { kind: 'blank' },
      presetId: 'envelope-basic', cardMode: 'invitation', mutationId: uuid() });
    draft.document.bindings.senderName.value = 'Thư';
    draft.document.bindings.message.value = 'Hẹn gặp bạn';
    draft.document.cardStudio.event = { date: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10), time: '18:00', rsvp: true };
    await designs.save(actor, draft.id, { expectedRevision: draft.revision, mutationId: uuid(), document: draft.document, title: draft.title });
    const published = await designs.publish(actor, { ...publishRequest(await designs.get(actor, draft.id)),
      delivery: { mode: 'single' }, access: { open: 'link', send: 'link', read: 'sender' } });
    const { slug } = published.gift;
    const service = new GiftService({ giftsRepo: new MySqlGiftsRepository(db2), repliesRepo: new MySqlRepliesRepository(db2),
      config, canvas: { flags, profile }, repliesLimit: { consume: () => true } });
    await service.respondRsvp(slug, null, null, { token: randomBytes(32).toString('base64url'), name: 'An', status: 'tentative', note: 'Chờ lịch' });
    const gift = (await service.studioPage(actor, { page: 1, terms: [] })).items.find(row => row.slug === slug);
    assert.equal(gift.hasAttendance, true);
    assert.equal(gift.attendanceCount, 1);
    assert.equal(gift.replyCount, 0);
    const { recipients } = await service.recipientResults(actor, slug);
    assert.equal(recipients[0].status, 'replied');
    assert.equal(recipients[0].rsvp.note, 'Chờ lịch');
    await assert.rejects(service.recipientResults({ sub: other }, slug), { status: 404 });
  });
  console.log(`RESULT PASS ${count} isolated MySQL integration cases; mocks are not included.`);
} finally {
  await Promise.allSettled(clients.map(c=>c.close()));
  await admin.end();
}
