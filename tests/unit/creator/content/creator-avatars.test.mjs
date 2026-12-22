import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import sharp from 'sharp';
import { prepareAvatar, readAvatar, saveCreatorProfile } from '../../../../src/modules/creator/media/avatars.mjs';
import { me, publicProfile, reviewProfile } from '../../../../src/modules/creator/profiles.mjs';

const owner = { sub: 'sender-a', role: 'sender' };
const other = { sub: 'sender-b', role: 'sender' };
const admin = { sub: 'admin', role: 'admin' };
const profile = { name: 'Mây', handle: 'may-studio', bio: '', accepted: true, avatar: 'upload', expectedRevision: 0 };
const fresh = () => ({ profiles: [], audit: [], flags: { publish: false } });
const account = actor => ({ id: actor.sub, role: actor.role, provider: 'email', emailVerifiedAt: '2026-01-01T00:00:00Z' });
const uri = (bytes, type = 'png') => 'data:image/' + type + ';base64,' + bytes.toString('base64');
const photo = (background = '#b63862') => sharp({ create: { width: 320, height: 240, channels: 4, background } });
const invalid = { status: 422, code: 'CREATOR_AVATAR_INVALID' };
const missing = { status: 404, code: 'CREATOR_AVATAR_NOT_FOUND' };
const tooLarge = { status: 413, code: 'CREATOR_AVATAR_TOO_LARGE' };

async function save(state, input, actor = owner, user = account(actor)) {
  return saveCreatorProfile(state, actor, input, { user, prepared: await prepareAvatar(actor, input) });
}

function review(state, expectedRevision, decision) {
  return reviewProfile(state, admin, { userId: owner.sub, expectedRevision, decision, reason: 'QA' });
}

test('A first-time Sender can upload PNG, JPEG or WebP without the sticker library, and only the thumbnail is stored', async () => {
  for (const type of ['png', 'jpeg', 'webp']) {
    const state = fresh();
    const bytes = await photo().withMetadata({ orientation: 6 }).toFormat(type).toBuffer();
    const input = { ...profile, avatarImage: uri(bytes, type) };
    const result = await save(state, input);
    assert.match(result.profile.avatar, /^photo:[0-9a-f-]{36}$/);
    assert.equal(result.profile.status, 'pending');
    const id = result.profile.avatar.slice(6);
    const stored = JSON.parse(JSON.stringify(state));
    const thumbnail = await readAvatar(stored, owner, id);
    const meta = await sharp(thumbnail).metadata();
    assert.deepEqual([meta.format, meta.width, meta.height], ['webp', 192, 192]);
    assert.ok(thumbnail.length <= 32 * 1024);
    for (const field of ['exif', 'orientation', 'xmp', 'icc', 'iptc']) assert.equal(meta[field], undefined);
    assert.equal(state.avatars.length, 1);
    assert.equal(JSON.stringify(state).includes(bytes.toString('base64')), false);
    const reviewed = review(stored, 1, 'approve');
    const api = [result, reviewed, me(stored, owner), stored.profiles, publicProfile(reviewed), stored.audit];
    assert.equal(publicProfile(reviewed).avatar, result.profile.avatar);
    assert.doesNotMatch(JSON.stringify(api), /webp|avatarImage|data:image|digest|hash/i);
    assert.equal(JSON.stringify(api).includes(thumbnail.toString('base64')), false);
  }
});

test('Only the owner and Admin can see unapproved photos; publication and account status are checked on every public read', async () => {
  const state = fresh();
  const { profile: row } = await save(state, { ...profile, avatarImage: uri(await photo().png().toBuffer()) });
  const id = row.avatar.slice(6);
  const read = (actor, active = true) => readAvatar(state, actor, id, userId => active && userId === owner.sub);
  const expected = await read(owner);
  assert.deepEqual(await read(admin), expected);
  state.flags.publish = true;
  for (const actor of [null, other, { role: 'admin' }]) await assert.rejects(read(actor), missing);
  assert.equal(publicProfile(row), null);
  review(state, 1, 'approve');
  assert.deepEqual(await read(null), expected);
  assert.deepEqual(await read(other), expected);
  await assert.rejects(read(null, false), missing);
  state.flags.publish = false;
  await assert.rejects(read(other), missing);
  state.flags.publish = true;
  review(state, 2, 'suspend');
  await assert.rejects(read(null), missing);
  await assert.rejects(read(other), missing);
  assert.deepEqual(await read(admin), expected);
  assert.equal(publicProfile(state.profiles[0]), null);
  await assert.rejects(save(state, { ...profile, avatarImage: uri(await photo().png().toBuffer()), expectedRevision: 3 }),
    { status: 403, code: 'CREATOR_SUSPENDED' });
  assert.equal(state.avatars.length, 1);
});

test('Reusing the linked image, replacing it or selecting a preset maintains at most one image per owner', async () => {
  const state = fresh();
  const upload = { ...profile, avatarImage: uri(await photo().png().toBuffer()) };
  const { profile: first } = await save(state, upload);
  const id = first.avatar.slice(6);
  const updated = await save(state, { ...profile, avatar: first.avatar, name: 'Mây mới', expectedRevision: 1 });
  assert.equal(updated.profile.avatar, first.avatar);
  await assert.rejects(save(state, { ...profile, handle: 'other', avatar: first.avatar }, other), invalid);
  await assert.rejects(save(state, { ...profile, avatar: 'photo:' + randomUUID(), expectedRevision: 2 }), invalid);
  const second = await save(state, { ...upload, handle: 'other' }, other);
  assert.notEqual(first.avatar, second.profile.avatar);
  const baseline = structuredClone(state);
  await assert.rejects(save(state, upload), { status: 409, code: 'CREATOR_REVISION_CONFLICT' });
  await assert.rejects(save(state, { ...upload, expectedRevision: 2, handle: 'other' }), { status: 409, code: 'CREATOR_HANDLE_TAKEN' });
  assert.deepEqual(state, baseline);
  const next = await save(state, { ...upload, expectedRevision: 2 });
  assert.equal(state.avatars.length, 2);
  for (const actor of [admin, owner, other, null]) await assert.rejects(readAvatar(state, actor, id), missing);
  await assert.rejects(save(state, { ...profile, avatar: first.avatar, expectedRevision: 3 }), invalid);
  await save(state, { ...profile, avatar: 'heart', expectedRevision: 3 });
  assert.equal(me(state, owner).profile.avatar, 'heart');
  assert.equal(state.avatars.length, 1);
  await assert.rejects(readAvatar(state, admin, next.profile.avatar.slice(6)), missing);
  assert.ok(await readAvatar(state, other, second.profile.avatar.slice(6)));
});

test('Ownership, email verification, role and strict profile inputs are checked before linking the image', async () => {
  const state = fresh();
  const upload = { ...profile, avatarImage: uri(await photo().png().toBuffer()) };
  const prepared = await prepareAvatar(owner, upload);
  const user = account(owner);
  await assert.rejects(save(state, upload, admin), { status: 403 });
  await assert.rejects(save(state, upload, owner, account(other)), { status: 403 });
  await assert.rejects(save(state, upload, owner, { ...user, emailVerifiedAt: null }), { status: 403, code: 'CREATOR_VERIFY_EMAIL' });
  await assert.rejects(save(state, { ...upload, userId: other.sub }), { status: 422 });
  await assert.rejects(save(state, { ...upload, avatar: 'bloom' }), invalid);
  assert.throws(() => saveCreatorProfile(state, other, upload, { user: account(other), prepared }), invalid);
  assert.throws(() => saveCreatorProfile(state, owner, upload, { user, prepared: { ...prepared } }), invalid);
  assert.deepEqual(state, fresh());
});

test('Mismatched signatures, SVG, transparent uploads, malformed data and excessive bytes or pixels never become avatars', async () => {
  const png = await photo().png().toBuffer();
  const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>');
  const state = fresh();
  for (const avatarImage of [undefined, null, 'https://example.invalid/', uri(svg, 'svg+xml'), uri(svg), uri(png, 'jpeg'),
    uri(png) + '!', uri(png.subarray(0, 25)), uri(await photo('#00000000').png().toBuffer())])
    await assert.rejects(save(state, { ...profile, avatarImage }), invalid);
  await assert.rejects(save(state, { ...profile, avatarImage: uri(Buffer.alloc(2 * 1024 * 1024 + 1)) }), tooLarge);
  const oversized = await sharp({ create: { width: 8193, height: 1, channels: 3, background: '#222222' } }).png().toBuffer();
  await assert.rejects(save(state, { ...profile, avatarImage: uri(oversized) }), tooLarge);
  assert.deepEqual(state, fresh());
});
