import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from '../scripts/simulation.mjs';
import {portal} from './gate-fixture.mjs';
import {consume} from '../src/inbox.mjs';
import {drain,enqueue,insertParts,outboxCommand,queueParts} from '../src/outbox.mjs';
import {failedUpdates} from '../src/recovery.mjs';

async function isolated(t){
  const app=fixture(),{sql,env,db,send}=app;
  t.after(()=>app.close());
  assert.deepEqual(sql.prepare('PRAGMA database_list').all().map(r=>r.file),['']);
  assert.equal(env.DELIVERY,'mock');
  await send('/start');
  const {g,user,role}=sql.prepare('SELECT * FROM members').get();
  const c={env,db,g,user,role,topic:0,now:env.CLOCK(),bot:env.BOT_ID};
  const clear=()=>{env.MAILBOX.length=0};
  clear();
  return {...app,c,clear};
}

function cached(app,mode='mock'){
  const {sql,c}=app;
  const payload={topic:0,receivedMode:mode,text:'/help'};
  const result={text:'Mẫu kiểm thử '.repeat(430),deliveryRole:'admin'};
  sql.prepare(`INSERT INTO updates(bot,id,g,user,payload,created,due,reply)
    VALUES(?,800,?,?,?,?,?,?)`).run(c.bot,c.g,c.user,JSON.stringify(payload),c.now,c.now,JSON.stringify(result));
}

async function waiting(t){
  const app=await isolated(t);
  const {send,c,sql,clear}=app;
  await send('/settings target here');
  await send('/calendar send on');
  const {rev,target}=sql.prepare('SELECT * FROM schedules WHERE active=1').get();
  await insertParts(c,{text:'Nội dung đã chọn '.repeat(330),buttons:[[{text:'Mở',callback_data:'/help'}]]},
    {schedule:'calendar',kind:'daily',period:c.now,review:true,role:'admin',rev,target}).run();
  const rows=()=>sql.prepare("SELECT * FROM deliveries WHERE schedule='calendar' ORDER BY part").all();
  assert.deepEqual(rows().map(row=>row.state),['review','review']);
  const id=rows()[0].id;
  const command=(text,callback=false)=>outboxCommand({...c,now:c.env.CLOCK(),text,callback,key:crypto.randomUUID()});
  const view=await command('/delivery show '+id);
  const approve=view.buttons.flat().find(b=>b.text.includes('Duyệt')).callback_data;
  assert.ok(Buffer.byteLength(approve)<=64);
  const mutate=()=>sql.prepare("UPDATE deliveries SET body=json_set(body,'$.reply_markup.inline_keyboard[0][0].callback_data','/other') WHERE id=?").run(rows()[1].id);
  clear();
  return {...app,rows,mutate,command,id,approve};
}

test('S48, S53 · không chuyển phản hồi mock thiếu guard sang Telegram được phép sau khi mở cổng',async t=>{
  const a=portal(t);
  a.env.DELIVERY='mock';
  await a.send('/start');
  const {g,user,role}=a.sql.prepare('SELECT * FROM members').get();
  const c={env:a.env,db:a.db,g,user,role,topic:0,now:a.env.CLOCK(),key:'plain-mock'};
  await enqueue(c,{text:'Dữ liệu giả chỉ xem trong mô phỏng'});
  await drain(a.env);
  const {id}=a.sql.prepare("SELECT id FROM deliveries WHERE period='plain-mock'").get();
  delete a.env.DELIVERY;
  await a.unlock();
  await a.allow();
  await a.send('/delivery show '+id);
  assert.equal(a.sent.length,1);
  assert.doesNotMatch(a.sent[0].text,/Dữ liệu giả/);
  assert.match(a.sent[0].text,/chế độ/i);
  assert.ok(!a.sent[0].reply_markup);
});

test('S48, S53 · cô lập sáu chiều đổi chế độ, giữ unknown và không xuất nút cũ',async t=>{
  const a=await isolated(t);
  const modes=['mock','preview','authorized'];
  await enqueue({...a.c,key:'lost'},{text:'Nội dung chưa rõ'});
  const {id}=a.sql.prepare("SELECT id FROM deliveries WHERE period='lost'").get();
  for(const before of modes)for(const after of modes){
    if(before===after)continue;
    a.sql.prepare("UPDATE deliveries SET mode=?,state='unknown' WHERE id=?").run(before,id);
    const env={...a.env,DELIVERY:after,BOT_TOKEN:a.c.bot+':'+'x'.repeat(32),CONFIRMED_BOT:a.c.bot,CONFIRMED_CHATS:'-10'};
    for(const command of ['show '+id,'retry '+id+' yes 0','received '+id+' 23','cancel '+id,'']){
      const result=await outboxCommand({...a.c,env,receivedMode:after,text:'/delivery '+command,key:crypto.randomUUID()});
      assert.doesNotMatch(result.text,/Nội dung chưa rõ/);
      assert.ok(!result.buttons.flat().some(b=>b.callback_data==='/delivery show '+id||b.callback_data.startsWith('/delivery retry '+id+' ')));
      assert.equal(a.sql.prepare('SELECT state FROM deliveries WHERE id=?').get(id).state,'unknown');
    }
  }
});

test('S48 · trigger bỏ phần 2 phải rollback lô, không xóa cache. Xếp lại đủ và chỉ một lần',async t=>{
  const a=await isolated(t);
  cached(a);
  a.sql.exec(`CREATE TRIGGER skip_part BEFORE INSERT ON deliveries WHEN NEW.part=2
    BEGIN SELECT RAISE(IGNORE); END;`);
  const status=()=>a.sql.prepare('SELECT state,reply FROM updates WHERE id=800').get();
  const parts=()=>a.sql.prepare("SELECT state FROM deliveries WHERE period='u800'").all();
  await consume(a.env,assert.fail,enqueue);
  await drain(a.env);
  assert.equal(a.env.MAILBOX.length,0);
  assert.equal(parts().length,0);
  assert.ok(status().reply);
  assert.equal(status().state,'pending');
  a.sql.exec('DROP TRIGGER skip_part');
  a.setNow(a.env.CLOCK()+6000);
  await consume(a.env,assert.fail,enqueue);
  await drain(a.env);
  assert.deepEqual(parts().map(p=>p.state),['sent','sent']);
  assert.equal(status().state,'done');
  assert.equal(status().reply,null);
});

test('S48 · DB mất ACK sau khi đã ghi đủ, phát một lần và chỉ xóa cache sau đối soát',async t=>{
  const a=await isolated(t);
  cached(a);
  a.env.BOT_DB={...a.db,batch:rows=>{a.db.batch(rows);throw Error('mất ACK D1')}};
  await consume(a.env,assert.fail,enqueue);
  a.env.BOT_DB=a.db;
  const job=()=>a.sql.prepare('SELECT state,reply FROM updates WHERE id=800').get();
  assert.ok(job().reply);
  await drain(a.env);
  assert.equal(a.env.MAILBOX.length,2);
  a.setNow(a.env.CLOCK()+6000);
  await consume(a.env,assert.fail,enqueue);
  await drain(a.env);
  assert.equal(a.env.MAILBOX.length,2);
  assert.equal(job().state,'done');
  assert.equal(job().reply,null);
});

test('S48 · cache đổi chế độ hoặc mất vai trò không được /recover xếp lại',async t=>{
  for(const mode of ['preview','mock']){
    const a=await isolated(t);
    cached(a,mode);
    if(mode==='mock')a.sql.exec("UPDATE members SET role='member'");
    await consume(a.env,assert.fail,enqueue);
    const result=await failedUpdates({...a.c,key:'recover'},'800');
    assert.match(result.text,/quyền|Chế độ/);
    assert.equal(a.sql.prepare('SELECT state FROM updates WHERE id=800').get().state,'failed');
    assert.equal(a.env.MAILBOX.length,0);
  }
});

test('S49 · đổi nút ở phần 2 sau khi xem làm mất hiệu lực duyệt phần 1 bằng nút và lệnh tay',async t=>{
  const a=await waiting(t);
  a.mutate();
  await a.command(a.approve,true);
  await a.command('/delivery approve '+a.id);
  assert.deepEqual(a.rows().map(r=>r.state),['review','review']);
  await drain(a.env);
  assert.equal(a.env.MAILBOX.length,0);
});

test('S49 · kiểm lại toàn bộ kỳ sau duyệt và giữa hai lần gửi, không đưa dấu vào tin',async t=>{
  for(const before of [0,1]){
    const a=await waiting(t);
    await a.command(a.approve,true);
    assert.deepEqual(a.rows().map(r=>r.state),['pending','pending']);
    if(before)await drain(a.env,1);
    a.mutate();
    await drain(a.env);
    assert.equal(a.env.MAILBOX.length,before);
    assert.ok(a.rows().every(r=>['review','sent','cancelled','blocked'].includes(r.state)));
    if(before)assert.deepEqual(Object.keys(a.env.MAILBOX[0]).sort(),['chat_id','link_preview_options','text']);
  }
});

test('S49 · chặn duyệt quá hạn và giữ nguyên kỳ đã đủ khi lịch chạy trùng',async t=>{
  const a=await waiting(t);
  const before=a.rows();
  a.setNow(a.env.CLOCK()+300001);
  await a.command(a.approve,true);
  assert.deepEqual(a.rows(),before);
  const {target,rev,period}=before[0];
  const meta={schedule:'calendar',kind:'daily',period,role:'admin',review:true,rev,target};
  await a.db.batch(queueParts(a.c,{text:'Nội dung dựng lại'},meta));
  assert.deepEqual(a.rows(),before);
  a.sql.exec(`CREATE TRIGGER skip_part BEFORE INSERT ON deliveries WHEN NEW.part=2
    BEGIN SELECT RAISE(IGNORE); END;`);
  assert.throws(()=>a.db.batch(queueParts(a.c,{text:'Kỳ mới '.repeat(800)},{...meta,period:'new'})));
  assert.deepEqual(a.rows(),before);
});

test('S49 · không hồi sinh phần unknown khi sửa nút ở phần kế hoặc hạ quyền sau khi xem',async t=>{
  for(const reason of ['role','menu']){
    const a=await waiting(t);
    await a.command(a.approve,true);
    a.env.TELEGRAM_MOCK=()=>{throw Error('mất ACK')};
    await drain(a.env);
    const show=await a.command('/delivery show '+a.id);
    const retry=show.buttons.flat().find(b=>b.text.includes('gửi lại')).callback_data;
    assert.ok(Buffer.byteLength(retry)<=64);
    if(reason==='role')a.sql.exec("UPDATE members SET role='member'");
    else a.mutate();
    await a.command(retry,true);
    assert.equal(a.rows()[0].state,'unknown');
  }
});

test('S49 · lô cũ thiếu phần không được phát. Unknown không tự retry sau mất ACK',async t=>{
  const a=await isolated(t);
  await enqueue({...a.c,key:'partial'},{text:'Mẫu kiểm thử '.repeat(430)});
  a.sql.exec("DELETE FROM deliveries WHERE period='partial' AND part=2");
  await drain(a.env);
  assert.equal(a.env.MAILBOX.length,0);
  const b=await waiting(t);
  await b.command('/delivery approve '+b.id);
  let attempts=0;
  b.env.TELEGRAM_MOCK=()=>{attempts++;throw Error('mất ACK')};
  await drain(b.env);
  b.setNow(b.env.CLOCK()+600000);
  await drain(b.env);
  assert.equal(attempts,1);
  assert.deepEqual(b.rows().map(r=>r.state),['unknown','pending']);
});
