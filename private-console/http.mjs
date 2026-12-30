import { readFileSync } from 'node:fs';
import { parseJson, sendJson } from '../src/shared/http.mjs';
import { marketingApi, marketingPage, denyDocument } from '../src/shared/access/private-document.mjs';
import { parseCookies } from '../src/shared/security.mjs';
import { authority, lifetime, requireAccess } from './authority.mjs';

const assets = new Set(['app.js', 'style.css', 'fields.js', 'editor.js', 'status.js', 'unlock.js', 'wizard.js']);
const permitted = new Set(['groups', 'read', 'draft', 'preview', 'apply', 'result', 'probe',
  'handoff', 'cancel', 'finalize']);
const noStore = { 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex, nofollow, noarchive' };

function serve(res, file) {
  const type = file.endsWith('.css') ? 'text/css' : file.endsWith('.js') ? 'text/javascript' : 'text/html';
  const contents = readFileSync(new URL('./ui/' + file, import.meta.url));
  res.writeHead(200, {
    ...noStore, 'content-type': type + '; charset=utf-8',
    'referrer-policy': 'strict-origin', 'x-frame-options': 'DENY',
    'x-content-type-options': 'nosniff',
    'content-security-policy': "default-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'; script-src 'self'; style-src 'self'; connect-src 'self'",
  });
  res.end(contents);
}

export function createMarketingGate({ url, key, config, sendMail, request = fetch, now = Date.now }) {
  const target = new URL(url);
  const site = new URL(config.baseUrl);
  const secure = site.protocol === 'https:';
  const local = process.env.NODE_ENV !== 'production' && site.protocol === 'http:' &&
    ['127.0.0.1', 'localhost', '[::1]'].includes(site.hostname);
  if ((!secure && !local) || target.protocol !== 'https:' || !target.hostname.includes('.') ||
      target.username || target.password || target.href !== target.origin + '/internal/momevia-admin' ||
      !/^[A-Za-z0-9_-]{43,256}$/.test(key ?? '') || key === config.jwtSecret || key === config.internalKey) {
    throw new Error('Cấu hình quản trị Marketing chưa hợp lệ.');
  }

  const gate = authority({ sendMail, now });
  const name = secure ? '__Host-marketing' : 'marketing-local';
  function setSession(res, ref) {
    const age = ref ? lifetime / 1000 : 0;
    res.setHeader('set-cookie', name + '=' + ref + '; Path=/; HttpOnly; SameSite=Strict; Max-Age=' +
      age + (secure ? '; Secure' : ''));
  }

  async function invoke(actor, session, input, timeout = 12000) {
    const response = await request(target.href, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(timeout),
      headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json' },
      body: JSON.stringify({ actor, session, input }),
    });
    requireAccess(response.status === 200, response.status);
    requireAccess(response.headers.get('content-type')?.includes('application/json'), 503);
    return response.json();
  }

  async function availableFor(user) {
    if (typeof sendMail !== 'function') return false;
    try {
      const { groups } = await invoke(user.actor, gate.binding(user), { action: 'groups' }, 3500);
      return Array.isArray(groups) && groups.length > 0;
    } catch {
      return false;
    }
  }

  async function handle(req, res, current, recheck) {
    const ref = parseCookies(req.headers.cookie || '')[name];
    const userIsCurrent = async () => {
      const user = await recheck();
      requireAccess(user && gate.binding(user) === gate.binding(current));
    };
    const unlocked = gate.lookup(current, ref);
    if (req.method === 'GET') {
      if (req.url === marketingPage) return serve(res, unlocked ? 'index.html' : 'unlock.html');
      const asset = req.url.slice(marketingApi.length + 1);
      if (!assets.has(asset) || (!unlocked && !['unlock.js', 'style.css'].includes(asset))) return denyDocument(res);
      if (unlocked && !['unlock.js', 'style.css'].includes(asset)) {
        if (!await availableFor(current) || !gate.lookup(current, ref)) return denyDocument(res);
        await userIsCurrent();
      }
      return serve(res, asset);
    }

    try {
      const input = await parseJson(req, 32768);
      if (input.action === 'lock') {
        gate.lock(current, ref);
        setSession(res, '');
        return sendJson(res, 200, { ok: true }, noStore);
      }
      await userIsCurrent();
      if (input.action === 'request-code') {
        requireAccess(Object.keys(input).length === 1, 400);
        await gate.requestCode(current, async session => {
          const { groups } = await invoke(current.actor, session, { action: 'groups' });
          requireAccess(Array.isArray(groups) && groups.length > 0);
          await userIsCurrent();
        });
        return sendJson(res, 200, { ok: true }, noStore);
      }
      if (input.action === 'verify-code') {
        requireAccess(Object.keys(input).length === 2, 400);
        const verified = gate.verify(current, input.code);
        try {
          requireAccess(await availableFor(current));
          await userIsCurrent();
          requireAccess(gate.lookup(current, verified));
        } catch (error) {
          gate.lock(current, verified);
          throw error;
        }
        setSession(res, verified);
        return sendJson(res, 200, { ok: true }, noStore);
      }
      requireAccess(permitted.has(input.action));
      const session = gate.lookup(current, ref, true);
      requireAccess(session);
      const output = await invoke(current.actor, session, input);
      await userIsCurrent();
      requireAccess(gate.lookup(current, ref) === session);
      return sendJson(res, 200, output, noStore);
    } catch (error) {
      const status = [400, 403, 409, 413, 415, 422, 429].includes(error?.status) ? error.status : 503;
      return sendJson(res, status, { error: 'Unavailable' }, noStore);
    }
  }
  return { availableFor, handle };
}
