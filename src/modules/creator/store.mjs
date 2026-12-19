import { JsonRepository } from '../../shared/storage.mjs';
import { dataPath } from '../../shared/paths.mjs';
import { localizedError } from '../../shared/http.mjs';

// Pilot only. Never share this JSON writer between processes. Media lives outside the manifest.
const empty = () => ({ quotes: [], orders: [], costs: [], ledger: [], payouts: [], memberships: [], subscriptions: [], approvals: [], profiles: [], audit: [], assets: [], artworks: [], stickers: [], works: [], versions: [], reports: [], follows: [], saves: [], usage: [] });

export function creatorStore({ mode, mysqlClient, flags = {} }) {
  const runtime = state => Object.defineProperty(state, 'flags', { value: flags, enumerable: false });
  let json, tail = Promise.resolve();
  async function run(write, task) {
    if (mode === 'mysql') {
      return mysqlClient.withTransaction(async connection => {
        const [[row]] = await connection.execute('SELECT payload FROM creator_community_state WHERE id=1' + (write ? ' FOR UPDATE' : ''));
        if (!row) throw localizedError(503, 'errors.unavailable');
        const state = { ...empty(), ...parsePayload(row.payload) };
        const result = await task(runtime(state), connection);
        if (write) await connection.execute('UPDATE creator_community_state SET payload=? WHERE id=1', [JSON.stringify(state)]);
        return result;
      });
    }
    if (mode !== 'json') throw localizedError(503, 'errors.unavailable');
    json ??= new JsonRepository(dataPath('designs', 'creator-community.json'), empty());
    const state = { ...empty(), ...json.read() };
    const result = await task(runtime(state));
    if (write) json.write(state);
    return result;
  }
  function transact(write, task) {
    if (mode === 'mysql') return run(write, task);
    const next = tail.then(() => run(write, task));
    tail = next.then(() => {}, () => {});
    return next;
  }
  return { read: task => transact(false, task), update: task => transact(true, task) };
}

function parsePayload(payload) {
  return typeof payload === 'string' ? JSON.parse(payload) : payload;
}
