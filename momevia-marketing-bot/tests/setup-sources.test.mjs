import test from 'node:test';
import assert from 'node:assert/strict';
import {Socket} from 'node:net';
import {mkdtempSync,readFileSync,readdirSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {prepare,socialTemplate} from '../scripts/connections.mjs';
import {setupMenu} from '../scripts/local.mjs';
import {socialOptions} from '../src/source-access.mjs';

let calls=0;
globalThis.fetch=Socket.prototype.connect=()=>{calls++;throw Error('offline')};
const a='1234:-12',b='1234:-13';
async function fixture(t){
  const directory=mkdtempSync(join(tmpdir(),'momevia-sources-'));
  t.after(()=>rmSync(directory,{recursive:true,force:true}));
  const answers=[JSON.stringify({id:1234,is_bot:true,username:'fixture_bot'}),'21','-12,-13','https://worker.example.org/hook','y'];
  await prepare('telegram',async()=>answers.shift()??null,directory,()=>{});
  const path=join(directory,'social.template.json');
  const raw=()=>readFileSync(path,'utf8');
  const data=()=>JSON.parse(raw());
  const write=v=>writeFileSync(path,JSON.stringify(v));
  const lines=[];
  const edit=async(...args)=>{
    const responses=['4','3',...args];
    const prompts=[];
    await setupMenu({directory,log:line=>lines.push(line),ask:async label=>{
      prompts.push(label);
      return responses.shift()??null;
    }});
    assert.equal(responses.length,0,prompts.join('\n'));
  };
  return {data,write,lines,raw,edit,directory};
}

test('S33, S37–39 · sáu mẫu, hai Page, hai nhóm, không thêm cờ, không lưu khóa',async t=>{
  const f=await fixture(t);
  const old=f.data();
  await f.edit('1','1','th','','','họp lớp, thiệp','10','','y');
  await f.edit('1','2','101','v22.0','','#thiep','20','','y');
  await f.edit('1','3','201','Page 201','Trang xanh','v22.0','','21','','y');
  await f.edit('1','3','m','202','Trang đỏ','v22.0','','22','','y');
  await f.edit('1','4','301','','bad','vn','13','','y');
  await f.edit('1','5','yt','thiệp','','61','','y');
  await f.edit('1','6','http://localhost','https://social.example.org','24','1500','60','y');
  const result=f.data(),p=result[a];
  assert.deepEqual(result[b],old[b]);
  assert.deepEqual(result.defaults,old.defaults);
  assert.deepEqual(p.threads,{account:'th',token:'',queries:['họp lớp','thiệp'],daily:10});
  assert.deepEqual(p.instagram.queries,['thiep']);
  assert.deepEqual(p.facebook.pages.map(row=>[row.account,row.label,row.daily]),[['201','Trang xanh',21],['202','Trang đỏ',22]]);
  assert.deepEqual(p.tiktok.regions,['VN']);
  assert.equal(p.mastodon.ttlMinutes,60);
  assert.doesNotMatch(f.raw(),/"(?:approved|free|read|storage|telegram|aggregate|derivedMetrics|archiveGrant|auto)"\s*:/);
  for(const row of [p.threads,p.instagram,...p.facebook.pages,p.tiktok,p.youtube])row.token=crypto.randomUUID();
  const options=socialOptions({DELIVERY:'mock',SOCIAL_FIXTURES:result},a);
  assert.equal(options.length,7);
  assert.ok(options.every(v=>v.options.length>1&&v.value==='off'));
  assert.ok(readdirSync(f.directory).some(path=>path.endsWith('.bak')));
  assert.equal(calls,0);
});

test('S37 · thêm Page bên cạnh Page bị khóa, không chuyển quyền hay thay thứ tự',async t=>{
  const f=await fixture(t);
  const old=f.data();
  const page={account:'501',token:'',label:'Trang cũ',approved:false,graphVersion:'v22.0',daily:0};
  old[a].facebook.pages=[page];
  f.write(old);
  await f.edit('1','3','m','502','Trang mới','v22.0','','10','','y');
  const current=f.data(),pages=current[a].facebook.pages;
  assert.deepEqual(pages[0],page);
  assert.deepEqual(pages[1],{account:'502',token:'',label:'Trang mới',graphVersion:'v22.0',daily:10});
  assert.deepEqual(current[b],old[b]);
  for(const row of pages)row.token=crypto.randomUUID();
  const entries=socialOptions({DELIVERY:'mock',SOCIAL_FIXTURES:current},a).filter(v=>v.key.startsWith('facebook'));
  assert.deepEqual(entries.map(v=>v.value),['off','off']);
  assert.deepEqual(entries[0].options,['off']);
  assert.equal(calls,0);
});

test('S33, S38 · giữ giới hạn cũ và danh sách rỗng, không thay mẫu nếu hủy hoặc có khóa',async t=>{
  const f=await fixture(t);
  const old=f.data();
  old[a].threads={account:'th',token:'',approved:false,auto:false,queries:[],daily:4,ttlMinutes:90,purpose:'',scopes:[]};
  f.write(old);
  await f.edit('1','1','-','','','20','3','120','45','y');
  assert.deepEqual(f.data()[a].threads,{...old[a].threads,daily:3,ttlMinutes:45});
  const before=f.raw();
  await f.edit('2','1','other','','','-','5','','n');
  assert.equal(f.raw(),before);
  const protectedData=f.data();
  const secret=crypto.randomUUID();
  protectedData[a].instagram.token=secret;
  f.write(protectedData);
  await f.edit();
  assert.deepEqual(f.data(),protectedData);
  assert.ok(!f.lines.join(' ').includes(secret));
  assert.equal(calls,0);
  assert.deepEqual(socialTemplate()['<bot_id>:<chat_id>'].facebook.pages,[{account:'',token:'',daily:0}]);
});
