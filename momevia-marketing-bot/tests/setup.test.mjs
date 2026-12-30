import assert from 'node:assert/strict';
import test from 'node:test';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync} from 'node:fs';
import {prepare} from '../scripts/connections.mjs';
import {parseGrants, marketingAdminPath} from '../src/admin-grants.mjs';

function setup(t) {
  const dir = mkdtempSync(join(tmpdir(), 'momevia-connections-'));
  t.after(() => rmSync(dir, {recursive:true,force:true}));
  const lines = [];
  const run = (kind, ...answers) => prepare(kind, async prompt => {
    lines.push(prompt);
    return answers.shift() ?? null;
  },dir,line => lines.push(line));
  const load = name => JSON.parse(readFileSync(join(dir,name),'utf8'));
  return {dir,lines,run,load,admin:()=>load('marketing-admin.json'),telegram:()=>load('telegram.vars.json')};
}

const worker = 'https://worker.example.org';
const profile = JSON.stringify({result:{id:1234,is_bot:true,username:'testing_bot'}});
const group = ['staff-a','-12','team','Nhóm A','21','','profile,content'];

test('setup accepts a team, retries only the invalid field and can change bot without deployment config', async t => {
  const {run,dir,telegram,load} = setup(t);
  await run('telegram','bad',profile,'0','21, 22,21','123','-12,-13','http://invalid',worker+'/inbox','y');
  const first = telegram();
  assert.equal(first.TRUSTED_ADMINS,'21,22');
  assert.equal(first.CONFIRMED_CHATS,'-12,-13');
  assert.equal(first.BOT_WEBHOOK_URL,worker+'/inbox');
  for(const flag of ['DELIVERY','SOURCE_NETWORK','AI_ACCESS','AI_RSS_ACCESS'])assert.ok(!Object.hasOwn(first,flag));
  assert.deepEqual(load('social.template.json')['1234:-13'].threads,{daily:0,account:'',token:'',queries:[]});
  await run('telegram',profile.replace('1234','4567'),'','','','yes');
  assert.deepEqual(telegram(),first);
  await run('telegram',profile.replace('1234','4567'),'89','-34',worker+'/other','yes');
  assert.equal(telegram().CONFIRMED_BOT,'4567');
  assert.equal(telegram().TRUSTED_ADMINS,'89');
  assert.equal(telegram().BOT_WEBHOOK_URL,worker+'/other');
  assert.deepEqual(load(readdirSync(dir).find(name=>name.endsWith('.bak'))),first);
});

test('đọc lại phiếu Telegram cũ, hủy thì giữ nguyên, xác nhận mới bỏ các cờ và giữ bản sao',async t=>{
  const {run,dir,telegram,load}=setup(t);
  await run('telegram',profile,'21','-12',worker+'/inbox','y');
  const current=telegram();
  const old={...current,DELIVERY:'preview',SOURCE_NETWORK:'off',AI_ACCESS:'off',AI_RSS_ACCESS:'off'};
  writeFileSync(join(dir,'telegram.vars.json'),JSON.stringify(old));
  await run('telegram','','','','','n');
  assert.deepEqual(telegram(),old);
  await run('telegram','','','','','y');
  assert.deepEqual(telegram(),current);
  assert.deepEqual(load(readdirSync(dir).find(n=>n.endsWith('.bak'))),old);
});

test('adding and editing team grants preserves the worker key and other accounts', async t => {
  const {run,lines,admin} = setup(t);
  const worker = 'https://worker.example.org:8443';
  await run('admin',worker,...group,'y');
  const first = admin();
  assert.equal(first.site.MARKETING_ADMIN_URL,worker+marketingAdminPath);
  assert.equal(first.worker.MARKETING_ADMIN_KEY,first.site.MARKETING_ADMIN_KEY);
  const original = parseGrants(first.worker.MARKETING_ADMIN_GRANTS)[0];
  assert.equal(original.topic,null);
  await run('admin','','staff-b','-12','team','Nhóm B','22','','','y');
  const rows = parseGrants(admin().worker.MARKETING_ADMIN_GRANTS);
  assert.equal(rows.length,2);
  assert.deepEqual(rows[0],original);
  assert.deepEqual(rows[1].permissions,['open','status']);
  await run('admin','','staff-b','-12','','','23','4','invalid','content,sources','y');
  const updated = parseGrants(admin().worker.MARKETING_ADMIN_GRANTS);
  assert.deepEqual(updated,[original,{...rows[1],member:'23',topic:4,permissions:['open','status','content','sources']}]);
  assert.equal(admin().worker.MARKETING_ADMIN_KEY,first.site.MARKETING_ADMIN_KEY);
  assert.equal(lines.join('\n').includes(first.site.MARKETING_ADMIN_KEY),false);
  await run('admin','https://other.example.org',...group,'y');
  assert.notEqual(admin().site.MARKETING_ADMIN_KEY,first.site.MARKETING_ADMIN_KEY);
  assert.deepEqual(parseGrants(admin().worker.MARKETING_ADMIN_GRANTS),[original]);
});

test('cancel or EOF keeps the previous file, including invalid JSON. A confirmed replacement keeps a backup',async t=>{
  const {run,dir,admin} = setup(t);
  const path = join(dir,'marketing-admin.json');
  const old = '{incomplete';
  writeFileSync(path,old,{flag:'wx',mode:0o600});
  await run('admin',worker,...group,'no');
  await run('admin',worker,'staff-c');
  assert.equal(readFileSync(path,'utf8'),old);
  assert.equal(readdirSync(dir).length,1);
  await run('admin',worker,...group,'có');
  assert.equal(parseGrants(admin().worker.MARKETING_ADMIN_GRANTS).length,1);
  const backup = readdirSync(dir).find(name=>name.endsWith('.bak'));
  assert.equal(readFileSync(join(dir,backup),'utf8'),old);
});

test('a concurrent edit is preserved while another operator answers the prompts',async t=>{
  const {run,dir} = setup(t);
  await run('admin',worker,...group,'y');
  const path = join(dir,'marketing-admin.json');
  const responses = [worker,'staff-c',...group.slice(1),'y'];
  await assert.rejects(prepare('admin',async()=>{
    if (responses.length===1) writeFileSync(path,'new data');
    return responses.shift() ?? null;
  },dir,()=>{}),/vừa thay đổi/);
  assert.equal(readFileSync(path,'utf8'),'new data');
});
