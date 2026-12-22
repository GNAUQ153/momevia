import { createHash } from 'node:crypto';
import { matchesEntityTag } from '../../../shared/asset-response.mjs';

export const readerRevision = Symbol('reader revision');
export function digest(value) {
  return createHash('sha256').update(JSON.stringify(value)).digest('base64url');
}

// A hint exists only after a successful authorized render. Keep neither the body nor
// credentials. A restart, a different replica or eviction takes the ordinary read path.
export class ReaderValidators {
  constructor(limit = 4096) { this.limit = limit; this.entries = new Map(); }
  remember(scope, hint) {
    this.entries.delete(scope);
    if (this.entries.size >= this.limit) this.entries.delete(this.entries.keys().next().value);
    this.entries.set(scope, hint);
  }
  current(scope, tag) {
    const hint = this.entries.get(scope);
    if (!hint || !matchesEntityTag(tag, hint.etag) || !(Date.now() < hint.until)) return null;
    this.entries.delete(scope);
    this.entries.set(scope, hint);
    return hint;
  }
}
