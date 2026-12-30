import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from '../scripts/simulation.mjs';
import {parseBrief} from '../src/brief.mjs';
import {production} from '../src/compose-copy.mjs';

const keys=result=>result.messages.flatMap(m=>m.reply_markup?.inline_keyboard.flat()??[]);
function button(result,pattern){
  const match=keys(result).find(b=>pattern.test(b.text));
  assert.ok(match,pattern+' · '+result.text);
  return match.callback_data;
}
async function prepare(t){
  const f=fixture();
  t.after(()=>f.close());
  const {env,sql,send}=f;
  const counters={source:0,ai:0};
  env.AI_FIXTURE=()=>{counters.ai++;throw Error('Không được gọi AI.')};
  env.SOURCE_FIXTURE=()=>{counters.source++;throw Error('Không được gọi nguồn.')};
  delete env.RSS_FIXTURE;
  assert.equal(env.BOT_SOCIAL,undefined);
  assert.equal(env.DELIVERY,'mock');
  await send('/start');
  const stored=()=>sql.prepare(`SELECT i.id,i.owner,i.action,r.rev,r.user,r.body
    FROM ideas i JOIN revisions r USING(g,id)
    WHERE r.rev=(SELECT max(x.rev) FROM revisions x WHERE x.g=r.g AND x.id=r.id)
    ORDER BY i.rowid`).all().map(row=>({...row,d:JSON.parse(row.body)}));
  const press=(result,re,user=1,chat=-10)=>send(button(result,re),user,chat,true);
  return {...f,counters,stored,press};
}
const theme='Thiệp mời họp lớp';
const request='/content '+theme+' | cả 4 kênh | 15 giây, 2 người, không lộ mặt, 0 đồng';

test('IG, Instagram, FB, Reels và nguồn Threads đi đúng đích qua Worker',async t=>{
  const {send,stored,press,counters}=await prepare(t);
  const names=[
    ['IG','instagram'],['Instagram','instagram'],['Reels','reels'],['FB','facebook'],
    ['nguồn Threads, viết cho Facebook','facebook'],['nguồn IG, viết cho FB','facebook'],
    ['Instagram Reels','reels'],['IG carousel','carousel'],
  ];
  for(const [alias,channel] of names){
    assert.deepEqual(parseBrief(alias).values.channels,[channel]);
    const created=await send('/content '+theme+' | '+alias);
    assert.equal(stored().at(-1).d.channel,channel);
    assert.ok(button(created,/Tạo thêm kênh/));
    if(channel==='carousel')assert.match(created.text,/Trang 1[\s\S]*Trang 2[\s\S]*Trang 3/);
    if(channel==='reels')assert.match(created.text,/Lời thoại[\s\S]*Chữ trên màn hình/);
    const copy=await press(created,/Lấy nội dung đăng/);
    assert.doesNotMatch(copy.text,/Quay|Lời thoại|Trang 1|Hình ·|Chữ trên màn hình|Ghi chú sản xuất|dựng hình|https?:|viral/i);
  }
  await send('/content nguồn Threads, viết cho Facebook | 15 giây');
  assert.equal(stored().at(-1).d.channel,'facebook');
  assert.equal(stored().length,names.length+1);
  assert.deepEqual(counters,{source:0,ai:0});
});

test('chỉ xác nhận sau khi xem lại, đúng bốn nháp, độc lập căn cứ, không tốn lượt ngoài',async t=>{
  const {send,press,stored,counters,sql}=await prepare(t);
  const choose=await send(request);
  assert.equal(stored().length,0);
  const forged=button(choose,/Xem lại/).replace(/review$/,'go');
  await send(forged,1,-10,true);
  assert.equal(stored().length,0);
  const review=await press(choose,/Xem lại/);
  assert.match(review.text,/15 giây · 2 người · không lộ mặt · 0 đồng/);
  await send(button(review,/Tạo 4/)); // ký tự tự gõ không phải nút xác nhận
  assert.equal(stored().length,0);
  const result=await press(review,/Tạo 4/);
  assert.match(result.text,/4\/4 nháp/);
  await press(review,/Tạo 4/);
  assert.equal(stored().length,4);
  assert.deepEqual(stored().map(r=>r.d.channel),['threads','instagram','facebook','tiktok']);
  assert.equal(new Set(stored().map(r=>r.d.assessment.basis)).size,4);
  assert.equal(new Set(stored().map(r=>r.d.hook)).size,4);
  assert.equal(new Set(stored().map(r=>r.d.cta)).size,4);
  assert.equal(sql.prepare('SELECT count(*) n FROM idea_basis').get().n,4);
  assert.equal(sql.prepare('SELECT count(*) n FROM settings_versions').get().n,0);
  for(const r of stored()){
    assert.equal(r.owner,'1');
    assert.equal(r.user,'1');
    assert.equal(r.rev,1);
    assert.equal(r.d.state,'nháp');
    assert.equal(r.d.subject,theme);
    assert.equal(r.d.seconds,15);
    assert.equal(r.d.face,false);
    assert.equal(r.d.budgetVnd,0);
    assert.equal(r.d.people,2);
    assert.match(r.d.ai,/Mẫu nội bộ/);
    assert.doesNotMatch(r.body,/BOT_SOCIAL|BOT_SECRET|aiBudget|aiCalls/);
  }
  for(const re of [/Threads/,/Instagram/,/Facebook/,/TikTok/]){
    const opened=await press(result,re);
    const copy=await press(opened,/Lấy nội dung đăng/);
    assert.match(copy.text,/Momevia/);
    assert.match(copy.text,/họp lớp/);
    assert.doesNotMatch(copy.text,/Ghi chú|màn hình|Lời thoại|người ·|giây|0 đồng|vùng|https?:|viral/i);
    if(re.test('Threads'))assert.match(copy.text,/nhắn ai đầu tiên\?/);
    if(re.test('Facebook'))assert.match(copy.text,/ảnh lớp cũ[\s\S]*giờ và địa điểm[\s\S]*gửi cho/);
    if(re.test('Instagram')){
      assert.match(copy.text,/#Momevia.*#HopLop/);
      assert.match(opened.text,/Hình ·/);
    }
    if(re.test('TikTok')){
      assert.match(opened.text,/Caption[\s\S]*0–3s.*Lời thoại.*Chữ trên màn hình[\s\S]*3–10s[\s\S]*10–15s[\s\S]*CTA/);
      assert.match(opened.text,/không lộ mặt.*0 đồng/);
    }
  }
  for(const message of [...choose.messages,...review.messages,...result.messages]){
    for(const b of message.reply_markup.inline_keyboard.flat())assert.ok(Buffer.byteLength(b.callback_data)<=64);
  }
  assert.equal(sql.prepare('SELECT count(*) n FROM social_calls').get().n,0);
  assert.equal(sql.prepare('SELECT count(*) n FROM ai_usage').get().n,0);
  assert.deepEqual(counters,{source:0,ai:0});
});

test('lỗi giao dịch một kênh, thử lại chỉ phần thiếu, giữ sửa tay và kiểm quyền từng lần',async t=>{
  const {sql,send,press,stored}=await prepare(t);
  await send('/settings role 3 editor');
  const choose=await send(request,3);
  const review=await press(choose,/Xem lại/,3);
  sql.exec(`CREATE TRIGGER fail_one_channel BEFORE INSERT ON revisions
    WHEN json_extract(new.body,'$.channel')='facebook'
    BEGIN SELECT raise(ABORT,'fixture FB'); END;`);
  const partial=await press(review,/Tạo 4/,3);
  assert.match(partial.text,/3\/4 nháp[\s\S]*Facebook/);
  assert.equal(stored().length,3);
  const first=stored()[0];
  const written='Mình hẹn nhau ở sân trường nhé!';
  await send('/ideas edit '+first.id+' 1 copy '+written,3);
  const saved=stored().map(r=>r.body);
  const reopened=await send('/ideas open '+first.id+' 2',3);
  assert.ok(reopened.text.includes(written));
  await press(review,/Tạo 4/,3);
  assert.deepEqual(stored().map(r=>r.body),saved);
  sql.exec('DROP TRIGGER fail_one_channel');
  await send('/settings role 3 member');
  await press(partial,/Thử lại 1/,3);
  await press(partial,/Thử lại 1/,1);
  assert.equal(stored().length,3);
  await send('/settings role 3 editor');
  const complete=await press(partial,/Thử lại 1/,3);
  assert.match(complete.text,/4\/4 nháp/);
  assert.ok(button(complete,/Threads · v2/));
  assert.equal(stored().length,4);
  assert.deepEqual(stored().slice(0,3).map(r=>r.body),saved);
  assert.equal(stored().at(-1).d.channel,'facebook');
  assert.equal(stored().at(-1).owner,'3');
  assert.equal(sql.prepare('SELECT count(*) n FROM revisions').get().n,5);
  const approved=await press(await press(complete,/Threads/,3),/^Duyệt$/,3);
  assert.match(approved.text,/Duyệt nội bộ/);
  const assigned=await send('/ideas assign '+first.id+' 3 1 Kiểm lại lời mời',3);
  assert.match(assigned.text,/Giao nội bộ/);
  assert.equal(stored()[0].d.copy,written);
});

test('chọn một hoặc nhiều, ngăn nút cũ, khóa theo chủ đề, người dùng và hạn',async t=>{
  const {send,press,stored,sql,setNow,env}=await prepare(t);
  const original=await send('/content '+theme+' | Threads, Facebook');
  const without=await press(original,/✓ Threads/);
  assert.match((await press(original,/Xem lại/)).text,/thay đổi/);
  const chosen=await press(without,/carousel/);
  const review=await press(chosen,/Xem lại/);
  const cb=button(review,/Tạo 2/);
  await send('/start',1,-11);
  await send(cb,1,-11,true);
  assert.equal(stored().length,0);
  const preview=sql.prepare("SELECT key,body FROM previews WHERE key LIKE 'compose-%'").get();
  const p=JSON.parse(preview.body);
  p.owner[3]=77;
  const update=sql.prepare('UPDATE previews SET body=? WHERE key=?');
  update.run(JSON.stringify(p),preview.key);
  await send(cb,1,-10,true);
  assert.equal(stored().length,0);
  update.run(preview.body,preview.key);
  const results=await press(review,/Tạo 2/);
  assert.deepEqual(stored().map(r=>r.d.channel),['facebook','carousel']);
  const draft=await press(results,/Facebook/);
  const from=await press(draft,/Tạo thêm kênh/);
  const again=await press(await press(from,/Reels/),/Xem lại/);
  await press(again,/Tạo 1/);
  assert.deepEqual(stored().map(r=>r.d.channel),['facebook','carousel','reels']);
  const later=await press(await send(request),/Xem lại/);
  setNow(env.CLOCK()+30*60000);
  await press(later,/Tạo 4/);
  assert.equal(stored().length,3);
});

test('yêu cầu riêng vượt chiến dịch và nhóm, không tự chạy AI cả khi đã bật mô phỏng',async t=>{
  const {send,stored,press,counters}=await prepare(t);
  await send('/settings save seconds 60');
  await send('/settings save audience cả nhóm');
  assert.match((await send('/campaign save-use Truong 2027-03-20 0 {"seconds":30,"tone":"ấm áp","audience":"lớp cũ","budgetVnd":50000}')).text,/đã lưu và dùng/i);
  await send('/settings save ai mock');
  await send('/settings save aiCalls 10');
  const select=await send(request);
  const review=await press(select,/Xem lại/);
  assert.match(review.text,/lớp cũ.*ấm áp[\s\S]*15 giây.*0 đồng/);
  await press(review,/Tạo 4/);
  for(const {d} of stored()){
    assert.equal(d.tone,'ấm áp');
    assert.equal(d.audience,'lớp cũ');
    assert.equal(d.budgetVnd,0);
    assert.equal(d.seconds,15);
    assert.equal(d.context.origin.seconds,'yêu cầu riêng');
    assert.match(d.context.origin.tone,/chiến dịch/);
  }
  assert.deepEqual(counters,{source:0,ai:0});
});

test('thời lượng không âm, liền mạch và giữ các giá trị 0',()=>{
  for(const seconds of [0,1,4,5,6,15,21,30,60,86400]){
    const note=production({channel:'tiktok',subject:theme,seconds,people:0,budgetVnd:0,face:false});
    const intervals=[...note.matchAll(/(\d+)–(\d+)s/g)];
    let previous=0;
    for(const [,start,end] of intervals){
      assert.equal(+start,previous);
      assert.ok(+end>+start);
      previous=+end;
    }
    assert.equal(previous,seconds);
    assert.match(note,/Không lộ mặt.*không có người xuất hiện.*0 đồng/);
  }
});

test('hạ quyền sau kênh đầu chặn các giao dịch còn lại và tin xác nhận',async t=>{
  const {send,press,stored,sql}=await prepare(t);
  await send('/settings role 3 editor');
  const review=await press(await send(request,3),/Xem lại/,3);
  sql.exec(`CREATE TRIGGER downgrade_after_first AFTER INSERT ON revisions
    WHEN json_extract(new.body,'$.channel')='threads'
    BEGIN UPDATE members SET role='member' WHERE g=new.g AND user=new.user; END;`);
  const result=await press(review,/Tạo 4/,3);
  assert.equal(result.messages.length,0);
  assert.deepEqual(stored().map(r=>r.d.channel),['threads']);
  assert.equal(sql.prepare('SELECT count(*) n FROM idea_basis').get().n,1);
  assert.equal(sql.prepare("SELECT count(*) n FROM operations WHERE key LIKE 'compose-%-facebook'").get().n,0);
  assert.equal(sql.prepare("SELECT state FROM updates ORDER BY id DESC LIMIT 1").get().state,'failed');
});

test('Tạo thêm kênh giữ bài viết tay khi yêu cầu, đổi kênh có lựa chọn và lịch sử',async t=>{
  const {send,press,stored}=await prepare(t);
  await send('/content '+theme+' | FB');
  const {id}=stored()[0];
  const line='Về lớp cũ, nhớ giữ cho mình một ghế nhé!';
  const edited=await send('/ideas edit '+id+' 1 copy '+line);
  const oldBody=stored()[0].body;
  const more=await press(edited,/Tạo thêm kênh/);
  const ig=await press(more,/bài ảnh/);
  const kept=await press(ig,/Dùng lại phần viết tay/);
  const done=await press(await press(kept,/Xem lại/),/Tạo 1/);
  assert.match(done.text,/1\/1 nháp/);
  assert.equal(stored()[0].body,oldBody);
  assert.equal(stored()[1].d.copy,line);
  assert.equal(stored()[1].d.manual.copy,true);
  const choice=await send('/ideas channel '+id+' 2 IG');
  assert.ok(choice.text.includes(line));
  await press(choice,/Dùng đề xuất/);
  assert.equal(stored()[0].d.channel,'instagram');
  assert.equal(stored()[0].d.copy,undefined);
  const again=await send('/ideas channel '+id+' 3 FB');
  await press(again,/Dùng lại bài đã viết/);
  assert.equal(stored()[0].d.copy,line);
  assert.equal(stored()[0].d.channel,'facebook');
  assert.ok((await send('/ideas open '+id+' 2')).text.includes(line));
});

test('mở, sao chép, sửa và tìm trên bản có căn cứ thống kê cùng kiểm phạm vi',async t=>{
  const {send,press,stored,env}=await prepare(t);
  env.RSS_FIXTURE='<rss><channel><item><title>'+theme+'</title></item></channel></rss>';
  await send('/setup check rss');
  const detail=await press(await send('/stats now'),/Căn cứ 1/);
  const choose=await press(detail,/Soạn nội dung/);
  const review=await press(await press(choose,/Threads/),/Xem lại/);
  const result=await press(review,/Tạo 1/);
  const opened=await press(result,/Threads/);
  const copied=await press(opened,/Sao chép/);
  const first=stored()[0];
  const next=await press(copied,/Tạo thêm kênh/);
  const editing=await send('/ideas edit '+first.id+' 1 copy Về trường mình nhé!');
  await press(editing,/Phương án khác/);
  assert.ok(stored().length>=2);
  for(const {d} of stored())assert.deepEqual(d.trendGuard,first.d.trendGuard);
  assert.equal(first.d.trendGuard.kind,'rss');
  assert.match(JSON.stringify(await send('/ideas find họp')),/Thiệp mời họp lớp/);
  const before=stored();
  await send('/settings set region US');
  await send('/settings apply region');
  for(const cmd of ['/ideas','/ideas find họp','/ideas recent',
    ...['open','copy','history','text','source','deep','new'].map(name=>'/ideas '+name+' '+first.id+' 2'),
    '/ideas edit '+first.id+' 2 copy Chưa được xác nhận']){
    assert.doesNotMatch(JSON.stringify(await send(cmd)),/Thiệp mời họp lớp|Về trường mình nhé!/);
  }
  assert.doesNotMatch(JSON.stringify(await press(next,/Facebook/)),/Thiệp mời họp lớp/);
  assert.deepEqual(stored(),before);
});
