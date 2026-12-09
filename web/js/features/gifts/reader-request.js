// Only the receipt is application-managed. The browser owns the private HTTP cache.
export const recipientSessionKey = slug => `momevia:recipient:${slug}`;
export function readRecipientSession(slug) {
  try { return JSON.parse(sessionStorage.getItem(recipientSessionKey(slug))) || {}; }
  catch { return {}; }
}

export async function requestReader(api, endpoint, query, signal) {
  const params = new URLSearchParams(query);
  params.set('view', 'reader-v1');
  const result = await api.get(`${endpoint}/status?${params}`, { signal, cache: 'no-cache' });
  if (result.gift) return result;
  // Older backends return a lightweight status even when the view parameter is present.
  if (result.status === 'active') return api.get(endpoint + query, { signal });
  throw new Error('Invalid gift status response');
}
