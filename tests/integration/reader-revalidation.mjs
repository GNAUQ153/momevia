import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { chromium } from 'playwright';
import { createDocument } from '../../web/js/shared/canvas/index.js';
import { createCardDesign } from '../../web/js/shared/card-studio/index.js';
import { checkRecipientSwitch } from '../browser/gifts/recipient-switch.mjs';

// Isolate all data, secrets and DB bindings from the checkout. No request interception:
// Playwright routing would disable the actual browser HTTP cache we need to verify.
const directory = mkdtempSync(path.join(os.tmpdir(), 'momevia-reader-cache-'));
const original = process.cwd(), browserChannel = process.env.BROWSER_CHANNEL;
let browser, server, app;
try {
  process.chdir(directory);
  for (const name of Object.keys(process.env)) {
    if (!/^(PATH|HOME|USERPROFILE|TEMP|TMP|SYSTEMROOT|WINDIR|COMSPEC|PATHEXT|APPDATA|LOCALAPPDATA|PROGRAMFILES(?:\(X86\))?|PLAYWRIGHT_BROWSERS_PATH)$/i.test(name)) delete process.env[name];
  }
  Object.assign(process.env, { NODE_ENV:'test', MOMEVIA_DATA_DIR:directory, JWT_SECRET:randomUUID(), INTERNAL_SERVICE_KEY:randomUUID(),
    PUBLIC_BASE_URL:'http://127.0.0.1', PAYMENT_ENABLED:'false', PAYMENT_LIVE_ENABLED:'false' });
  const { createHttpApp } = await import('../../src/server/app.mjs');
  const { environment } = await import('../../src/shared/runtime/config.mjs');
  const config = environment();
  app = await createHttpApp(config,{ staticOptions:{preferSourceClient:!process.argv.includes('--built')} });
  const repo = app.modules.gifts.service.giftsRepo;
  const people = ['An','Minh'].map(name => ({id:randomUUID(),name,token:randomUUID()}));
  const gift = { id:randomUUID(), slug:randomUUID(), userId:'qa', recipientName:'Guest', senderName:'Sender',
    message:'First', createdAt:new Date().toISOString(), expiresAt:new Date(Date.now()+86400000).toISOString(),
    recipientMode:'list', recipients:people, documentSnapshot:createDocument(), access:{open:'link',read:'sender',send:'link'} };
  repo.insert(gift);
  const endpoint = '/api/gifts/gifts/'+gift.slug, seen=[];
  server = app.listen(0,'127.0.0.1');
  server.on('request',(req,res)=>{
    if (!req.url.startsWith(endpoint)) return;
    res.once('finish',()=>seen.push({path:req.url.split('?')[0], status:res.statusCode, tag:req.headers['if-none-match']}));
  });
  await once(server,'listening');
  const origin='http://127.0.0.1:'+server.address().port;
  config.allowedOrigins.push(origin);
  browser = await chromium.launch({channel:browserChannel, args:['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']});
  const context=await browser.newContext();
  let page=await context.newPage();
  const url=person=>origin+'/g/'+gift.slug+'?r='+person.token;
  async function open(action,status,name) {
    seen.length=0;
    const ready=page.waitForResponse(r=>r.url().startsWith(origin+endpoint+'/status?') && r.url().includes('view=reader-v1'));
    const [res]=await Promise.all([ready,action()]);
    if (status===403 || status===410) {
      assert.equal(res.status(),status);
      assert.equal((await res.json()).gift,undefined);
      assert.equal(await page.locator('#canvas-public-player').count(),0);
    } else {
      const {gift:view}=await res.json();
      assert.equal(view.recipientName,name);
      await page.locator('#canvas-public-player').waitFor();
    }
    assert.deepEqual(seen.map(r=>[r.path,r.status]),[[endpoint+'/status',status]]);
    if(status===304) assert.ok(seen[0].tag);
  }
  await open(()=>page.goto(url(people[0])),200,'An');
  await open(()=>page.reload(),304,'An');
  repo.update(gift.id,{message:'Changed'});
  await open(()=>page.reload(),200,'An');
  await open(()=>page.goto(url(people[1])),200,'Minh');
  // Real browser cache survives closing the tab, within the same browser profile.
  await page.close();page=await context.newPage();
  await open(()=>page.goto(url(people[1])),304,'Minh');
  await context.setOffline(true);
  const offline = await page.evaluate(async url => {
    try { await fetch(url, { cache:'no-cache' }); return 'served'; } catch { return 'unavailable'; }
  }, origin+endpoint+'/status?r='+people[1].token+'&view=reader-v1');
  assert.equal(offline,'unavailable');
  await context.setOffline(false);
  repo.update(gift.id,{access:{open:'invite',send:'invite',read:'sender'},inviteToken:randomUUID()});
  await open(()=>page.reload(),403);
  repo.update(gift.id,{revokedAt:new Date().toISOString()});
  await open(()=>page.reload(),410);
  const selfGift = {
    ...gift, id: randomUUID(), slug: randomUUID(), recipientMode: 'self', recipients: [],
    documentSnapshot: { ...createDocument(), cardStudio: createCardDesign() },
    access: { open: 'invite', read: 'sender', send: 'invite' }, inviteToken: randomUUID(),
  };
  await app.modules.designs.repository.change(state => {
    state.publications[selfGift.id] = { ownerId: selfGift.userId, result: { gift: selfGift } };
  });
  const shared = new URL('/g/' + selfGift.slug, origin);
  shared.searchParams.set('invite', selfGift.inviteToken);
  await page.goto(shared.href);
  const form = page.locator('[data-recipient-gate]');
  await form.locator('[name=cardName]').fill('An');
  const registration = page.waitForResponse(res => res.request().method() === 'POST' &&
    new URL(res.url()).pathname === '/api/gifts/gifts/' + selfGift.slug + '/recipient');
  await form.locator('[type=submit]').click();
  const registered = await registration;
  assert.equal(registered.status(), 200, await registered.text());
  const { token } = registered.request().postDataJSON();
  await page.locator('#canvas-public-player .cs-env-stage').waitFor();
  await checkRecipientSwitch(page, shared.href, token, 'Lan Anh', { confirmChange: true });
  console.log('PASS Đổi người nhận trên link cá nhân của thiệp tự nhập tên');
  console.log('PASS Chromium and monolith: 200 first open, 304 reload, 200 edit, separate recipients, 304 new tab, 403 lost permission, 410 revoked');
} finally {
  await browser?.close();
  if(server?.listening){server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
  await app?.close();
  process.chdir(original);
  if(path.dirname(directory)===os.tmpdir() && path.basename(directory).startsWith('momevia-reader-cache-'))rmSync(directory,{recursive:true,force:true});
}
