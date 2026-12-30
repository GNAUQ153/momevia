import assert from 'node:assert/strict';
import {test} from 'node:test';
import {fixture} from '../scripts/simulation.mjs';
import {exposedParts,splitText} from '../src/outbox.mjs';
import {compact} from '../src/sources/io.mjs';
import {page} from '../src/sources/providers.mjs';
import {clipText} from '../src/text.mjs';

const emoji='\u{1F600}';
const replacement='\uFFFD';
const buttons=message=>message.reply_markup?.inline_keyboard.flat()??[];

function telegramFixture(t){
  const local=fixture();
  t.after(()=>local.close());
  const {env}=local;
  env.TELEGRAM_MOCK=message=>{
    if(!message.text.isWellFormed()||buttons(message).some(button=>!button.text.isWellFormed()))
      return {ok:false,error_code:400};
    env.MAILBOX.push(message);
    return {ok:true,result:{message_id:env.MAILBOX.length}};
  };
  return local;
}

test('clipping keeps the UTF-16 limit and drops a partial emoji',()=>{
  assert.equal(clipText('a'+emoji+'b',2),'a');
  assert.equal(clipText('a'+emoji+'b',3),'a'+emoji);
  assert.equal(clipText('\uD83Da\uDE00',3),replacement+'a'+replacement);
  assert.equal(compact(' '+ 'a'.repeat(511)+emoji+'b '),'a'.repeat(511));
  assert.equal(compact('a'.repeat(510)+emoji+'b'),'a'.repeat(510)+emoji);
});

test('the social source keeps complete emoji at its own title limit',async()=>{
  const boundary='a'.repeat(179);
  const fetched=await page({
    name:'youtube',grant:{token:'fixture-token'},query:'thiệp',region:'VN',start:0,
    reserve:async()=>{},check:async()=>{},
    request:async()=>Response.json({items:[
      {id:{videoId:'abcdefghijk'},snippet:{title:boundary+emoji+'b'}},
      {id:{videoId:'lmnopqrstuv'},snippet:{title:'b'.repeat(178)+emoji+'a'}},
    ]}),
  });
  assert.deepEqual(fetched.rows.map(row=>row.title),[boundary,'b'.repeat(178)+emoji]);
});

test('splitting preserves complete emoji and maps exposures after Unicode repair',()=>{
  const prefix='x'.repeat(3999);
  assert.deepEqual(splitText(prefix+emoji+'b'),[prefix,emoji+'b']);
  const text=prefix+'\uD83D\ntail';
  assert.deepEqual(splitText(text),[prefix+replacement,'tail']);
  assert.deepEqual(exposedParts({text,exposed:['first','second'],offsets:[3999,4001]}),[
    {id:'first',part:1},{id:'second',part:2},
  ]);
});

test('bulletin and task buttons keep their callbacks and deliver under strict Unicode checks',async t=>{
  const {send,sql}=telegramFixture(t);
  await send('/start');
  await send('/analyze '+'a'.repeat(33)+emoji+'b');
  const bulletin=(await send('/today')).messages.flatMap(buttons);
  const digestButton=bulletin.find(button=>button.text.startsWith('Mở và sửa · '));
  assert.equal(digestButton?.text,'Mở và sửa · '+'a'.repeat(33));
  assert.match(digestButton.callback_data,/^\/ideas open [\da-f]{8} 1$/);
  const id=digestButton.callback_data.split(' ')[2];
  await send('/ideas save '+id+' 1');
  await send('/ideas approve '+id+' 2');
  const task='t'.repeat(31)+emoji+'b';
  await send('/ideas assign '+id+' 3 1 '+task);
  const result=await send('/tasks');
  const assignment=sql.prepare('SELECT task,rev FROM assignments WHERE id=?').get(id);
  assert.equal(assignment.task,task);
  assert.ok(result.text.includes(task));
  assert.deepEqual(result.messages.flatMap(buttons),[
    {text:'Mở '+'t'.repeat(31),callback_data:'/ideas open '+id+' '+assignment.rev},
  ]);
});

test('source, draft, edit prompt and settings keep well-formed text at their own limits',async t=>{
  const {send,sql}=telegramFixture(t);
  await send('/start');
  await send('/analyze '+'c'.repeat(511)+emoji+'b');
  const lastSource=sql.prepare('SELECT id,title,ref FROM evidence ORDER BY id DESC LIMIT 1');
  const compacted=lastSource.get();
  assert.equal(compacted.title,'c'.repeat(511));
  assert.deepEqual(JSON.parse(compacted.ref),[null,compacted.title]);

  const lastDraft=sql.prepare('SELECT id,rev,body FROM revisions ORDER BY rowid DESC LIMIT 1');
  const subject='p'.repeat(79)+emoji+'b';
  await send('/analyze '+subject);
  const drafted=lastDraft.get();
  assert.equal(JSON.parse(drafted.body).subject,subject);
  const prompt=await send('/ideas edit '+drafted.id+' 1 hook');
  assert.ok(prompt.text.includes(' · '+'p'.repeat(79)+' Trả lời'));

  const fullTitle='s'.repeat(179)+emoji+'b';
  const created=await send('/analyze '+fullTitle);
  const source=lastSource.get();
  assert.equal(source.title,fullTitle);
  const savedSubject='s'.repeat(179);
  assert.equal(JSON.parse(lastDraft.get().body).subject,savedSubject);
  assert.ok(created.text.includes('“'+savedSubject+'”'));
  const edited=await send('/ideas edit '+drafted.id+' 1 source '+source.id);
  const updated=lastDraft.get();
  assert.equal(updated.id,drafted.id);
  assert.equal(updated.rev,2);
  assert.equal(JSON.parse(updated.body).subject,savedSubject);
  assert.ok(edited.text.includes('“'+savedSubject+'”'));

  const setting='v'.repeat(234)+emoji+' sau giới hạn';
  const preview=await send('/settings set audience '+JSON.stringify(setting));
  assert.ok(preview.text.includes('"'+ 'v'.repeat(234)+'…'));
  const stored=sql.prepare("SELECT value FROM settings_drafts WHERE field='audience'").get();
  assert.equal(JSON.parse(stored.value),setting);
});

test('legacy text renders safely and legacy delivery retries preserve the stored payload',async t=>{
  const {send,sql}=telegramFixture(t);
  await send('/start');
  await send('/analyze ghi chú nội bộ');
  const last=sql.prepare('SELECT id,body FROM revisions ORDER BY rowid DESC LIMIT 1').get();
  const revision=JSON.parse(last.body);
  revision.generated='Nội dung cũ \uD83D';
  sql.prepare('UPDATE revisions SET body=? WHERE id=?').run(JSON.stringify(revision),last.id);
  const opened=await send('/ideas open '+last.id+' 1');
  assert.ok(opened.text.includes('Nội dung cũ '+replacement));
  const legacy=sql.prepare('SELECT id,attempts FROM deliveries ORDER BY id DESC LIMIT 1').get();
  const callback='/search '+emoji;
  const body=JSON.stringify({
    chat_id:'-10',text:'Tin cũ \uD83D',
    reply_markup:{inline_keyboard:[[{text:'Nhãn cũ \uDE00',callback_data:callback}]]},
  });
  sql.prepare("UPDATE deliveries SET body=?,state='blocked',reason='telegram-400' WHERE id=?").run(body,legacy.id);
  const result=await send('/delivery retry '+legacy.id+' yes '+legacy.attempts);
  const retried=result.messages.find(message=>message.text==='Tin cũ '+replacement);
  assert.ok(retried);
  assert.deepEqual(buttons(retried),[{text:'Nhãn cũ '+replacement,callback_data:callback}]);
  const stored=sql.prepare('SELECT body,state,attempts FROM deliveries WHERE id=?').get(legacy.id);
  assert.equal(stored.state,'sent');
  assert.equal(stored.attempts,legacy.attempts+1);
  assert.equal(stored.body,body);
});
