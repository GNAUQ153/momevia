import { gmailTransport } from './gmail-smtp.mjs';

// Preserve the existing relay contract. Resend additionally needs a domain-verified sender.
export function supportMailer(config) {
  const { supportMailUrl, supportMailToken, supportMailFrom } = config;
  if (!supportMailUrl && !supportMailToken) return gmailTransport(config)?.send ?? null;
  const relay = mailRelay(supportMailUrl, supportMailToken, 'SUPPORT_MAIL_URL');
  if (!relay) return null;
  const url = new URL(supportMailUrl);
  if (url.hostname !== 'api.resend.com') return relay;
  const from = supportMailFrom?.trim();
  if (url.href !== 'https://api.resend.com/emails' || !from ||
      !/^[a-z0-9_+.-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(from)) return null;
  return ({ to, subject, text }) => relay({ from: `Momevia <${from}>`, to: [to], subject, text });
}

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
