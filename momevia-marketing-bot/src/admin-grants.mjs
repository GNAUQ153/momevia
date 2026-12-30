export const marketingAdminPath = '/internal/momevia-admin';
export const basePermissions = ['open', 'status'];
export const optionalPermissions = ['content', 'profile', 'sources', 'schedule', 'ai'];
const permissions = new Set([...basePermissions, ...optionalPermissions]);
const grantFields = ['actor', 'id', 'label', 'chat', 'member', 'topic', 'permissions'];
export const identity = /^[1-9]\d{0,15}$/;
const alias = /^[A-Za-z0-9_-]{1,128}$/;
export const maxBytes = 64 * 1024;

export function fields(value, names) {
  return value !== null && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === names.length && names.every(name => Object.hasOwn(value, name));
}

export function validActor(value) {
  return typeof value === 'string' && value.length > 0 && value.length <= 128 && !/[\s\p{Cc}]/u.test(value);
}

export function parseGrants(source) {
  if (typeof source !== 'string' || source.length > maxBytes) return null;
  let rows;
  try { rows = JSON.parse(source); } catch { return null; }
  if (!Array.isArray(rows) || rows.length > 128) return null;
  const aliases = new Set();
  const targets = new Set();
  for (const row of rows) {
    if (!fields(row, grantFields) || !validActor(row.actor) || typeof row.id !== 'string' || !alias.test(row.id) ||
        typeof row.label !== 'string' || !row.label.trim() || row.label.length > 120 || /\p{Cc}/u.test(row.label) ||
        typeof row.chat !== 'string' || !/^-[1-9]\d{0,15}$/.test(row.chat) ||
        typeof row.member !== 'string' || !identity.test(row.member) ||
        !Number.isSafeInteger(Number(row.member)) || !Number.isSafeInteger(Number(row.chat)) ||
        (row.topic !== null && (!Number.isSafeInteger(row.topic) || row.topic < 0)) ||
        !Array.isArray(row.permissions) || row.permissions.some(permission => !permissions.has(permission)) ||
        new Set(row.permissions).size !== row.permissions.length) return null;
    const named = JSON.stringify([row.actor, row.id]);
    const bound = JSON.stringify([row.actor, row.chat]);
    if (aliases.has(named) || targets.has(bound)) return null;
    aliases.add(named);
    targets.add(bound);
  }
  return rows;
}
