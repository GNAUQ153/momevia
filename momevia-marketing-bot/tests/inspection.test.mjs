import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {fixture,requireIsolation} from '../scripts/simulation.mjs';
import {localSchema,inspectBinding,inspectRam} from '../scripts/inspection.mjs';
import {diagnose,telegramReceipt} from '../src/diagnostics.mjs';
import worker from '../src/worker.mjs';

test('S15 · webhook thật trên fixture từ chối quản trị ẩn danh, kênh và ID không an toàn',async t=>{
  const a=fixture(),{env,sql}=a;
  t.after(a.close);
  for(const overrides of [{sender_chat:{id:-10}}, {from:{id:1,is_bot:true}},
    {chat:{type:'channel',id:-10}}, {from:{id:Number.MAX_SAFE_INTEGER+1}},{message_thread_id:-3}]){
    const message={from:{id:1},text:'/start',chat:{type:'group',id:-10},...overrides};
    const res=await worker.fetch(new Request('https://test.example'+env.BOT_ROUTE,{method:'POST',
      headers:{'content-type':'application/json','X-Telegram-Bot-Api-Secret-Token':env.BOT_SECRET},
      body:JSON.stringify({update_id:123,message})}),env,{waitUntil:()=>assert.fail('Không được xếp lệnh')});
    assert.equal(res.status,204);
  }
  for(const table of ['members','groups','updates','previews','deliveries'])
    assert.equal(sql.prepare('SELECT count(*) n FROM '+table).get().n,0);
});

test('S14–16 · đúng admin, chủ đề, thời điểm và bản xem trước, không phát lại',async t=>{
  const a=fixture(),{sql,env,send,db}=a;
  t.after(a.close);
  delete env.DELIVERY;
  const g=env.BOT_ID+':-10', scope={chat:-10,member:1,topic:7};
  assert.match((await diagnose(env,scope)).target,/Chưa kết nối/);
  assert.equal((await send('/start',3)).status,204);
  assert.equal((await send('/start',3,3)).status,204);
  assert.equal((await send('/start@fixture_bot',1,-10,false,7)).status,200);
  assert.equal(sql.prepare('SELECT role FROM members').get().role,'admin');
  assert.match((await diagnose(env,scope)).receipt,/khớp chủ đề/);
  assert.equal((await telegramReceipt(db,g,'1',null)).receive,'none');
  assert.equal((await telegramReceipt(db,g,'2',7)).receive,'none');
  assert.equal((await telegramReceipt(db,g,'1',7,env.CLOCK()+1)).receive,'none');
  await send('/settings target here',1,-10,false,7);
  assert.match((await diagnose(env,scope)).receipt,/chỉ xem trước/);
  assert.equal(sql.prepare('SELECT count(*) n FROM deliveries').get().n,0);
  assert.equal(env.MAILBOX.length,0);
});

test('S17 · đọc schema rỗng, 0001, 0002, bộ tách cũ, thiếu trigger và FTS', t=>{
  const db=new DatabaseSync(':memory:');
  t.after(()=>db.close());
  requireIsolation(db);
  const {migrations,state}=localSchema();
  assert.equal(state,'ready');
  assert.deepEqual(migrations,['0001_initial.sql','0002_trend_statistics.sql']);
  assert.equal(inspectRam(db).state,'empty');
  for(const [i,name] of migrations.entries()){
    db.exec(readFileSync(new URL('../migrations/'+name,import.meta.url),'utf8'));
    assert.equal(inspectRam(db).state,i?'ready':'initial');
  }
  db.exec("INSERT INTO groups(g,bot,chat,connected_at) VALUES('test','1','-1',0)");
  db.exec("INSERT INTO settings_drafts VALUES('test','web:one','quiet',0,'null','1',0)");
  assert.equal(inspectRam(db,['0001_initial.sql','0003_legacy.sql']).state,'legacy');
  assert.equal(inspectRam(db,[]).state,'ledger-mismatch');
  db.exec('DROP TRIGGER trend_owner_lost');
  assert.equal(inspectRam(db).state,'incomplete');
  db.exec('DROP TABLE evidence_substring');
  assert.ok(inspectRam(db).missing.includes('evidence_substring'));
  assert.equal(db.prepare('SELECT count(*) n FROM settings_drafts').get().n,1);
});

test('S17 · kiểm binding, UUID, tag và sổ riêng, chỉ đọc',async t=>{
  const a=fixture();
  t.after(a.close);
  const id=crypto.randomUUID(),observed={db:a.db,binding:'BOT_DB',id};
  assert.equal((await inspectBinding({id},null)).state,'offline');
  assert.equal((await inspectBinding({id},{...observed,binding:'other'})).state,'wrong-target');
  assert.equal((await inspectBinding({id:crypto.randomUUID()},observed)).state,'wrong-target');
  assert.equal((await inspectBinding({id,tag:'other'},observed)).state,'wrong-tag');
  a.sql.exec("CREATE TABLE d1_migrations(id INTEGER PRIMARY KEY,name TEXT); UPDATE database_identity SET tag='fixture'");
  for(const name of localSchema().migrations)a.sql.prepare('INSERT INTO d1_migrations(name) VALUES (?)').run(name);
  const changes=()=>a.sql.prepare('SELECT total_changes() n').get().n;
  const before=changes();
  assert.equal((await inspectBinding({id,tag:'fixture'},observed)).state,'ready');
  assert.equal(changes(),before);
});
