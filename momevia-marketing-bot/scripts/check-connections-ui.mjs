// Chạy bằng Playwright của kho Momevia. Chromium không được kết nối mạng.
// Adapter HTTP dưới đây chuyển thẳng yêu cầu sang cổng riêng và Worker thật.
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { mkdtemp } from 'node:fs/promises';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { privateDocument, marketingApi, marketingPage } from '../../src/shared/access/private-document.mjs';
import { parseCookies } from '../../src/shared/security.mjs';
import { createMarketingGate } from '../../private-console/http.mjs';
import { marketingAdminPath } from '../src/admin-grants.mjs';
import { exerciseWizard } from './wizard-ui.mjs';
import { checkAccount } from './check-account-ui.mjs';

const baseUrl = 'https://console.example';
const target = 'https://worker.example' + marketingAdminPath;
const randomKey = () => randomBytes(32).toString('base64url');
const browser = await chromium.launch({ headless: true, channel: 'chromium', args: [
  '--disable-background-networking', '--host-resolver-rules=MAP * ~NOTFOUND'
] });

async function exercise(app, worker, verifyPreview, wizard=false, probe=false, handoff=false) {
  const {env,sql,send} = app;
  assert.deepEqual(sql.prepare('PRAGMA database_list').all().map(r=>r.file),['']);
  assert.equal(env.DELIVERY,'mock');
  assert.equal((await send('/start')).status,200);
  if(wizard)assert.equal((await send('/start',1,-20)).status,200);
  const {g,chat,member} = sql.prepare(`SELECT t.g,t.chat,m.user member FROM groups t
    JOIN members m ON m.g=t.g WHERE m.role='admin'`).get();
  await send('/settings keywords thiệp');
  await send('/settings apply');
  if(handoff)await send('/settings target here');
  const user = {id:randomUUID(),role:'admin',email:'test@example.org',emailVerifiedAt:env.CLOCK(),provider:'email'};
  const session = randomKey(), claims = {sub:user.id,role:user.role,jti:randomUUID()};
  const identity = {
    sessions:{find:async token=>token===session?claims:null},
    service:{users:{get:async id=>id===user.id?user:null}},
  };
  const grant = {actor:user.id,id:randomUUID(),label:'Nhóm thử nghiệm',chat,member,topic:null,
    permissions:['open','status','content','sources','schedule','ai']};
  const permissions = names => {
    env.MARKETING_ADMIN_GRANTS = JSON.stringify([{...grant,permissions:names}]);
  };
  if(wizard)grant.permissions.push('profile');
  const setSecondGroup = (enabled,restricted=false) => {
    env.MARKETING_ADMIN_GRANTS = JSON.stringify(enabled?[grant,{...grant,id:'two',chat:'-20',
      label:'Nhóm thử nghiệm thứ hai',permissions:restricted?['open','status']:['open','status','content','profile']}]:[grant]);
  };
  permissions(verifyPreview?grant.permissions:['open','status','content']);
  env.MARKETING_ADMIN_KEY = randomKey();
  const threads = {account:randomUUID(),token:randomKey(),daily:10,queries:['thiệp'],
    scopes:['threads_basic','threads_keyword_search'],purpose:'manage_business_presence'};
  env.SOCIAL_FIXTURES = {[g]:{threads}};
  const initialDeliveries = sql.prepare('SELECT count(*) n FROM deliveries').get().n;
  if(verifyPreview&&!probe){
    // DB mới, chỉ dùng API quản trị trong RAM sau khi nhập thông tin giả.
    // Không gọi lệnh Telegram hoặc chạy lịch ở nhánh này.
    delete env.DELIVERY;
    Object.assign(env,{BOT_TOKEN:env.BOT_ID+':'+randomKey(),CONFIRMED_BOT:env.BOT_ID,CONFIRMED_CHATS:chat});
  }
  let sourceCalls = 0,telegramCalls=0,loseFinalize=false;
  const restore=globalThis.fetch;
  if(handoff){
    env.DELIVERY='authorized';
    globalThis.fetch=async(url,init)=>{
      telegramCalls++;
      assert.equal(new URL(url).hostname,'api.telegram.org');
      assert.equal(JSON.parse(init.body).chat_id,chat);
      return Response.json({ok:true,result:{message_id:telegramCalls}});
    };
  }
  env.SOURCE_FIXTURE = () => { sourceCalls++; throw Error('Không quét khi sửa cài đặt'); };
  if(probe){
    delete env.RSS_FIXTURE;
    env.SOURCE_FIXTURE=async href=>{
      const url=new URL(href);
      assert.equal(url.hostname,'trends.google.com');
      assert.equal(url.searchParams.get('geo'),'VN');
      sourceCalls++;
      return new Response('<rss><channel><title>Google Trends</title></channel></rss>',{headers:{'Content-Type':'application/rss+xml'}});
    };
  }
  const secrets = [env.BOT_SECRET,env.BOT_TOKEN,env.MARKETING_ADMIN_KEY,threads.token,threads.account,session].filter(Boolean);
  const safe = text => assert.ok(!secrets.some(s=>text.includes(s)),'Giao diện để lộ thông tin kết nối');
  let code;
  const calls = [],errors = [];
  const config = {baseUrl};
  const gate = createMarketingGate({
    url:target,key:env.MARKETING_ADMIN_KEY,config,now:env.CLOCK,
    sendMail: async mail => {
      assert.equal(mail.to,user.email);
      code = mail.text.match(/\b\d{8}\b/u)?.[0];
    },
    request: async (url,options) => {
      assert.equal(url,target);
      const {input} = JSON.parse(options.body);
      const res = await worker.fetch(new Request(url,options),env,{waitUntil:()=>{}});
      calls.push({action:input.action,section:input.section,status:res.status});
      return res;
    },
  });
  const context = await browser.newContext({offline:true,locale:'vi-VN',serviceWorkers:'block',
    acceptDownloads:false,viewport:{width:1280,height:900}});
  await context.addCookies([{url:baseUrl,name:'session',value:session,secure:true,httpOnly:true}]);
  const page = await context.newPage();
  page.setDefaultTimeout(7000);
  page.on('pageerror',()=>errors.push('Lỗi JavaScript trên giao diện'));
  let loseConfirmation = false;
  let loseProbe=false;
  await page.route('**/*',async route=>{
    const request = route.request(),url = new URL(request.url());
    try {
      assert.ok(url.origin===baseUrl && !url.search &&
        (url.pathname===marketingPage || url.pathname.startsWith(marketingApi+'/')),'Đường dẫn ngoài cổng thử');
      const payload = request.postDataBuffer();
      if(payload) safe(payload.toString());
      const req = Object.assign(Readable.from(payload?[payload]:[]),{
        headers:await request.allHeaders(),url:url.pathname,method:request.method(),
      });
      const result = {headers:{}};
      const res = {
        setHeader(key,value){result.headers[key]=value;},
        writeHead(status,headers){result.status=status;Object.assign(result.headers,headers);this.headersSent=true;},
        end(body=''){result.body=body;},
        destroy(){throw Error('Phản hồi cổng quản trị không hoàn tất');},
      };
      await privateDocument(req,res,config,gate,identity,u=>u?.role==='admin',parseCookies);
      safe(String(result.body));
      const action = payload && JSON.parse(payload).action;
      if(loseFinalize && action==='finalize' && result.status===200){
        loseFinalize=false;
        return await route.abort('failed');
      }
      if(loseProbe && action==='probe' && result.status===200){
        loseProbe=false;
        return await route.abort('failed');
      }
      if(loseConfirmation && action==='apply' && result.status===200){
        loseConfirmation=false;
        return await route.abort('failed');
      }
      await route.fulfill(result);
    }catch(error){
      errors.push(error.message);
      await route.abort().catch(()=>{});
    }
  });
  const field = id => page.locator('#'+id);
  const click = id => field(id).click();
  async function ready(id) {
    await page.locator('#'+id+':enabled').waitFor({state:'visible'});
  }
  async function action(id,name=id,status=200) {
    const wait = page.waitForResponse(response=> {
      const req = response.request();
      return req.method()==='POST' && req.postDataJSON().action===name;
    });
    const [response] = await Promise.all([wait,click(id)]);
    assert.equal(response.status(),status,name);
    assert.deepEqual(calls.at(-1),{action:name,section:'connections',status});
    if(status===200)await ready('read');
  }
  async function preview(){
    assert.ok(await field('apply').isDisabled());
    await action('preview');
    await ready('confirm-connections');
    assert.ok(await field('apply').isDisabled());
    await field('confirm-connections').check();
    await ready('apply');
  }
  const versions = () => sql.prepare('SELECT field,rev,value FROM settings_versions WHERE g=? ORDER BY field,rev').all(g);
  async function layout(lang) {
    assert.equal(await page.locator('html').getAttribute('lang'),lang);
    safe(await page.content());
    const overflow = await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
    assert.ok(overflow<=1,'Tràn ngang '+overflow+' px');
    for(const id of ['rssMode','telegramMode','aiMode']){
      const card = page.locator('[data-field="'+id+'"]');
      assert.ok(await card.isVisible(),id);
      assert.match(await card.innerText(),lang==='vi'?/Chỉ xem/:/Read only/);
      assert.equal(await card.locator('select:enabled').count(),0);
    }
    for(const id of ['threadsMode','trendSummary']){
      assert.ok(await field(id).isVisible(),id);
      assert.equal(await field(id).evaluate(element=>element.tagName),'SELECT');
    }
  }
  async function reload(){
    await action('read');
    await ready('threadsMode');
    assert.equal(await field('threadsMode').inputValue(),'stats');
    assert.ok(await field('source-threads').isChecked());
  }
  async function unlock(reopen=false,multiple=false){
    if(reopen){
      // Mô phỏng hết phiên để kiểm lại quyền và dữ liệu sau khi tải lại trang.
      app.setNow(env.CLOCK()+16*60_000);
      await page.reload();
    }else await page.goto(baseUrl+marketingPage);
    code=undefined;
    await click('request');
    await page.locator('input[name=code]').waitFor({state:'visible'});
    assert.ok(code,'Thiếu mã xác nhận trong hộp giả');
    await page.locator('input[name=code]').fill(code);
    await click('open');
    if(multiple){
      await page.locator('#groups:enabled option').nth(2).waitFor({state:'attached'});
      return;
    }
    await page.locator('#view h2').waitFor();
    await ready('sections');
  }
  async function openConnections(){
    assert.equal(await page.locator('#sections option[value=connections]').count(),1,'Thiếu mục connections');
    await field('sections').selectOption('connections');
    await ready(verifyPreview?'telegramMode':'threadsMode');
  }
  let directory;
  async function capture(name){
    if(!process.argv.includes('--capture'))return;
    safe(await page.content());
    directory??=await mkdtemp(fileURLToPath(new URL('../dist/connections-',import.meta.url)));
    const path=join(directory,name+'.png');
    await page.screenshot({path,fullPage:true});
    console.log(path);
  }
  function isolated(){
    if(!probe)assert.equal(sourceCalls,0);
    assert.equal(sql.prepare('SELECT count(*) n FROM deliveries').get().n,initialDeliveries);
    for(const table of ['ai_usage','social_calls','schedules','ideas','trend_runs'])
      assert.equal(sql.prepare('SELECT count(*) n FROM '+table).get().n,0,table);
    assert.deepEqual(errors,[]);
  }
  try {
    if(handoff){
      const {exerciseHandoff}=await import('./wizard-ui.mjs');
      const confirmInTelegram=async operation=>{
        assert.equal(telegramCalls,0);
        const response=await send('/confirm '+operation);
        assert.equal(response.status,200);
        assert.equal(telegramCalls,1);
        return response;
      };
      const verifyIsolation=()=>{
        assert.equal(sourceCalls,0);
        assert.equal(telegramCalls,1);
        assert.equal(sql.prepare('SELECT count(*) n FROM deliveries').get().n,initialDeliveries+1);
        assert.equal(sql.prepare('SELECT count(*) n FROM schedules WHERE active=0 AND scan=1').get().n,1);
        for(const table of ['ai_usage','social_calls','ideas','trend_runs'])
          assert.equal(sql.prepare('SELECT count(*) n FROM '+table).get().n,0,table);
        assert.deepEqual(errors,[]);
      };
      return await exerciseHandoff({page,app,unlock,capture,calls,confirmInTelegram,
        loseFinalizeResponse:()=>{loseFinalize=true},verifyIsolation});
    }
    if(probe){
      const {exerciseProbe}=await import('./wizard-ui.mjs');
      return await exerciseProbe({page,app,unlock,capture,calls,probeCalls:()=>sourceCalls,
        loseProbeResponse:()=>{loseProbe=true},verifyIsolation:isolated});
    }
    if(wizard)return await exerciseWizard({page,app,unlock,capture,calls,versions,setSecondGroup,
      loseApplyResponse:()=>{loseConfirmation=true},verifyIsolation:isolated});
    await unlock();
    if(verifyPreview){
      await openConnections();
      const telegram=field('telegramMode'),rss=field('rssMode');
      assert.equal(await telegram.inputValue(),'preview');
      assert.equal(await rss.inputValue(),'off');
      const initial=versions();
      await telegram.selectOption('authorized');
      await rss.selectOption('read');
      await preview();
      assert.match(await page.locator('.connection-review').innerText(),/gửi tin thật/);
      await rss.selectOption('off');
      assert.equal(await field('confirm-connections').count(),0);
      assert.ok(await field('apply').isDisabled());
      await rss.selectOption('read');
      await preview();
      assert.deepEqual(versions(),initial);
      await action('apply');
      await action('read');
      assert.equal(await telegram.inputValue(),'authorized');
      assert.equal(await rss.inputValue(),'read');
      await telegram.selectOption('preview');
      await rss.selectOption('off');
      await preview();
      await action('apply');
      await action('read');
      assert.equal(await telegram.inputValue(),'preview');
      assert.equal(await rss.inputValue(),'off');
      safe(await page.content());
      isolated();
      console.log('PASS · Preview với kết nối giả. Đổi lựa chọn hủy xác nhận, cấp và thu hồi quyền Telegram, RSS trong RAM.');
      return;
    }
    console.log('PASS · Mở cổng quản trị qua hộp thư giả và Worker SQLite RAM.');
    assert.equal(await page.locator('#sections option[value=connections]').count(),0);
    permissions(['open','status','content','sources']);
    await unlock(true);
    await openConnections();
    for(const id of ['telegramMode','aiMode','trendSummary'])
      assert.equal(await page.locator('[data-field="'+id+'"]').count(),0);
    console.log('PASS · Quyền nội dung chưa đủ để mở kết nối. Quyền nguồn không mở lịch hoặc AI.');
    permissions(grant.permissions);
    await unlock(true);
    await openConnections();
    await layout('vi');
    const before = versions();
    const missing = page.locator('details.connection-missing');
    const mastodon = page.locator('[data-field="mastodonMode"]');
    assert.equal(await mastodon.isVisible(),false);
    await missing.locator('summary').click();
    assert.ok(await mastodon.isVisible());
    await missing.locator('summary').click();
    await field('source-mastodon').check();
    assert.ok(await mastodon.isVisible());
    assert.equal(await mastodon.locator('select:enabled').count(),0);
    await field('source-mastodon').uncheck();
    assert.equal(await mastodon.isVisible(),false);
    await field('source-threads').check();
    assert.equal(await page.locator('[data-field="threadsMode"] .connection-info .warn').isVisible(),false);
    await field('threadsMode').selectOption('stats');
    await field('trendSummary').selectOption('daily');
    await preview();
    await capture('vi-desktop');
    assert.deepEqual(versions(),before,'Xem trước đã ghi thiết lập');
    await action('apply');
    await reload();
    assert.equal(await field('trendSummary').inputValue(),'daily');
    const saved = versions();
    assert.ok(saved.length>before.length);
    await unlock(true);
    await openConnections();
    assert.equal(await field('trendSummary').inputValue(),'daily');
    assert.equal(await field('threadsMode').inputValue(),'stats');
    assert.ok(await field('source-threads').isChecked());
    console.log('PASS · Chọn nguồn, xem trước, xác nhận, lưu và đọc lại.');
    await page.setViewportSize({width:375,height:812});
    await click('lang');
    await layout('en');
    assert.equal(await field('section-label').innerText(),'Section');
    await field('trendSummary').selectOption('both');
    await preview();
    await capture('en-mobile');
    loseConfirmation=true;
    await click('apply');
    await ready('result');
    const committed = versions();
    assert.ok(committed.length>saved.length);
    await action('result');
    assert.deepEqual(versions(),committed);
    await reload();
    assert.equal(await field('trendSummary').inputValue(),'both');
    assert.equal(calls.filter(c=>c.action==='apply').length,2);
    console.log('PASS · Màn hình 375 px, tiếng Anh và đối soát khi mất phản hồi lưu.');
    await click('lang');
    await layout('vi');
    await field('trendSummary').selectOption('off');
    await preview();
    sql.prepare("UPDATE members SET role='editor' WHERE g=? AND user=?").run(g,member);
    await action('apply','apply',403);
    await page.locator('main h1').filter({hasText:'đã khóa'}).waitFor();
    assert.equal(await field('apply').count(),0);
    assert.deepEqual(versions(),committed);
    isolated();
    console.log('PASS · Thu hồi quản trị trả 403, khóa trang và giữ dữ liệu. Không gọi dịch vụ ngoài.');
  } catch(error) {
    console.error('Các thao tác Worker',calls,errors);
    throw error;
  } finally { globalThis.fetch=restore; await context.close(); }
}

try {
  // Khởi chạy trình duyệt trước khi fixture khóa socket Node trong tiến trình này.
  const {fixture} = await import('./simulation.mjs');
  const {default:worker} = await import('../src/worker.mjs');
  const only=['probe','wizard','handoff'].find(key=>process.argv.includes('--'+key));
  if(!only)await checkAccount(browser);
  for(const variant of only?[only]:[false,true,'wizard','probe','handoff']){
    const app = fixture();
    try { await exercise(app,worker,Boolean(variant),typeof variant==='string',variant==='probe',variant==='handoff'); }
    finally { app.close(); }
  }
} finally { await browser.close(); }
