// Only the receipt is application-managed. The browser owns the private HTTP cache.
export const recipientSessionKey = slug => `momevia:recipient:${slug}`;
export function readRecipientSession(slug) {
  try { return JSON.parse(sessionStorage.getItem(recipientSessionKey(slug))) || {}; }
  catch { return {}; }
}

export async function requestReader(api, endpoint, query, signal) {
  const params = new URLSearchParams(query);
  params.set('view', 'reader-v1');
  try {
    const result = await api.get(`${endpoint}/status?${params}`, { signal, cache: 'no-cache' });
    if (result.gift) return result;
    if (result.status !== 'active') throw new Error('Invalid gift status response');
  } catch (error) {
    // Backend cũ yêu cầu mã ở /status dù endpoint chi tiết có thể trả form nhập tên.
    if (params.has('r') || error.status !== 403 || error.messageKey !== 'recipient.error.receipt') throw error;
  }
  return api.get(endpoint + query, { signal });
}
