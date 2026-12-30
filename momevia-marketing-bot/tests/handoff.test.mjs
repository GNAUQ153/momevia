import assert from 'node:assert/strict';
import test from 'node:test';
import {portal} from './gate-fixture.mjs';
import {nextRuns} from '../src/schedule.mjs';
import {getSettings} from '../src/settings.mjs';

async function setup(t,{target=null,enabled=true}={}){
  const a=portal(t,{topic:target});
  const send=(text,id=1,topic=target??0,chat=-10)=>a.send(text,id,chat,false,topic);
  await send('/start');
  if(target!==null)await send('/settings target here');
  await a.unlock();
  if(enabled)await a.allow();
  async function draft(section,values) {
    const input=await a.prepare(section,values);
    await a.get(section,'draft',input);
    return a.prepare(section,values);
  }
  async function ticket(section,values){
    const input=await draft(section,values);
    const result=await a.get(section,'handoff',input);
    assert.equal(result.ticket.operation,input.operation);
    assert.equal(result.ticket.state,'waiting');
    assert.equal(result.ticket.expires,a.env.CLOCK()+300000);
    const {operation}=input;
    const decision=(op='confirm',...params)=>send('/'+op+' '+operation,...params);
    const read=()=>a.get(section);
    const final=async()=>({operation,context:(await read()).context});
    return {input,operation,decision,read,final,section};
  }
  const count=table=>a.sql.prepare('SELECT count(*) n FROM '+table).get().n;
  return {...a,send,draft,ticket,count};
}
test('S43 S45 · chỉ quét, chưa chọn đích, giữ nháp Telegram cùng trường và xác nhận trên web',async t=>{
  const a=await setup(t);
  await a.send('/settings set scanMinutes 45');
  const before=a.sql.prepare("SELECT * FROM settings_drafts WHERE user='1'").all();
  assert.equal(before.length,1);
  const x=await a.ticket('schedule',{scanMinutes:15,scanEnabled:true});
  assert.equal(a.count('schedules'),0);
  assert.equal((await a.action(x.section,'finalize',await x.final())).status,409);
  await x.decision();
  const review=await x.read();
  assert.equal(review.ticket.state,'confirmed');
  assert.equal(a.count('schedules'),0);
  const result=await a.get(x.section,'finalize',{operation:x.operation,context:review.context});
  assert.ok(result.items.every(i=>i.status==='applied'));
  const schedule=a.sql.prepare('SELECT * FROM schedules').get();
  assert.equal(schedule.active,0);
  assert.equal(schedule.scan,1);
  assert.equal(schedule.next_scan,a.env.CLOCK()+900000);
  assert.equal(a.sql.prepare('SELECT topic FROM groups').get().topic,null);
  assert.deepEqual(a.sql.prepare('SELECT * FROM settings_drafts').all(),before);
  assert.equal((await x.read()).ticket,undefined);
  assert.equal(a.count('trend_runs'),0);
});
test('S43–44 · chặn phát khi chưa có đích, giữ nháp khi chỉ xem trước',async t=>{
  const a=await setup(t,{enabled:false});
  const input=await a.draft('schedule',{sendEnabled:true});
  assert.equal((await a.action('schedule','handoff',input)).status,409);
  await a.allow();
  assert.equal((await a.action('schedule','handoff',await a.prepare('schedule',{sendEnabled:true}))).status,409);
  assert.equal(a.count('schedules'),0);
  assert.equal(a.count('settings_drafts'),1);
  assert.equal(a.sent.length,0);
});
test('S44 S45 · ngày và tuần trùng, tắt quét, chủ đề riêng và ba mốc từ cùng thuật toán',async t=>{
  const a=await setup(t,{target:7});
  const values={sendEnabled:true,scanEnabled:false,dailyRule:'08:30 1,2,3,4,5,6,7',weeklyRule:'08:30 1',
    mergeWeekly:true,scanMinutes:0,quiet:'22:00-06:00'};
  const input=await a.prepare('schedule',values);
  const p=await a.get('schedule','preview',input);
  assert.equal(p.impact.next.length,3);
  assert.equal(a.count('schedules'),0);
  const x=await a.ticket('schedule',values);
  await x.decision();
  await a.get('schedule','finalize',await x.final());
  const row=a.sql.prepare('SELECT * FROM schedules').get();
  const settings=await getSettings(a.db,row.g);
  const expected=nextRuns(JSON.parse(row.spec),settings,a.env.CLOCK());
  assert.equal(row.active,1);
  assert.equal(row.next_at,expected[0].at);
  assert.equal(row.next_scan,null);
  assert.equal(row.scan,0);
  assert.equal(JSON.parse(row.spec).deliveryMode,'authorized');
  assert.equal(settings.scanMinutes,0);
  assert.equal(settings.quiet,values.quiet);
  assert.deepEqual(p.impact.next,expected.map(r=>r.date+' '+r.time));
  assert.deepEqual((await x.read()).impact.next,p.impact.next);
  assert.equal(a.count('schedules'),1);
});

test('S43 S46 · hồ sơ cũ có token và cờ gửi nhưng thiếu đúng nhóm',async t=>{
  const a=await setup(t,{enabled:false});
  a.env.DELIVERY='authorized';
  a.env.CONFIRMED_CHATS='-20';
  assert.equal((await a.get('overview')).mode,'preview');
  assert.equal((await a.get('connections')).fields.find(f=>f.key==='telegramMode').effective,'preview');
  const input=await a.draft('schedule',{scanEnabled:true});
  assert.equal((await a.action('schedule','handoff',input)).status,409);
  assert.equal(a.count('schedules'),0);
});
for(const problem of ['member','group','topic','expired','cancel','reject','role','grant','mode','newDraft','owner','session']){
  test('S46–47 · giữ nháp khi '+problem,async t=>{
    const a=await setup(t,{target:7});
    await a.send('/start',2);
    await a.send('/start',1,7,-20);
    if(problem==='owner')await a.send('/calendar scan on');
    const x=await a.ticket('schedule',{scanMinutes:15});
    const action=()=>a.action('schedule','finalize',{operation:x.operation,context:contextBefore});
    const contextBefore=(await x.read()).context;
    if(problem==='member')await x.decision('confirm',2);
    else if(problem==='group')await x.decision('confirm',1,7,-20);
    else if(problem==='topic')await x.decision('confirm',1,8);
    else if(problem==='cancel')await a.get('schedule','cancel',{operation:x.operation});
    else if(problem==='reject')await x.decision('reject');
    else if(problem==='expired'){a.advance(300001);await x.decision()}
    else {
      await x.decision();
      assert.equal((await x.read()).ticket.state,'confirmed');
      if(problem==='role')a.sql.exec("UPDATE members SET role='editor' WHERE user='1'");
      if(problem==='owner')a.sql.exec("UPDATE schedules SET owner='2'");
      if(problem==='grant')a.authorize([]);
      if(problem==='mode')a.env.DELIVERY='preview';
      if(problem==='newDraft')await a.draft('schedule',{scanMinutes:30});
      if(problem==='session'){
        a.advance(61000); await a.unlock('second');
        const view=await a.get('schedule','read',{},'second');
        const result=await a.action('schedule','finalize',{operation:x.operation,context:view.context},'second');
        assert.ok([403,409].includes(result.status));
      }
    }
    if(problem!=='session')assert.ok([403,409].includes((await action()).status));
    assert.equal(a.count('settings_drafts'),1);
    assert.equal(a.sql.prepare("SELECT count(*) n FROM settings_versions WHERE field='scanMinutes'").get().n,0);
    assert.ok(!JSON.stringify(a.sent).includes(a.account.email));
  });
}

test('S44 · đổi ngày, giờ bị bỏ và giờ lặp không sinh hai kỳ',()=>{
  const settings={timezone:'America/New_York',mergeWeekly:true};
  const runs=(time,utc)=>nextRuns({daily:{days:[1,2,3,4,5,6,7],times:[time]}},settings,Date.parse(utc));
  assert.deepEqual(runs('02:30','2026-03-07T20:00:00Z').map(r=>r.date),['2026-03-09','2026-03-10','2026-03-11']);
  const repeated=runs('01:30','2026-10-31T20:00:00Z');
  assert.equal(repeated[0].at,Date.parse('2026-11-01T05:30:00Z'));
  assert.equal(repeated[1].date,'2026-11-02');
});
test('S47 · rollback lỗi ghi lịch và audit, đúng nháp còn dùng lại được',async t=>{
  const a=await setup(t);
  const x=await a.ticket('schedule',{scanEnabled:true,scanMinutes:15});
  await x.decision();
  const data=await x.final();
  const baseline=a.sql.prepare('SELECT * FROM settings_drafts').all();
  for(const table of ['schedules','audit']){
    a.sql.exec(`CREATE TRIGGER fail_commit BEFORE INSERT ON ${table} BEGIN SELECT raise(ABORT,'test'); END`);
    assert.ok([409,503].includes((await a.action('schedule','finalize',data)).status));
    a.sql.exec('DROP TRIGGER fail_commit');
    assert.deepEqual(a.sql.prepare('SELECT * FROM settings_drafts').all(),baseline);
    assert.equal(a.count('schedules'),0);
    assert.equal((await x.read()).ticket.state,'confirmed');
  }
  await a.get('schedule','finalize',data);
  assert.equal(a.count('schedules'),1);
});

for(const section of ['profile','sources']){
  test('S45–47 · '+section+' hai lần chốt, một kết quả sau mất ACK',async t=>{
    const a=await setup(t);
    if(section==='profile')await a.send('/calendar scan on');
    const values=section==='profile'?{audience:'Bạn học cũ'}:{keywords:['họp lớp']};
    const x=await a.ticket(section,values);
    await x.decision();
    const data=await x.final();
    const results=await Promise.all([a.action(section,'finalize',data),a.action(section,'finalize',data)]);
    assert.ok(results.some(r=>r.status===200));
    assert.ok(results.every(r=>[200,409].includes(r.status)));
    const receipt=await a.get(section,'result',{operation:x.operation});
    assert.equal(receipt.items[0].status,'applied');
    assert.equal(a.sql.prepare('SELECT count(*) n FROM settings_versions WHERE field=?').get(Object.keys(values)[0]).n,1);
    assert.equal(a.count('settings_drafts'),0);
    await x.decision();
    assert.equal((await x.read()).ticket,undefined);
  });
}
