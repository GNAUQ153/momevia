export function mailRelay(endpoint, token, setting) {
  if (!endpoint || !token) return null;
  const url = new URL(endpoint);
  if (url.protocol !== 'https:' || url.username || url.password || url.hash)
    throw new Error(setting + ' needs an HTTPS mail relay endpoint.');
  return async message => {
    const response = await fetch(url, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(5000),
      headers: { 'content-type': 'application/json', authorization: 'Bearer ' + token },
      body: JSON.stringify(message),
    });
    if (!response.ok) throw new Error('Mail relay unavailable.');
  };
}
