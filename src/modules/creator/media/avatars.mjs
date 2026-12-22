import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { localizedError } from '../../../shared/http.mjs';
import { processCreatorImage } from './assets.mjs';
import { saveProfile } from '../profiles.mjs';

const edge = 192;
const byteLimit = 32 * 1024;
const prepared = new WeakSet();
const photoId = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

function fail(status, code, key) {
  throw Object.assign(localizedError(status, key), { code });
}
const invalid = () => fail(422, 'CREATOR_AVATAR_INVALID', 'errors.validation');
const missing = () => fail(404, 'CREATOR_AVATAR_NOT_FOUND', 'errors.notFound');

async function squarePhoto(image) {
  const { data, info } = await image.resize(edge, edge, { fit: 'cover', position: 'centre' })
    .raw().toBuffer({ resolveWithObject: true });
  if (info.channels !== 4 || !data.some((value, i) => i % 4 === 3 && value > 0)) invalid();
  // Re-encode only visible pixels, with no EXIF, profiles, original file or hidden RGB.
  const pixels = sharp(data, { raw: { width: edge, height: edge, channels: 4 } }).flatten({ background: '#fff8f6' });
  const bytes = await pixels.webp({ quality: 80 }).toBuffer();
  if (bytes.length > byteLimit) fail(413, 'CREATOR_AVATAR_TOO_LARGE', 'errors.payloadTooLarge');
  return bytes.toString('base64');
}

export async function prepareAvatar(actor, input) {
  if (!actor?.sub || actor.role !== 'sender') fail(403, 'CREATOR_FORBIDDEN', 'errors.forbidden');
  if (input.avatar !== 'upload') {
    if (Object.hasOwn(input, 'avatarImage')) invalid();
    return null;
  }
  let webp;
  try {
    webp = await processCreatorImage(input.avatarImage, squarePhoto);
  } catch (error) {
    if (error.status === 413) fail(413, 'CREATOR_AVATAR_TOO_LARGE', 'errors.payloadTooLarge');
    if (error.status === 503) fail(503, 'CREATOR_AVATAR_BUSY', 'errors.unavailable');
    invalid();
  }
  const upload = Object.freeze({ id: randomUUID(), userId: actor.sub, webp });
  prepared.add(upload);
  return upload;
}

export function saveCreatorProfile(state, actor, input, { user, prepared: upload }) {
  if (!user || user.id !== actor?.sub || actor.role !== 'sender' || user.role !== 'sender')
    fail(403, 'CREATOR_FORBIDDEN', 'errors.forbidden');
  if (user.provider === 'email' && !user.emailVerifiedAt)
    fail(403, 'CREATOR_VERIFY_EMAIL', 'errors.auth.verifySignIn');
  if (input.avatar !== 'upload') return saveProfile(state, actor, input);
  if (!prepared.has(upload) || upload.userId !== actor.sub) invalid();
  const { avatarImage, ...profile } = input;
  return saveProfile(state, actor, profile, upload);
}

export async function readAvatar(state, actor, id, activeSender) {
  if (typeof id !== 'string' || !photoId.test(id)) missing();
  const profile = state.profiles.find(row => row.avatar === 'photo:' + id);
  if (!profile) missing();
  const owner = actor?.role === 'sender' && actor.sub === profile.userId;
  const admin = actor?.role === 'admin' && Boolean(actor.sub);
  if (!owner && !admin && !(state.flags?.publish && profile.status === 'active' && await activeSender(profile.userId))) missing();
  const row = state.avatars?.find(item => item.id === id && item.userId === profile.userId);
  if (typeof row?.webp !== 'string' || row.webp.length > Math.ceil(byteLimit / 3) * 4) missing();
  const bytes = Buffer.from(row.webp, 'base64');
  if (bytes.length > byteLimit || bytes.toString('latin1', 0, 4) !== 'RIFF' || bytes.toString('latin1', 8, 12) !== 'WEBP') missing();
  return bytes;
}
