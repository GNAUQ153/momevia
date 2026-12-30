import assert from 'node:assert/strict';
import {randomInt} from 'node:crypto';
import {test} from 'node:test';
import {fixture} from '../scripts/simulation.mjs';
import {defaults,settingsCommand} from '../src/settings.mjs';

const buttons=result=>result.messages.flatMap(message=>message.reply_markup?.inline_keyboard.flat()??[]);
const denied=/chưa có quyền/;
const stale=/đã cũ hoặc đã xử lý/;

async function groupFixture(t){
  const local=fixture();
  t.after(()=>local.close());
  const {env,send,sql}=local;
  const group=env.BOT_ID+':-10';
  await send('/start');
  await send('/settings role 3 member');
  await send('/settings role 4 editor');
  const current=sql.prepare('SELECT value,rev,user FROM settings_versions WHERE g=? AND field=? ORDER BY rev DESC LIMIT 1');
  const rawDraft=sql.prepare('SELECT value,base,token FROM settings_drafts WHERE g=? AND user=? AND field=?');
  return {
    ...local,group,
    current:field=>current.get(group,field),
    draft:(user,field)=>rawDraft.get(group,String(user),field),
    press:(button,user)=>send(button.callback_data,user,-10,true),
  };
}

test('a different bot and team can set the entire profile without the original bootstrap account',async t=>{
  const {env,send,sql,close}=fixture();
  t.after(close);
  const admin=randomInt(10000,20000),member=randomInt(20000,30000),chat=-randomInt(30000,40000);
  env.BOT_ID=String(randomInt(40000,50000));
  env.TRUSTED_ADMINS=String(admin);
  await send('/start',admin,chat);
  await send('/settings role '+member+' member',admin,chat);
  delete env.TRUSTED_ADMINS;
  const values={
    language:'en',channels:['design'],brand:'Thiệp',tone:'vui',industry:'sự kiện',audience:'bạn bè',
    goal:'họp lớp',resources:'ảnh nhóm',templates:['Mùa hè'],competitors:['Mẫu'],seconds:30,people:2,
    face:false,budgetVnd:0,deadline:'2027-12-01',weights:defaults.weights,
  };
  for(const [field,value] of Object.entries(defaults)){
    const allowed=Object.hasOwn(values,field);
    const result=await send('/settings save '+field+' '+JSON.stringify(allowed?values[field]:value),member,chat);
    assert.match(result.text,allowed?/Đã áp dụng/:denied,field);
  }
  const rows=sql.prepare('SELECT field,value FROM settings_versions WHERE g=? AND user=?')
    .all(env.BOT_ID+':'+chat,String(member));
  assert.deepEqual(Object.fromEntries(rows.map(r=>[r.field,JSON.parse(r.value)])),values);
});

test('members and editors can apply shared profile fields and use channel callbacks',async t=>{
  const {send,sql,current,draft,press}=await groupFixture(t);
  const setup=await send('/setup',3);
  assert.match(setup.text,/dùng chung cho cả nhóm/);
  assert.ok(buttons(setup).some(button=>button.callback_data==='/settings diff'));
  const fields=await send('/settings fields',4);
  assert.match(fields.text,/language =/);
  assert.doesNotMatch(fields.text,/scanMinutes =/);

  const channels=await send('/settings channel',3);
  const add=buttons(channels).find(button=>button.text==='Thêm facebook');
  assert.ok(add);
  assert.match((await press(add,3)).text,/Đã lưu nháp channels/);
  assert.deepEqual(JSON.parse(draft(3,'channels').value),['tiktok','reels','threads','facebook']);
  assert.equal(current('channels'),undefined);
  assert.match((await press(add,3)).text,stale);
  const pending=await send('/settings diff channels',3);
  const apply=buttons(pending).find(button=>button.text==='Áp dụng channels');
  assert.ok(apply);
  assert.match((await press(apply,4)).text,stale);
  assert.match((await press(apply,3)).text,/Đã áp dụng channels cho nhóm/);
  assert.equal(current('channels').user,'3');
  assert.equal(draft(3,'channels'),undefined);

  assert.match((await send('/settings save language en-US',3)).text,/cho nhóm/);
  assert.match((await send('/settings save goal viết thiệp chung',4)).text,/cho nhóm/);
  assert.equal(JSON.parse(current('language').value),'en-US');
  assert.equal(current('goal').user,'4');
  const addNow=buttons(await send('/settings channel',4)).find(button=>button.text==='Thêm design và áp dụng');
  assert.ok(addNow);
  assert.match((await press(addNow,4)).text,/cho nhóm/);
  assert.equal(current('channels').rev,2);
  assert.deepEqual(JSON.parse(current('channels').value),['tiktok','reels','threads','facebook','design']);
  assert.equal(sql.prepare("SELECT COUNT(*) n FROM settings_drafts WHERE field='channels'").get().n,0);
});

test('conflicts and obsolete buttons leave newer shared versions intact',async t=>{
  const {send,press,current,draft}=await groupFixture(t);
  await send('/settings set audience thành viên',3);
  await send('/settings save audience biên tập viên',4);
  const clash=await send('/settings apply audience',3);
  assert.match(clash.text,/Xung đột/);
  const mine=buttons(clash).find(button=>button.text==='Giữ nháp');
  assert.ok(mine);
  await send('/settings save audience quản trị');
  assert.match((await press(mine,3)).text,stale);
  assert.equal(draft(3,'audience').base,0);
  assert.equal(JSON.parse(current('audience').value),'quản trị');

  const latest=buttons(await send('/settings diff audience',3)).find(button=>button.text==='Giữ nháp');
  assert.ok(latest);
  assert.match((await press(latest,3)).text,/Đã lưu nháp audience/);
  assert.equal(draft(3,'audience').base,2);
  await send('/settings apply audience',3);
  assert.equal(current('audience').rev,3);
  assert.equal(JSON.parse(current('audience').value),'thành viên');
});

test('sensitive settings remain restricted and private members gain no editing access',async t=>{
  const {send,press,env,group,sql,current}=await groupFixture(t);
  const sensitive=[
    '/settings set sources rss','/settings set exclude ẩn','/settings set scanMinutes 5',
    '/settings set ai mock','/settings set aiCalls 2','/settings set approval auto','/settings set quiet 01:00-03:00',
    '/settings role 3 admin','/settings target here','/calendar daily 08:00','/delivery send',
  ];
  for(const id of [3,4]){
    for(const command of sensitive) assert.match((await send(command,id)).text,denied,command);
    const sources=await send('/settings source',id);
    assert.ok(buttons(sources).every(button=>!button.callback_data.startsWith('/settings source ')));
  }
  assert.equal(sql.prepare('SELECT role FROM members WHERE g=? AND user=?').get(group,'3').role,'member');
  assert.equal(sql.prepare('SELECT COUNT(*) n FROM settings_versions WHERE g=?').get(group).n,0);
  assert.equal(sql.prepare('SELECT COUNT(*) n FROM settings_drafts WHERE g=?').get(group).n,0);

  const manualScan=await send('/setup check rss',3);
  assert.match(manualScan.text,/Google Trends.*mô phỏng/iu);
  assert.ok(sql.prepare("SELECT 1 FROM sources WHERE g=? AND source='rss'").get(group));

  const adminMenu=await send('/settings source');
  const toggle=buttons(adminMenu).find(button=>button.text==='✓ Bỏ rss');
  assert.ok(toggle);
  assert.match((await press(toggle,3)).text,denied);
  assert.match((await press(toggle,1)).text,/Đã lưu nháp sources/);
  await send('/settings apply sources');
  assert.deepEqual(JSON.parse(current('sources').value),['calendar','manual']);

  env.PRIVATE_MEMBERS='5';
  await send('/start',5,5);
  assert.match((await send('/settings',5,5)).text,/Liên hệ quản trị/);
  assert.match((await send('/settings set language en-US',5,5)).text,denied);
  assert.equal((await send('/settings save language en-US',3,3)).status,204);
});

test('bulk apply after demotion leaves old sensitive drafts invisible and untouched',async t=>{
  const {send,press,current,draft}=await groupFixture(t);
  await send('/start',2);
  const oldAdmin=await send('/settings set scanMinutes 42',2);
  const applySensitive=buttons(oldAdmin).find(button=>button.text==='Áp dụng mục này');
  assert.ok(applySensitive);
  await send('/settings set audience hồ sơ dùng chung',2);
  const before=draft(2,'scanMinutes');
  await send('/settings role 2 member');
  const visible=await send('/settings diff',2);
  assert.match(visible.text,/hồ sơ dùng chung/);
  assert.doesNotMatch(visible.text,/scanMinutes|42/);
  assert.match((await send('/settings diff scanMinutes',2)).text,denied);
  assert.match((await press(applySensitive,2)).text,denied);
  assert.match((await send('/settings cancel scanMinutes '+before.token,2)).text,denied);

  const applied=await send('/settings apply',2);
  assert.match(applied.text,/Đã áp dụng audience cho nhóm/);
  assert.doesNotMatch(applied.text,/scanMinutes|Còn 1 mục/);
  assert.equal(current('audience').user,'2');
  assert.equal(current('scanMinutes'),undefined);
  assert.deepEqual(draft(2,'scanMinutes'),before);
});

test('each bulk write checks permission again when the actor changes after the draft read',async t=>{
  const {send,sql,env,db,group,current,draft}=await groupFixture(t);
  await send('/start',2);
  await send('/settings set scanMinutes 42',2);
  await send('/settings set tone gần gũi',2);
  const before=draft(2,'scanMinutes');
  const racingDb={...db,batch(statements){
    sql.prepare("UPDATE members SET role='member' WHERE g=? AND user=?").run(group,'2');
    return db.batch(statements);
  }};
  const result=await settingsCommand({
    db:racingDb,g:group,user:'2',role:'admin',priv:false,env,key:'role-race',now:env.CLOCK(),
  },'apply');
  assert.match(result.text,/Đã áp dụng tone cho nhóm/);
  assert.equal(current('scanMinutes'),undefined);
  assert.deepEqual(draft(2,'scanMinutes'),before);
  assert.equal(JSON.parse(current('tone').value),'gần gũi');
});
