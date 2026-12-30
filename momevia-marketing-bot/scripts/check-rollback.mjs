// S53. Chỉ nhận SHA đã kiểm tra của chính kho này. Bundle cũ và DB đều ở RAM.
import assert from 'node:assert/strict';
import {relative,dirname} from 'node:path';
import {execFileSync} from 'node:child_process';
import {build} from 'esbuild';
import {fixture} from './simulation.mjs';
import {pump} from '../src/worker.mjs';
import {enqueue} from '../src/outbox.mjs';
import {rssGuardFor} from '../src/trend-guard.mjs';
import {runAdministration} from '../src/administration.mjs';
import {getSettings} from '../src/settings.mjs';

const git=(...args)=>execFileSync('git',args,{encoding:'utf8',env:{...process.env,GIT_NO_LAZY_FETCH:'1'}});
const sha=process.argv[2];
assert.match(sha,/^[a-f0-9]{40}$/);
const prefix=git('rev-parse','--show-prefix').trim();
assert.equal(prefix,'momevia-marketing-bot/');
const {outputFiles}=await build({
  stdin:{contents:"export * from './src/worker.mjs';export {default} from './src/worker.mjs';export {getSettings} from './src/settings.mjs'",resolveDir:process.cwd()},
  platform:'browser',format:'esm',bundle:true,write:false,
  plugins:[{name:'git-source',setup(b){
    b.onLoad({filter:/\.mjs$/},({path})=>{
      const file=relative(process.cwd(),path).replaceAll('\\','/');
      if(file.startsWith('src/'))return {contents:git('show',sha+':'+prefix+file),loader:'js',resolveDir:dirname(path)};
    });
  }}]
});
const old=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'));
const a=fixture(),{env,sql,db,send}=a;
const g=env.BOT_ID+':-10',rows=q=>sql.prepare(q).all(),one=q=>sql.prepare(q).get();
try {
  for(const cmd of ['/start','/settings target here','/calendar send on','/settings set tone active-tone','/settings apply',
    '/settings set tone keep-draft','/setup check rss','/settings role 2 remove'])
    assert.equal((await send(cmd)).status,200);
  a.setNow(env.CLOCK()+3600000);
  await pump(env,true);
  assert.ok(one("SELECT 1 FROM deliveries WHERE state='review'"));
  const rights={actor:'fixture',member:'1',bot:env.BOT_ID,g,topic:0,revision:one('SELECT target_version FROM groups').target_version,
    session:'test',permissions:['open','status','content','profile','schedule']};
  const api=(action,more={})=>runAdministration({env,authorize:async()=>rights,session:rights.session,
    input:{section:'profile',group:'fixture',action,...more}});
  const view=await api('read'),tone=view.fields.find(v=>v.key==='tone');
  await api('draft',{context:view.context,operation:crypto.randomUUID(),changes:[{key:'tone',value:'keep-web',base:tone.rev,draftRev:0}]});
  assert.equal(one("SELECT count(*) n FROM settings_drafts WHERE field='tone'").n,2);
  let handed=0;
  env.TELEGRAM_MOCK=()=>{handed++;throw Error('ACK')};
  await send('/help');
  assert.equal(handed,1);
  assert.ok(one("SELECT 1 FROM deliveries WHERE state='unknown'"));
  const c={env,db,g,user:'1',topic:0,role:'admin',s:await getSettings(db,g),now:env.CLOCK(),key:'s53'};
  await enqueue(c,{text:'stale',trendGuard:rssGuardFor(c,c.now+1000)});
  const state=()=>one("SELECT state FROM deliveries WHERE period='s53'").state;
  assert.equal(state(),'pending');
  const snapshot=()=>['groups','members','settings_versions','settings_drafts','schedule_drafts','schedules','schedule_events',
    'evidence','trend_runs','trend_samples','revisions','deliveries','ai_usage','social_calls']
    .map(table=>rows('SELECT * FROM '+table+(table==='deliveries'?" WHERE period<>'s53'":'')+' ORDER BY rowid'));
  const before=snapshot();
  const stopped={BOT_DB:db,BOT_ID:env.BOT_ID,BOT_ROUTE:env.BOT_ROUTE,BOT_SECRET:env.BOT_SECRET,BOT_USERNAME:env.BOT_USERNAME,CLOCK:env.CLOCK};
  assert.equal(old.config(stopped).mode,'preview');
  const request=(uid,text)=>new Request('https://test.example'+stopped.BOT_ROUTE,{
    method:'POST',headers:{'Content-Type':'application/json','X-Telegram-Bot-Api-Secret-Token':stopped.BOT_SECRET},
    body:JSON.stringify({update_id:9000+uid,message:{chat:{id:-10,type:'supergroup'},from:{id:uid},text}})});
  const tasks=[],ctx={waitUntil:p=>tasks.push(p)};
  assert.equal((await old.default.fetch(request(2,'/start'),stopped,ctx)).status,204);
  assert.equal((await old.default.fetch(request(1,'/help'),stopped,ctx)).status,200);
  await Promise.all(tasks);
  assert.ok(one("SELECT 1 FROM previews WHERE key='u9001'"));
  const settings=await old.getSettings(db,g);
  assert.equal(settings.ai,'off');
  assert.equal(settings.tone,'active-tone');
  a.setNow(env.CLOCK()+610000);
  await old.pump(stopped,false);
  assert.deepEqual(snapshot(),before);
  await pump(stopped,false);
  assert.deepEqual(snapshot(),before);
  assert.equal((await send('/start',2)).status,204);
  await pump(env,false);
  assert.equal(state(),'cancelled');
  assert.equal((await api('read')).fields.find(v=>v.key==='tone').draft,'keep-web');
  assert.deepEqual(snapshot(),before);
  assert.equal(handed,1);
  assert.ok(one("SELECT 1 FROM operations WHERE key='role.revoked:2'"));
  assert.equal(one('PRAGMA integrity_check').integrity_check,'ok');
  assert.deepEqual(rows('PRAGMA foreign_key_check'),[]);
  console.log('PASS S53 · 14 tập dữ liệu, 2 nháp, giữ unknown, 0 gửi lại, hủy tin hết hạn');
} finally {a.close()}
