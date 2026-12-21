import { localizedError } from '../../shared/http.mjs';

const profileFields = ['handle', 'name', 'bio', 'avatar', 'accepted', 'expectedRevision'];
const reviewFields = ['userId', 'expectedRevision', 'decision', 'reason'];
const editable = ['pending', 'changes', 'active'];
const transitions = {
  approve: { pending: 'active' },
  changes: { pending: 'changes' },
  suspend: { pending: 'suspended', changes: 'suspended', active: 'suspended' },
  // Restoring a suspended submission must not bypass review.
  restore: { suspended: 'pending' },
};

function fail(status, code) {
  const key = { 401: 'errors.unauthorized', 403: 'errors.forbidden', 404: 'errors.notFound',
    409: 'errors.validation', 422: 'errors.validation' }[status];
  throw Object.assign(localizedError(status, key), { code });
}

function requireActor(actor, role) {
  if (typeof actor?.sub !== 'string' || !actor.sub.trim()) fail(401, 'CREATOR_AUTH_REQUIRED');
  if (actor.role !== role) fail(403, 'CREATOR_FORBIDDEN');
}

function validate(input, fields) {
  if (!input || Object.getPrototypeOf(input) !== Object.prototype ||
    Object.keys(input).length !== fields.length || !fields.every(field => Object.hasOwn(input, field)) ||
    !Number.isSafeInteger(input.expectedRevision) || input.expectedRevision < 0 || input.expectedRevision >= 0xFFFFFFFF)
    fail(422, 'CREATOR_INVALID_PROFILE');
}

function text(value, min, max) {
  if (typeof value !== 'string' || /[\u0000-\u0009\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(value))
    fail(422, 'CREATOR_INVALID_PROFILE');
  const clean = value.trim().normalize('NFC');
  if (clean.length < min || clean.length > max) fail(422, 'CREATOR_INVALID_PROFILE');
  return clean;
}

export function publicProfile(profile) {
  if (profile?.status !== 'active') return null;
  const { handle, name, bio, avatar } = profile;
  return { handle, name, bio, avatar };
}

// Personal media belongs to the Sender account, independently of Creator moderation.
export function requirePersonalAssets(actor, flags) {
  requireActor(actor, 'sender');
  if (flags && flags.assets !== true) fail(403, 'CREATOR_ASSETS_DISABLED');
}

export function me(state, actor) {
  requireActor(actor, 'sender');
  const row = state.flags?.profiles === false ? null : state.profiles.find(profile => profile.userId === actor.sub);
  const identity = { profile: row ? { ...row } : null, canCreate: editable.includes(row?.status), canSell: false, expiresAt: null };
  if (state.flags) {
    identity.canUsePersonalAssets = state.flags.assets === true;
    identity.canPublish = state.flags.publish === true && state.flags.accepting !== false &&
      state.flags.publicationIntake !== false && row?.status === 'active';
  }
  return identity;
}

function profileAvatar(state, userId, current, avatar, upload) {
  if (['bloom', 'cat', 'heart'].includes(avatar)) return avatar;
  if (avatar === 'upload' && upload?.userId === userId) return 'photo:' + upload.id;
  if (typeof avatar === 'string' && avatar.startsWith('photo:')) {
    if (current?.avatar === avatar && state.avatars?.some(row => row.userId === userId && row.id === avatar.slice(6))) return avatar;
    fail(422, 'CREATOR_AVATAR_INVALID');
  }
  fail(422, 'CREATOR_INVALID_PROFILE');
}

export function saveProfile(state, actor, input, upload = null) {
  requireActor(actor, 'sender');
  validate(input, profileFields);
  const current = state.profiles.find(profile => profile.userId === actor.sub);
  if (current && !editable.includes(current.status)) fail(403, 'CREATOR_SUSPENDED');
  if (input.expectedRevision !== (current?.revision ?? 0)) fail(409, 'CREATOR_REVISION_CONFLICT');

  const handle = text(input.handle, 3, 30).toLowerCase();
  const name = text(input.name, 2, 60);
  const bio = text(input.bio, 0, 300);
  const avatar = profileAvatar(state, actor.sub, current, input.avatar, upload);
  if (!/^[a-z0-9][a-z0-9-]*[a-z0-9]$/.test(handle) || name.includes('\n') || input.accepted !== true)
    fail(422, 'CREATOR_INVALID_PROFILE');
  if (state.profiles.some(profile => profile.userId !== actor.sub && profile.handle === handle))
    fail(409, 'CREATOR_HANDLE_TAKEN');

  const now = new Date().toISOString();
  const next = { userId: actor.sub, handle, name, bio, avatar, status: 'pending', reason: '',
    revision: input.expectedRevision + 1, termsVersion: 'creator-profile-v1', acceptedAt: now,
    createdAt: current?.createdAt ?? now, updatedAt: now };
  if (current) Object.assign(current, next);
  else state.profiles.push(next);
  if (upload || !avatar.startsWith('photo:') && state.avatars?.length) {
    state.avatars = (state.avatars ?? []).filter(row => row.userId !== actor.sub);
    if (upload) state.avatars.push(upload);
  }
  return me(state, actor);
}

export function reviewProfile(state, actor, input) {
  requireActor(actor, 'admin');
  validate(input, reviewFields);
  const { userId, decision, expectedRevision } = input;
  if (typeof userId !== 'string' || !userId.trim() || userId.length > 100 ||
    typeof decision !== 'string' || !Object.hasOwn(transitions, decision)) fail(422, 'CREATOR_INVALID_PROFILE');
  if (userId === actor.sub) fail(403, 'CREATOR_FORBIDDEN');
  const reason = text(input.reason, ['changes', 'suspend'].includes(decision) ? 1 : 0, 300);
  const row = state.profiles.find(profile => profile.userId === userId);
  if (!row) fail(404, 'CREATOR_PROFILE_NOT_FOUND');
  if (row.revision !== expectedRevision) fail(409, 'CREATOR_REVISION_CONFLICT');
  const allowed = transitions[decision];
  if (!Object.hasOwn(allowed, row.status)) fail(409, 'CREATOR_INVALID_TRANSITION');
  const status = allowed[row.status];
  const revision = expectedRevision + 1;
  const at = new Date().toISOString();
  state.audit.push({ type: 'profile', actorId: actor.sub, userId, decision, reason, from: row.status, to: status, revision, at });
  Object.assign(row, { status, revision, reason, updatedAt: at });
  return { ...row };
}
