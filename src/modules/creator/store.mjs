import { JsonRepository } from '../../shared/storage.mjs';
import { dataPath } from '../../shared/paths.mjs';
import { localizedError } from '../../shared/http.mjs';

// Never share this JSON writer between processes. Media lives outside the manifest.
const empty = () => ({ quotes: [], orders: [], costs: [], ledger: [], payouts: [], memberships: [], subscriptions: [], approvals: [], profiles: [], audit: [], assets: [], artworks: [], stickers: [], works: [], versions: [], reports: [], follows: [], saves: [], usage: [] });

// Earlier financial rows came exclusively from test runs. Preserve them verbatim
// without letting old balances, grants, quotes or approvals authorize live payments.
function restore(payload) {
  const state = { ...empty(), ...payload };
  if (state.commerceVersion === undefined) {
    const legacy = {};
    for (const name of ['quotes', 'orders', 'costs', 'ledger', 'payouts', 'memberships', 'subscriptions', 'approvals']) {
      if (state[name].length) legacy[name] = state[name];
      state[name] = [];
    }
    if (Object.keys(legacy).length) state.archivedPilotCommerce = legacy;
    state.commerceVersion = 1;
  }
  if (state.commerceVersion !== 1) throw localizedError(503, 'errors.unavailable');
  return state;
}

export function creatorStore({ mode, mysqlClient, flags = {} }) {
  const runtime = state => Object.defineProperty(state, 'flags', {
    value: typeof flags === 'function' ? flags(state) : flags,
    enumerable: false,
  });
  let json, tail = Promise.resolve();
  async function run(write, task) {
    if (mode === 'mysql') {
      return mysqlClient.withTransaction(async connection => {
        const [[row]] = await connection.execute('SELECT payload FROM creator_community_state WHERE id=1' + (write ? ' FOR UPDATE' : ''));
        if (!row) throw localizedError(503, 'errors.unavailable');
        const state = restore(parsePayload(row.payload));
        const result = await task(runtime(state), connection);
        if (write) await connection.execute('UPDATE creator_community_state SET payload=? WHERE id=1', [JSON.stringify(state)]);
        return result;
      });
    }
    if (mode !== 'json') throw localizedError(503, 'errors.unavailable');
    json ??= new JsonRepository(dataPath('designs', 'creator-community.json'), empty());
    const state = restore(json.read());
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
  async function readSettings() {
    if (mode !== 'mysql') return transact(false, state => state.creatorSettings);
    const [[row]] = await mysqlClient.execute("SELECT JSON_EXTRACT(payload, '$.creatorSettings') AS settings FROM creator_community_state WHERE id=1");
    if (!row) throw localizedError(503, 'errors.unavailable');
    return parsePayload(row.settings);
  }
  return { read: task => transact(false, task), update: task => transact(true, task), readSettings };
}

function parsePayload(payload) {
  return typeof payload === 'string' ? JSON.parse(payload) : payload;
}
