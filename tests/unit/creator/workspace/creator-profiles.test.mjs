import assert from 'node:assert/strict';
import test from 'node:test';
import { me, publicProfile, reviewProfile, saveProfile } from '../../../../src/modules/creator/profiles.mjs';
import { HttpError } from '../../../../src/shared/http.mjs';

const sender = Object.freeze({ sub: 'sender-a', role: 'sender' });
const other = Object.freeze({ sub: 'sender-b', role: 'sender' });
const admin = Object.freeze({ sub: 'admin', role: 'admin' });
const profile = Object.freeze({
  handle: ' May-studio ', name: ' Mây ', avatar: 'cat', bio: ' Thiệp chúc mừng ', accepted: true, expectedRevision: 0,
});
const stateOf = () => ({ profiles: [], audit: [] });
const review = (expectedRevision, decision, reason = '') => ({ userId: sender.sub, expectedRevision, decision, reason });

function rejected(state, work, status, code) {
  const before = structuredClone(state);
  assert.throws(work, error => error instanceof HttpError && error.status === status && error.code === code);
  assert.deepEqual(state, before);
}

test('Creator starts private, has no sale rights and does not change the Sender account', () => {
  const state = stateOf();
  const empty = { profile: null, canCreate: false, canSell: false, expiresAt: null };
  assert.deepEqual(me(state, sender), empty);
  const result = saveProfile(state, sender, profile);
  assert.deepEqual(result, me(state, sender));
  assert.deepEqual(me(state, other), empty);
  assert.equal(result.canCreate, true);
  assert.equal(result.canSell, false);
  assert.equal(result.expiresAt, null);
  const row = result.profile;
  assert.equal(row.userId, sender.sub);
  assert.equal(row.handle, 'may-studio');
  assert.equal(row.name, 'Mây');
  assert.equal(row.bio, 'Thiệp chúc mừng');
  assert.equal(row.status, 'pending');
  assert.equal(row.revision, 1);
  assert.equal(row.termsVersion, 'creator-profile-v1');
  assert.equal(new Date(row.acceptedAt).toISOString(), row.acceptedAt);
  row.status = 'active';
  assert.equal(publicProfile(state.profiles[0]), null);
  assert.equal(publicProfile(null), null);
});

test('Missing session, incorrect role, forged ownership and self review are rejected without writes', () => {
  const state = stateOf();
  saveProfile(state, sender, profile);
  rejected(state, () => me(state, null), 401, 'CREATOR_AUTH_REQUIRED');
  rejected(state, () => saveProfile(state, {}, profile), 401, 'CREATOR_AUTH_REQUIRED');
  for (const actor of [admin, { ...sender, role: 'creator' }])
    rejected(state, () => saveProfile(state, actor, profile), 403, 'CREATOR_FORBIDDEN');
  for (const actor of [other, sender, { ...admin, sub: sender.sub }])
    rejected(state, () => reviewProfile(state, actor, review(1, 'approve')), 403, 'CREATOR_FORBIDDEN');
  for (const patch of [{ role: 'admin' }, { userId: sender.sub }, { status: 'active' }, { canSell: true },
    { priceVnd: 0 }, { price: 1 }, { acceptedAt: 'today' }, { revision: 9 }, JSON.parse('{"__proto__":{}}')]) {
    rejected(state, () => saveProfile(state, other, { ...profile, ...patch }), 422, 'CREATOR_INVALID_PROFILE');
  }
  rejected(state, () => reviewProfile(state, admin, { ...review(1, 'approve'), canSell: true }), 422, 'CREATOR_INVALID_PROFILE');
});

test('Profile validates the complete request, consent, safe path, text limits and avatar preset', () => {
  const state = stateOf();
  const invalid = input => rejected(state, () => saveProfile(state, sender, input), 422, 'CREATOR_INVALID_PROFILE');
  for (const key of Object.keys(profile)) {
    const copy = { ...profile };
    delete copy[key];
    invalid(copy);
  }
  for (const patch of [{ accepted: false }, { accepted: 1 }, { accepted: 'true' }, { avatar: 'https://example.invalid/' },
    { avatar: ['cat'] }, { handle: '../a' }, { handle: 'a_b' }, { handle: 'ab' }, { handle: '-abc' },
    { handle: 'abc-' }, { handle: 'a'.repeat(31) }, { handle: 123 }, { name: ' a ' }, { name: 'a\nb' },
    { name: 'a'.repeat(61) }, { bio: 'x'.repeat(301) }, { bio: 'x\0' }, { bio: {} }, { expectedRevision: '0' },
    { expectedRevision: -1 }, { expectedRevision: 0.5 }, { expectedRevision: 0xFFFFFFFF }]) invalid({ ...profile, ...patch });
  saveProfile(state, sender, { ...profile, handle: 'a'.repeat(30), name: 'b'.repeat(60), bio: 'x'.repeat(300), avatar: 'bloom' });
  saveProfile(state, other, { ...profile, handle: 'a-1', name: 'An', bio: '', avatar: 'heart' });
});

test('Canonical handles are unique across owners and a stale save cannot overwrite another revision', () => {
  const state = stateOf();
  saveProfile(state, sender, profile);
  saveProfile(state, other, { ...profile, handle: 'sunny' });
  rejected(state, () => saveProfile(state, other, { ...profile, expectedRevision: 1, handle: 'MAY-STUDIO' }),
    409, 'CREATOR_HANDLE_TAKEN');
  saveProfile(state, sender, { ...profile, expectedRevision: 1, name: 'Mây mới' });
  rejected(state, () => saveProfile(state, sender, { ...profile, expectedRevision: 1 }), 409, 'CREATOR_REVISION_CONFLICT');
  assert.equal(state.profiles.length, 2);
  assert.equal(me(state, other).profile.handle, 'sunny');
  assert.equal(me(state, sender).profile.name, 'Mây mới');
});

test('Review applies to one pending revision only and exposes just the approved public fields', () => {
  const state = stateOf();
  rejected(state, () => reviewProfile(state, admin, review(1, 'approve')), 404, 'CREATOR_PROFILE_NOT_FOUND');
  saveProfile(state, sender, profile);
  for (const decision of ['changes', 'suspend', 'constructor', 'approve-now'])
    rejected(state, () => reviewProfile(state, admin, review(1, decision, ' ')), 422, 'CREATOR_INVALID_PROFILE');
  const changes = reviewProfile(state, admin, review(1, 'changes', 'Sửa mô tả'));
  assert.equal(changes.reason, 'Sửa mô tả');
  assert.equal(changes.status, 'changes');
  assert.equal(me(state, sender).canCreate, true);
  rejected(state, () => reviewProfile(state, admin, review(2, 'approve')), 409, 'CREATOR_INVALID_TRANSITION');
  saveProfile(state, sender, { ...profile, expectedRevision: 2, bio: 'Đã sửa' });
  const active = reviewProfile(state, admin, review(3, 'approve'));
  assert.equal(active.status, 'active');
  assert.equal(active.reason, '');
  assert.equal(me(state, sender).canSell, false);
  assert.deepEqual(publicProfile({ ...active, email: 'private@example.invalid', bank: 'private' }),
    { handle: 'may-studio', name: 'Mây', bio: 'Đã sửa', avatar: 'cat' });
  rejected(state, () => reviewProfile(state, { ...admin, sub: 'second' }, review(3, 'changes', 'Retry')),
    409, 'CREATOR_REVISION_CONFLICT');
  assert.deepEqual(state.audit.map(row => [row.actorId, row.userId, row.decision, row.revision]),
    [[admin.sub, sender.sub, 'changes', 2], [admin.sub, sender.sub, 'approve', 4]]);
  const edited = saveProfile(state, sender, { ...profile, expectedRevision: 4 });
  assert.equal(edited.profile.status, 'pending');
  assert.equal(publicProfile(edited.profile), null);
});

test('Suspension blocks editing and publication, restoration requires a new approval', () => {
  const state = stateOf();
  saveProfile(state, sender, profile);
  reviewProfile(state, admin, review(1, 'approve'));
  const suspended = reviewProfile(state, admin, review(2, 'suspend', 'Kiểm tra'));
  assert.equal(suspended.status, 'suspended');
  assert.equal(me(state, sender).canCreate, false);
  assert.equal(publicProfile(suspended), null);
  rejected(state, () => saveProfile(state, sender, { ...profile, expectedRevision: 3 }), 403, 'CREATOR_SUSPENDED');
  rejected(state, () => reviewProfile(state, admin, review(3, 'approve')), 409, 'CREATOR_INVALID_TRANSITION');
  const restored = reviewProfile(state, admin, review(3, 'restore'));
  assert.equal(restored.status, 'pending');
  assert.equal(me(state, sender).canCreate, true);
  assert.equal(publicProfile(restored), null);
  assert.equal(state.audit[1].reason, 'Kiểm tra');
  assert.equal(state.audit[2].to, 'pending');
});
