// One bounded stage per invocation. Production domains are never legitimate inputs.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { createHmac, randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { setTimeout as delay } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { summarizeLoad } from './backend-load.mjs';

const prodEnv = 'ea0041cb-3aea-436a-b2ab-a801eb6409a3';
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const budgets = { static: 1000, read: 1000, reply: 1500, login: 1500 };
const maxBytes = 8 * 1024 * 1024;
function stagingOrigin(raw) {
  const url = new URL(raw);
  assert.equal(raw, url.origin);
  assert.equal(url.protocol, 'https:');
  assert.ok(!url.port && /(?:^|[.-])staging(?:[.-]|$)/.test(url.hostname), 'Require a dedicated staging hostname');
  return url.origin;
}

export function validateStage(c, journey, vus) {
  const front = stagingOrigin(c.front), backend = stagingOrigin(c.backend);
  assert.notEqual(front, backend);
  assert.ok(Object.hasOwn(budgets, journey) && [1,2,5,10].includes(vus));
  assert.ok(uuid.test(c.environmentId) && c.environmentId !== prodEnv);
  assert.ok(uuid.test(c.databaseUuid));
  assert.ok(uuid.test(c.marker) && /^[A-Za-z0-9_-]{18,48}$/.test(c.slug));
  assert.ok(/^[a-zA-Z0-9_]*staging[a-zA-Z0-9_]*$/.test(c.database));
  assert.ok(c.verifiedDatabaseIsolation === true && c.verifiedPhpOrigin === true,
    'Verify the deployed MySQL binding and PHP host before preflight');
  assert.ok(/^\/assets\/[a-zA-Z0-9_./-]+\.(?:css|js)$/.test(c.asset) && !c.asset.includes('..'));
  if (journey === 'login') {
    assert.ok(Array.isArray(c.accounts) && c.accounts.length >= vus);
    const accounts = c.accounts.slice(0,vus);
    assert.ok(accounts.every(a => /^[^@\s]+@example\.test$/.test(a.email) && typeof a.password === 'string' && a.password));
    assert.equal(new Set(accounts.map(a=>a.email.toLowerCase())).size, vus);
  }
}

async function readResponse(response) {
  const chunks = [];
  let bytes = 0;
  for await (const chunk of response.body ?? []) {
    bytes += chunk.length;
    if (bytes > maxBytes) throw new Error('body_limit');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

async function request(origin, path, body, headers = {}) {
  const response = await fetch(origin + path, { method: body ? 'POST' : 'GET', redirect: 'manual',
    signal: AbortSignal.timeout(5000), headers: body ? { origin, 'content-type': 'application/json' } : headers,
    body: body ? JSON.stringify(body) : undefined });
  return { status: response.status, headers: response.headers, body: await readResponse(response) };
}
function isGift(body,c) {
  const gift = JSON.parse(body).gift;
  return gift?.slug === c.slug && gift.documentSnapshot?.bindings?.message?.value === c.marker;
}
export async function verifyStage(c, get = request) {
  const marker = await get(c.front,'/.well-known/momevia-staging.txt');
  assert.ok(marker.status === 200 && marker.body.trim() === c.marker, 'Frontend marker mismatch');
  for (const origin of [c.backend,c.front]) {
    const nonce = randomUUID();
    const expected = createHmac('sha256',c.databaseUuid).update([nonce,c.environmentId,c.database].join('\n')).digest('hex');
    const health = await get(origin,'/api/designs/health',undefined,{'x-momevia-staging-check':nonce});
    assert.equal(health.headers.get('x-momevia-staging-db'),expected,'Physical staging database mismatch');
    if (origin === c.front) assert.equal(health.headers.get('x-momevia-staging-upstream'),c.backend);
    assert.ok(health.status === 200 && health.headers.get('x-momevia-staging-id') === c.environmentId &&
      JSON.parse(health.body).profile?.mode === 'mysql' && JSON.parse(health.body).profile?.supported === true, 'Relay/backend environment or storage mismatch');
    const gift = await get(origin,'/api/gifts/gifts/' + c.slug);
    assert.ok(gift.status === 200 && isGift(gift.body,c), 'Missing unique staging MySQL fixture');
  }
}

const policyKeys = { login: ['errors.auth.attempts'], reply: ['errors.gift.replyBusy','errors.gift.replyLimit'] };
export async function runStage(c, journey, vus, { transport = request, pause = delay } = {}) {
  validateStage(c,journey,vus);
  await verifyStage(c, transport);
  const samples = [], startedAt = new Date().toISOString(), start = performance.now();
  const path = '/api/gifts/gifts/' + c.slug;
  let stopped = false, attempts = 0, completed = 0, inFlight = 0, clientPeak = 0;
  async function hit(route, expected, validate, body, headers) {
    if (stopped) return false;
    const begin = performance.now();
    clientPeak = Math.max(clientPeak, ++inFlight);
    let status = null, error = null, bytes = 0;
    try {
      const result = await transport(c.front,route,body,headers);
      status = result.status;
      bytes = Buffer.byteLength(result.body);
      if (status === 429) {
        let key;
        try { key = JSON.parse(result.body).messageKey; } catch { /* edge response */ }
        error = policyKeys[journey]?.includes(key) ? 'policy_429' : 'unclassified_429';
      } else if (status !== expected || !validate(result)) error = 'unexpected_response';
    } catch (e) {
      error = e.name === 'TimeoutError' || e.name === 'AbortError' ? 'timeout' : 'transport_or_payload';
    } finally { inFlight--; }
    samples.push({ route, expected, status, bytes, error, elapsedMs: performance.now()-begin });
    if (error) stopped = true;
    return !error;
  }
  const readerPath = path + '/status?view=reader-v1';
  await Promise.all(Array.from({length:vus},async (_,i) => {
    for (let n=0; n<5 && !stopped; n++) {
      attempts++;
      let ok;
      if (journey === 'static' || journey === 'read') {
        ok = await hit(journey === 'static' ? '/' : '/g/'+c.slug, 200,
          r => r.headers.get('content-type')?.includes('text/html') && r.body.includes('<html'));
        if (ok && journey === 'static') ok = await hit(c.asset,200,r =>
          /(?:css|javascript)/.test(r.headers.get('content-type')) && r.body.length > 0);
        if (ok && journey === 'read') {
          await pause(2000);
          let etag;
          ok = await hit(readerPath, 200, response => {
            etag = response.headers.get('etag');
            return Boolean(etag) && isGift(response.body, c);
          });
          if (ok) {
            await pause(5000);
            ok = await hit(readerPath, 304, response =>
              response.body === '' && response.headers.get('etag') === etag,
            undefined, { 'if-none-match': etag });
          }
        }
      } else if (journey === 'reply') {
        ok = await hit(path,200,r=>isGift(r.body,c));
        if (ok) {
          await pause(3000);
          ok = await hit(path+'/replies',201,r=>Boolean(JSON.parse(r.body).reply?.id),
            { name:'QA Staging', message:'Staging performance fixture' });
        }
      } else {
        const {email,password} = c.accounts[i];
        ok = await hit('/api/auth/login',200,r=>JSON.parse(r.body).user?.email === email &&
          r.headers.getSetCookie().length > 0, {email,password});
      }
      if (ok) completed++;
      if (!stopped && n<4) await pause(2000);
    }
  }));
  const elapsed = performance.now()-start;
  const result = summarizeLoad(samples,elapsed);
  const reader = {};
  if (journey === 'read') {
    for (const [name, expected] of [['open', 200], ['revalidate', 304]]) {
      const group = samples.filter(sample => sample.route === readerPath && sample.expected === expected);
      reader[name] = summarizeLoad(group, elapsed);
    }
  }
  const endedAt = new Date().toISOString();
  await pause(30_000);
  let recoveryProbePassed = true;
  try { await verifyStage(c, transport); } catch { recoveryProbePassed = false; }
  return { journey, vus, startedAt, endedAt, journeysAttempted:attempts, recoveryProbePassed,
    requestsPerAttemptedJourney:result.requests/attempts, policy429:result.errors.policy_429 ?? 0,
    unclassified429:result.errors.unclassified_429 ?? 0, timeouts:result.errors.timeout ?? 0,
    serverErrors:Object.entries(result.status).reduce((n,[status,count])=>n+(Number(status)>=500 ? count : 0),0),
    journeysCompleted:completed, clientPeakInFlight:clientPeak, ...result, ...(journey === 'read' && { reader }),
    httpPassed:recoveryProbePassed && completed === vus*5 && !result.failed && result.latencyMs.p95 <= budgets[journey],
    p95BudgetMs:budgets[journey], expectedRequestsPerCompletedJourney:{ login:1, static:2, reply:2, read:3 }[journey] };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const [file,journey,count] = process.argv.slice(2);
    const result = await runStage(JSON.parse(await fs.readFile(file,'utf8')),journey,Number(count));
    console.log(JSON.stringify(result,null,2));
    if (!result.httpPassed) process.exitCode = 1;
  } catch {
    console.error('Staging preflight failed. Check the private fixture, HTTPS origins, environment and database markers.');
    process.exitCode = 1;
  }
}
