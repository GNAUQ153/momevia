import https from 'node:https';
import { navigation } from './navigation.mjs';
import { readFileSync } from 'node:fs';
import { randomBytes, randomUUID } from 'node:crypto';
import { requireAccess as check, runningChecks } from './authority.mjs';

const value = () => randomBytes(32).toString('base64url');
const cookie = (name, data, age) => '__Host-' + name + '=' + data + '; Max-Age=' + age +
  '; Path=/; Secure; HttpOnly; SameSite=Strict';
function get(req, name) {
  const key = '__Host-' + name + '=';
  return req.headers.cookie?.split(/; */).find(s => s.startsWith(key))?.slice(key.length);
}
function secure(res) {
  res.setHeader('cache-control','private, no-store');
  res.setHeader('x-content-type-options','nosniff');
  res.setHeader('referrer-policy','no-referrer');
  res.setHeader('x-robots-tag','noindex, nofollow, noarchive');
  res.setHeader('permissions-policy','camera=(), microphone=(), geolocation=(), clipboard-read=(), clipboard-write=()');
}
function respond(res, type, body) {
  res.writeHead(200, { 'content-type': type + '; charset=utf-8' });
  res.end(body);
}
async function body(req, origin, limit = 32768) {
  check(req.method === 'POST' && req.headers.origin === origin && req.headers['x-intent'] === 'interact');
  check(req.headers['content-type'] === 'application/json' && !req.headers['content-encoding'], 415);
  const parts = [];
  let size = 0;
  for await (const part of req) {
    size += part.length;
    check(size <= limit, 413);
    parts.push(part);
  }
  try {
    const result = JSON.parse(Buffer.concat(parts).toString('utf8'));
    check(result && typeof result === 'object' && !Array.isArray(result));
    return result;
  } catch { check(false, 400); }
}

const common = "default-src 'none'; base-uri 'none'; object-src 'none'; ";
function document(res, origin, shell, en) {
  const nonce = value();
  const t = (vi, english) => en ? english : vi;
  const policy = common + "frame-ancestors 'none'; form-action 'self'; script-src 'nonce-" + nonce +
    "'; style-src 'nonce-" + nonce + "'; connect-src 'self'" +
    (shell ? ' ' + origin + '; frame-src ' + origin : "; frame-src 'none'");
  res.setHeader('content-security-policy',policy);
  if (!shell) res.setHeader('referrer-policy','strict-origin');
  const labels = {
    title: t('Quản trị','Administration'), home: t('Xem trang chính','View website'),
    open: t('Xác thực để mở','Verify to open'), wait: t('Đang chờ xác minh độc lập…','Waiting for verification…'),
    locked: t('Đã khóa. Hãy mở lại và kiểm tra quyền, cookie hoặc chính sách nhúng.',
      'Locked. Reopen and check permissions, cookies or embedding policy.'),
  };
  const logic = shell ? `
    const nav = document.querySelector('aside');
    const toggle = document.querySelector('#toggle');
    const input = nav.querySelector('input');
    function expand(open) {
      nav.hidden = !open;
      toggle.setAttribute('aria-expanded',String(open));
    }
    expand(!matchMedia('(max-width:820px)').matches);
    toggle.onclick = ()=>expand(nav.hidden);
    addEventListener('keydown',e=>{
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase()==='k') {
        e.preventDefault();
        expand(true);
        input.focus();
      } else if (e.key==='Escape' && !nav.hidden) {
        expand(false);
        toggle.focus();
      }
    });
    input.oninput = ()=>{
      for (const link of nav.querySelectorAll('a')) link.hidden = !link.textContent.toLowerCase().includes(input.value.trim().toLowerCase());
    };
    document.addEventListener('click',e=>{
      if (!closedHere && e.target.closest('a') && !confirm('${t('Rời màn hình? Phần chưa lưu sẽ mất.', 'Leave this screen and discard unsaved changes?')}')) e.preventDefault();
    });
    const child = '${origin}';
    const frame = document.createElement('iframe');
    frame.title = document.title;
    frame.sandbox = 'allow-scripts allow-same-origin';
    frame.referrerPolicy = 'no-referrer';
    const timer = setTimeout(lock, 10000);
    setTimeout(lock, 8 * 60 * 60 * 1000);
    addEventListener('message', e => {
      if (closedHere || e.origin !== child || e.source !== frame.contentWindow) return;
      if (e.data === 'close') lock();
      if (e.data === 'ready') { clearTimeout(timer); info.hidden = true; }
    });
    (async () => {
      const response = await post(child + '/pair', {});
      const { correlation } = await response.json();
      await post(location.pathname, { correlation });
      if (!closedHere) {
        frame.src = child + '/';
        main.append(frame);
      }
    })().catch(lock);` : `
    const button = document.querySelector('button');
    if (location.search || location.hash || window !== top) lock();
    button.onclick = async () => {
      if (closedHere) return;
      button.disabled = true;
      info.textContent = '${labels.wait}';
      try {
        await post(location.pathname, {});
        if (!closedHere) document.querySelector('form').submit();
      } catch { lock(); }
    };`;
  respond(res,'text/html',`<!doctype html><html lang="${en?'en':'vi'}"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1"><title>Momevia · ${labels.title}</title>
    <style nonce="${nonce}">
    *{box-sizing:border-box}body{margin:0;font:16px system-ui;background:#fbf9fd;color:#35233f}
    header,nav{display:flex;align-items:center;gap:18px}header{justify-content:space-between;padding:0 4vw;height:60px;border-bottom:1px solid #e6dcef}
    a{color:inherit;text-decoration:none}strong{color:#6b3d8a;font-size:21px}a:hover{text-decoration:underline}
    main{height:calc(100dvh - 60px);display:grid;place-items:center}section{max-width:28rem;padding:28px;text-align:center}
    h1{font-size:1.5rem}p{line-height:1.5}button{border:0;border-radius:12px;padding:13px 22px;background:#6b3d8a;color:white;font:inherit;cursor:pointer}
    .workspace{display:flex}main{flex:1;min-width:0;grid-template:100% / 100%}
    aside{width:228px;overflow:auto;flex-shrink:0;height:calc(100dvh - 60px);padding:16px;border-right:1px solid #e6dcef;background:inherit}
    aside a:not([hidden]){display:block;font-size:14px;padding:7px 9px;border-radius:7px;overflow-wrap:anywhere}
    aside a:hover,aside a:focus-visible{background:#9d70cc22;text-decoration:none}
    aside input{width:100%;padding:10px;border:1px solid #ac9cbf;border-radius:10px;margin-bottom:12px}
    aside h2{font-size:12px;letter-spacing:.04em;text-transform:uppercase;margin:17px 9px 4px;opacity:.75}
    #toggle{padding:6px 9px;background:transparent;color:inherit;border:1px solid #ac9cbf}
    .workspace{background:inherit}
    @media(max-width:820px){aside{position:absolute;z-index:1;box-shadow:6px 8px 18px #0002}}
    @media(max-width:420px){header{padding:0 9px}nav{gap:5px}#toggle+a+a{display:none}}
    iframe{grid-area:1/1;width:100%;height:100%;border:0}section{grid-area:1/1}
    @media(max-width:520px){header{font-size:13px}nav{gap:8px}strong{font-size:17px}}
    @media(prefers-color-scheme:dark){body{background:#1e1726;color:#faf6ff}strong{color:#e2bcff}}
    </style></head><body><header><nav>
    ${shell ? '<button type="button" id="toggle" aria-controls="destinations" aria-label="'+labels.title+'">☰</button>' : ''}<a href="/admin"><strong>Momevia</strong></a><a href="/admin">${labels.title}</a></nav>
    <a href="/">${labels.home}</a></header><div class="workspace">${shell ? navigation(en) : ''}<main><section>
    ${shell ? '' : '<h1>'+labels.title+'</h1><form method="post"><button type="button">'+labels.open+'</button></form>'}
    <p role="status">${shell ? labels.wait : ''}</p></section></main></div>
    <script nonce="${nonce}">
    const main = document.querySelector('main'), info = document.querySelector('p');
    const controller = new AbortController();
    let closedHere = false;
    function lock() {
      closedHere = true;
      controller.abort();
      main.replaceChildren(info);
      info.hidden = false;
      info.textContent = '${labels.locked}';
    }
    async function post(url, data) {
      const r = await fetch(url, {method:'POST', signal:controller.signal, redirect:'error', credentials:'include',
        headers:{'Content-Type':'application/json','X-Intent':'interact'},body:JSON.stringify(data)});
      if (!r.ok) throw Error();
      return r;
    }
    addEventListener('pagehide', lock);
    addEventListener('pageshow', e => { if (e.persisted) lock(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) lock(); });
    ${logic}
    </script></body></html>`);
}

const assets = new Map([['/', 'index.html'], ['/app.js','app.js'], ['/style.css','style.css'],
  ['/fields.js','fields.js'], ['/editor.js','editor.js'], ['/status.js','status.js']]);

// A public pairing reference is never a credential. Only the child host sees its
// HttpOnly browser cookie, and only a verified, single-use site opening can bind it.
export function channels({ parent, origin, tls, gate, child, invoke, measure = () => {} }) {
  for (const url of [parent, origin]) check(/^https:\/\/(site|console)\.qa\.test:\d+$/.test(url));
  check(new URL(parent).hostname !== new URL(origin).hostname && runningChecks());
  const pairs = new Map(), waiting = new Map();
  function purge() {
    for (const map of [pairs, waiting]) for (const [k,v] of map) if (v.until <= Date.now()) map.delete(k);
  }
  const privateGate = {
    enabled: gate.enabled, allowed: gate.allowed,
    async handle(req, res, current, recheck) {
      secure(res);
      const en = /^en/i.test(req.headers['accept-language']);
      const documentRequest = req.headers['sec-fetch-dest'] === 'document';
      if (req.method === 'GET' && documentRequest) return document(res, origin, false, en);
      check(req.method === 'POST' && req.headers.origin === parent);
      const id = get(req,'opening');
      if (documentRequest) {
        check(req.headers['content-type'] === 'application/x-www-form-urlencoded' && req.headers['content-length'] === '0');
        await gate.consume(id,current,'shell');
        return document(res,origin,true,en);
      }
      const data = await body(req,parent,256);
      if (!Object.keys(data).length) {
        const opening = await gate.begin(current,recheck);
        res.setHeader('set-cookie',cookie('opening',opening,120));
      } else {
        purge();
        const pair = pairs.get(data.correlation);
        check(pair && Object.keys(data).length === 1);
        pairs.delete(data.correlation);
        const ref = await gate.consume(id,current,'frame');
        waiting.set(pair.browser, { ref, until: pair.until });
        res.setHeader('set-cookie',cookie('opening','',0));
      }
      respond(res,'application/json','{}');
    },
  };
  const server = https.createServer(tls, async (req,res) => {
    const start = performance.now();
    secure(res);
    res.setHeader('content-security-policy',common + "frame-ancestors " + parent +
      "; form-action 'none'; script-src 'self'; style-src 'self'; connect-src 'self'");
    try {
      check(gate.enabled() && req.socket.remoteAddress === '127.0.0.1' && 'https://' + req.headers.host === origin);
      if (req.url === '/pair' && req.headers.origin === parent) {
        res.setHeader('access-control-allow-origin',parent);
        res.setHeader('access-control-allow-credentials','true');
        if (req.method === 'OPTIONS') {
          res.setHeader('access-control-allow-methods','POST');
          res.setHeader('access-control-allow-headers','content-type, x-intent');
          res.writeHead(204);
          return res.end();
        }
        check(!Object.keys(await body(req,parent,64)).length);
        purge();
        check(pairs.size < 64,429);
        const correlation = randomUUID(), browser = value();
        pairs.set(correlation,{browser, until:Date.now()+30000});
        res.setHeader('set-cookie',cookie('pair',browser,30));
        return respond(res,'application/json',JSON.stringify({correlation}));
      }
      let ref = get(req,'console');
      if (req.url === '/') {
        check(req.method === 'GET' && req.headers['sec-fetch-dest'] === 'iframe');
        purge();
        const key = get(req,'pair');
        const next = waiting.get(key);
        check(next);
        waiting.delete(key);
        ref = next.ref;
        res.setHeader('set-cookie',[cookie('console',ref,28800),cookie('pair','',0)]);
      }
      await child.lookup(ref);
      if (req.url === '/action') {
        const input = await body(req,origin);
        await child.lookup(ref,true);
        let output;
        if (input.action === 'groups') {
          check(Object.keys(input).length === 1,400);
          output = { groups: await child.groups(ref) };
        } else output = await invoke(ref,input);
        await child.lookup(ref);
        measure(performance.now()-start);
        return respond(res,'application/json',JSON.stringify(output));
      }
      check(req.method === 'GET' && assets.has(req.url));
      const name = assets.get(req.url);
      const type = name.endsWith('.css') ? 'text/css' : name.endsWith('.js') ? 'text/javascript' : 'text/html';
      if (req.url !== '/') check(req.headers['sec-fetch-dest'] === (type === 'text/css' ? 'style' : 'script'));
      const source = readFileSync(new URL('./ui/'+name,import.meta.url),'utf8');
      respond(res,type,source.replaceAll('__PARENT__',parent));
    } catch (error) {
      res.writeHead([400,403,409,413,415,422,429,503].includes(error.status) ? error.status : 503);
      res.end();
    }
  });
  return { privateGate, server };
}
