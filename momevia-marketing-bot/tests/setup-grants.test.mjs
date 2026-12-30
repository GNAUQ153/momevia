import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,readdirSync,rmSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {Socket} from 'node:net';
import {prepare} from '../scripts/connections.mjs';
import {setupMenu} from '../scripts/local.mjs';
import {canReviewConnections,canSetConnections} from '../src/administration-connections.mjs';

let calls=0;
globalThis.fetch=Socket.prototype.connect=()=>{calls++;throw Error('offline')};
const worker='https://worker.example.org',bot=JSON.stringify({result:{id:1234,is_bot:true,username:'testing_bot'}});
function fixture(t){
  const directory=mkdtempSync(join(tmpdir(),'momevia-grants-'));
  t.after(()=>rmSync(directory,{recursive:true,force:true}));
  const lines=[],log=s=>lines.push(s);
  const run=(kind,...args)=>prepare(kind,async()=>args.shift()??null,directory,log);
  const path=name=>join(directory,name+'.json');
  const raw=name=>readFileSync(path(name),'utf8');
  const admin=()=>JSON.parse(raw('marketing-admin'));
  const grants=()=>JSON.parse(admin().worker.MARKETING_ADMIN_GRANTS);
  const menu=async(...args)=>{
    const prompts=[];
    await setupMenu({directory,log,ask:async label=>{prompts.push(label);return args.shift()??null}});
    assert.equal(args.length,0);
    return prompts;
  };
  return {directory,lines,run,menu,admin,grants,raw,path};
}

test('S18–S19 · thêm nhóm có sẵn hoặc thêm mới, không gõ lại, giữ quyền, khóa và mẫu',async t=>{
  for(const ready of [true,false]){
    const f=fixture(t);
    await f.run('telegram',bot,'21',ready?'-12,-13':'-12',worker+'/inbox','y');
    await f.run('admin',worker,'staff-a','-12','team','Nhóm A','21','','content,schedule','y');
    const first=f.admin(),old=f.grants()[0],sample=f.raw('social.template');
    const args=['3',ready?'2':'-13','Nhóm B','','4',...ready?[]:['y'],'y'];
    const prompts=await f.menu(...args);
    assert.equal(prompts.length+1,ready?7:8);
    assert.equal(f.admin().site.MARKETING_ADMIN_KEY,first.site.MARKETING_ADMIN_KEY);
    const [a,b]=f.grants();
    assert.deepEqual(a,old);
    assert.notEqual(b.id,a.id);
    assert.deepEqual(b,{...old,id:b.id,chat:'-13',label:'Nhóm B'});
    assert.equal(f.raw('social.template'),sample);
    assert.equal(JSON.parse(f.raw('telegram.vars')).CONFIRMED_CHATS,'-12,-13');
    const files=readdirSync(f.directory);
    await f.menu('3','2','','','');
    assert.deepEqual(f.grants(),[a,b]);
    assert.deepEqual(readdirSync(f.directory),files);
    assert.ok(!f.lines.join(' ').includes(first.site.MARKETING_ADMIN_KEY));
  }
  assert.equal(calls,0);
});

test('S13, S18 · nhiều người, chủ đề riêng, chọn rõ ràng. Đổi bot cùng Worker không nối lại',async t=>{
  const f=fixture(t);
  await f.run('telegram',bot,'21,22','-12,-13',worker+'/inbox','y');
  await f.menu('3','y','','1','staff-a','Nhóm A','1','3','4','y');
  await f.menu('3','+1','staff-b','Nhóm A','2','3','1','y');
  assert.deepEqual(f.grants().map(v=>[v.member,v.actor,v.topic]),[['21','staff-a',3],['22','staff-b',3]]);
  const before=f.raw('marketing-admin');
  await f.menu('3','2','');
  assert.equal(f.raw('marketing-admin'),before);
  await f.run('telegram',bot.replace('1234','1235'),'21','-12',worker+'/inbox','y');
  await f.menu('3');
  assert.equal(f.raw('marketing-admin'),before);
  assert.match(f.lines.join(' '),/Khác bot/);
  await assert.rejects(f.run('admin',worker,'staff-c','-12','team','Nhóm C','21','','','y'),/Khác bot/);
  assert.equal(f.raw('marketing-admin'),before);
});

test('S13, S19 · chọn lại quản trị hiện có ngoài danh sách khởi tạo, không sửa TRUSTED_ADMINS',async t=>{
  const f=fixture(t);
  await f.run('telegram',bot,'21,22','-12',worker+'/inbox','y');
  await f.run('admin',worker,'staff-a','-12','team','Nhóm A','23','','content,schedule','y');
  const old=f.grants()[0];
  await f.menu('3','1','Nhóm đổi tên','3','','','y');
  assert.deepEqual(f.grants(),[{...old,label:'Nhóm đổi tên'}]);
  assert.equal(JSON.parse(f.raw('telegram.vars')).TRUSTED_ADMINS,'21,22');
  assert.match(f.lines.join(' '),/liên kết cũ/);
});

test('S08, S19–20 · kiểm lại cả hai phiếu, từ chối tệp lỗi và giải thích thiếu liên kết',async t=>{
  const f=fixture(t);
  await f.menu('3');
  await f.run('telegram',bot,'21','-12',worker+'/inbox','y');
  await f.menu('3','n');
  assert.deepEqual(readdirSync(f.directory).sort(),['social.template.json','telegram.vars.json']);
  const answers=['y','','','staff-a','Nhóm A','','4','y'];
  await assert.rejects(prepare('connect',async()=>{
    if(answers.length===1)writeFileSync(f.path('telegram.vars'),'concurrent');
    return answers.shift()??null;
  },f.directory,()=>{}),/vừa thay đổi/);
  assert.equal(f.raw('telegram.vars'),'concurrent');
  await f.menu('4','');
  for(const expected of ['D1','/start','mailer','OTP','Worker'])assert.ok(f.lines.join(' ').includes(expected));
});

test('S23 · sáu mẫu quyền và hai tùy chỉnh đối chiếu quyền API Telegram',async t=>{
  const permissions=[[],['content','profile'],['content','sources'],['content','schedule'],
    ['content','profile','sources','schedule'],['content','profile','sources','schedule','ai'],['content'],['schedule']];
  for(const [index,extra] of permissions.entries()){
    const f=fixture(t);
    await f.run('telegram',bot,'21','-12',worker+'/inbox','y');
    const choice=index<6?[String(index+1)]:['7',index===6?'1':'4'];
    await f.menu('3','y','','','staff-a','Nhóm A','',...choice,'y');
    const grant=f.grants()[0];
    assert.deepEqual(grant.permissions,['open','status',...extra]);
    assert.equal(canSetConnections(grant),[2,3,4,5].includes(index));
    assert.equal(canReviewConnections(grant,[{key:'telegramMode'}]),[3,4,5].includes(index));
  }
});
