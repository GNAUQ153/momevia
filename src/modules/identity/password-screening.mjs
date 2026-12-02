import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { localizedError } from '../../shared/http.mjs';

const localKey = password => password.normalize('NFC').toLowerCase();
const knownPasswords = new Set(['seclists-10k.txt', 'momevia-vi.txt'].flatMap(filename =>
  readFileSync(new URL(`./password-blocklist/${filename}`, import.meta.url), 'utf8')
    .split(/\r?\n/).filter(Boolean).map(localKey)));

export class PasswordScreening {
  constructor({ fetchRange = null, timeoutMs = 1500, metrics } = {}) {
    Object.assign(this, { fetchRange, timeoutMs, metrics });
  }

  async check(password) {
    const blocked = () => localizedError(400, 'errors.auth.passwordBlocked');
    if (knownPasswords.has(localKey(password))) throw blocked();
    if (!this.fetchRange) return;

    const hash = createHash('sha1').update(password, 'utf8').digest('hex').toUpperCase();
    const prefix = hash.slice(0, 5);
    const suffix = hash.slice(5);
    let matched = false;
    try {
      const response = await this.fetchRange(`https://api.pwnedpasswords.com/range/${prefix}`, {
        redirect: 'error',
        headers: { 'Add-Padding': 'true', 'User-Agent': 'Momevia' },
        signal: AbortSignal.timeout(this.timeoutMs),
      });
      if (!response.ok) throw new Error('Unavailable range.');
      const lines = (await response.text()).trimEnd().split(/\r?\n/);
      for (const line of lines) {
        const entry = /^([A-F0-9]{35}):(\d+)$/.exec(line);
        if (!entry) throw new Error('Invalid range.');
        if (entry[1] === suffix && Number(entry[2]) > 0) matched = true;
      }
    } catch {
      if (this.metrics) this.metrics.passwordScreeningDegraded++;
      return;
    }
    if (matched) throw blocked();
  }
}
