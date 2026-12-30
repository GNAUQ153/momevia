import {config,health,privateRole,matchesDatabase} from './config.mjs';
import {clearPrompt} from './idea-context.mjs';
import {first,run,stmt,once,roleOf,reply,denied,button} from './store.mjs';
import {getTarget,scheduleImpact} from './schedule.mjs';
import {groupEnvironment} from './group-connections.mjs';

// Dấu thu hồi theo nhóm dùng chung giao dịch với members. Chỉ cấp quyền lại mới xóa dấu.
const revokedKey=id=>'role.revoked:'+id;

export async function receive(request,env,ctx,process) {
  const k=config(env),url=new URL(request.url);
  const end=status=>new Response(null,{status});
  if(!k.route||url.pathname!==k.route||url.search||request.method!=='POST')return end(404);
  const secret=request.headers.get('X-Telegram-Bot-Api-Secret-Token')??'';
  let mismatch=secret.length!==(k.secret?.length??0);
  for(let i=0;i<(k.secret?.length??0);i++) mismatch|=secret.charCodeAt(i)^k.secret.charCodeAt(i);
  if(!k.identity||mismatch)return end(403);
  if(typeof env.BOT_DB?.batch!=='function'||!await matchesDatabase(env))return end(503);
  if(!request.headers.get('content-type')?.startsWith('application/json'))return end(415);
  let u;
  try {
    const reader=request.body.getReader(),decoder=new TextDecoder();
    let body='',size=0;
    for(;;){
      const {value,done}=await reader.read();
      if(done)break;
      if((size+=value.byteLength)>65536){await reader.cancel();return end(413)}
      body+=decoder.decode(value,{stream:true});
    }
    u=JSON.parse(body+decoder.decode());
  } catch{return end(400)}
  const q=u?.callback_query,m=q?q.message:u?.message,from=q?q.from:m?.from;
  const id=u?.update_id,chat=m?.chat?.id,uid=from?.id,topic=m?.message_thread_id??0;
  if(!Number.isSafeInteger(id)||id<0||!Number.isSafeInteger(chat)||!Number.isSafeInteger(uid)||uid<=0||
    !Number.isSafeInteger(topic)||topic<0||from?.is_bot||(!q&&m.sender_chat)||
    (q&&(String(m.from?.id)!==k.bot||!m.from?.is_bot||typeof q.id!=='string')))return end(204);
  const priv=m.chat.type==='private';
  if(priv?chat!==uid:!['group','supergroup'].includes(m.chat.type)||chat>=0)return end(204);
  let text=(q?q.data:m.text);
  if(typeof text!=='string'||!text.trim()||text.length>4096|| (q&&(!text.startsWith('/')||new TextEncoder().encode(text).length>64)))return end(204);
  if(!priv&&!q&&!text.startsWith('/')&&String(m.reply_to_message?.from?.id)!==k.bot)return end(204);
  const command=text.match(/^\/\w+@(\w+)(?=\s|$)/);
  if(command&&command[1].toLowerCase()!==k.username)return end(204);
  text=text.trim().replace(/^(\/\w+)@\w+(?=\s|$)/,'$1');
  if(/\b\d{5,16}:[\w-]{25,}|sk-[\w-]{16,}|bearer\s+\S+|(?:api[_ -]?key|token|secret|password|passwd|private[_ -]?key)["']?\s*[=:]\s*\S+/i.test(text))text='/secret';
  const db=env.BOT_DB,g=k.bot+':'+chat,user=String(uid),now=env.CLOCK?.()??Date.now();
  if(priv&&!privateRole(k,user))return end(204);
  const connect=text==='/start'&&(priv||k.admins.includes(user))&&!q;
  try {
    if(connect&&!priv&&await first(db,'SELECT 1 FROM operations WHERE g=? AND key=?',g,revokedKey(user)))return end(204);
    if(!connect&&!await roleOf(db,g,user))return end(204);
    const parent=m.reply_to_message;
    const replyId=!q&&String(parent?.from?.id)===k.bot&&Number.isSafeInteger(parent.message_id)?parent.message_id:null;
    const receivedMode=k.mode==='mock'?k.mode:config(await groupEnvironment(env,g)).mode;
    const payload=JSON.stringify({text,topic,callback:!!q,priv,receivedMode,...(replyId?{replyId}:{})});
    const accepted=await run(db,`INSERT INTO updates(bot,id,g,user,payload,created,due) VALUES(?,?,?,?,?,?,?)
      ON CONFLICT(bot,id) DO NOTHING`,k.bot,id,g,user,payload,now,now);
    // Telegram có thể chuyển lại cùng bản cập nhật. Cron vẫn khôi phục hàng đã nhận.
    if(accepted.meta?.changes!==0)ctx.waitUntil(process(env));
    return q?Response.json({method:'answerCallbackQuery',callback_query_id:q.id}):end(200);
  } catch{return end(503)}
}

export async function admin(c,arg) {
  const {db,g,user,role,topic,now}=c;
  if(role!=='admin')return denied();
  const [op,id,r]=arg.split(/\s+/);
  if(op==='target'){
    if(id!=='here'||r||c.callback)return reply('Mở đúng nhóm và chủ đề muốn nhận rồi gửi /settings target here. Xác nhận đích chưa bật lịch.');
    const previous=await getTarget(db,g);
    if(previous.topic===topic)return reply('Đích lịch đã đúng. Lịch và kỳ đang chờ giữ nguyên.');
    const impact=previous.topic!==null?await scheduleImpact(db,g):null;
    const saved=await once(c,[stmt(db,`UPDATE groups SET topic=?,target_version=target_version+1
      WHERE g=? AND target_version=? AND topic IS NOT ?`,topic,g,previous.target_version,topic)],'target',true);
    if(!saved)return reply('Đích lịch vừa thay đổi. Kiểm tra /calendar rồi xác nhận lại ở chủ đề muốn nhận.');
    return reply(['Đã xác nhận chính cuộc trò chuyện này'+(topic?' và chủ đề hiện tại.':'.'),
      impact?'Lịch phát theo đích cũ hết hiệu lực. Các phần chưa gửi ở đích cũ sẽ dừng. '+impact:'Chọn bật lịch khi sẵn sàng.',
      'Mở /calendar để kiểm tra và chủ động bật phát ở đích này.'].join('\n'));
  }
  if(!/^[1-9]\d{0,15}$/.test(id)||!['admin','editor','member','remove'].includes(r)||id===user)
    return reply('Dùng /settings role <ID người trong nhóm> member|editor|admin|remove. Không tự đổi quyền.');
  const remove=r==='remove';
  const writes=remove?[
    stmt(db,'DELETE FROM members WHERE g=? AND user=?',g,id),
    stmt(db,'INSERT OR IGNORE INTO operations(g,key,at) VALUES(?,?,?)',g,revokedKey(id),now)
  ]:[
    stmt(db,'INSERT INTO members VALUES(?,?,?) ON CONFLICT(g,user) DO UPDATE SET role=excluded.role',g,id,r),
    stmt(db,'DELETE FROM operations WHERE g=? AND key=?',g,revokedKey(id))
  ];
  await once(c,writes,'role');
  return reply(remove?'Đã thu hồi quyền trong cuộc trò chuyện này. /start sẽ không tự cấp lại quyền.':
    'Đã cập nhật quyền trong cuộc trò chuyện này.');
}
export async function dispatch(c,extension) {
  const {db,g,user,now,env,bot}=c;
  const k=config(env),personal=c.priv?privateRole(k,user):null;
  if(c.priv&&!personal)return null;
  if(c.text==='/start'&&(personal||k.admins.includes(user))&&!c.callback){
    await once(c,[stmt(db,'INSERT OR IGNORE INTO groups(g,bot,chat,connected_at) VALUES(?,?,?,?)',g,bot,g.split(':')[1],now),
      personal?stmt(db,'INSERT OR REPLACE INTO members VALUES(?,?,?)',g,user,personal):
        // Kiểm lại khi ghi vì quyền có thể đổi sau khi webhook nhận lệnh.
        stmt(db,`INSERT OR IGNORE INTO members(g,user,role) SELECT ?,?,'admin'
          WHERE NOT EXISTS(SELECT 1 FROM operations WHERE g=? AND key=?)`,g,user,g,revokedKey(user))],'start');
  }
  c.role=await roleOf(db,g,user);
  if(!c.role||c.priv&&c.role!==personal)return null;
  if(c.text==='/secret')return reply('Không nhận thông tin xác thực qua chat. Hãy thu hồi khóa đã lộ và cấu hình bằng secret riêng.');
  if(c.text==='/cancel'){
    if(await clearPrompt(c)===null)return reply('Chủ đề này chưa có nơi lưu nhập dở. Nhờ quản trị nâng cấp kho. Nháp ở nơi khác vẫn còn.');
    return reply('Đã dừng thao tác. Các bản nháp còn nguyên.');
  }
  if(c.text==='/start')return reply([
    'Momevia · bàn làm việc nội bộ',
    'Tạo nháp ngay hoặc nhập một ghi chú. Khi chưa có nguồn, nháp sẽ ghi rõ chưa có căn cứ xu hướng.',
    'Xem kho nguồn để đọc dữ liệu đã lưu. Tạo gợi ý hôm nay sẽ lưu ý tưởng nếu có dữ liệu phù hợp.',
    'Gõ /help để xem lệnh. Không gửi thông tin xác thực qua chat.'
  ].join('\n'),[
    [button('Tạo nháp theo hồ sơ','/today draft'),button('Thêm ghi chú','/analyze')],
    [button('Kho ý tưởng','/ideas'),button('Xem kho nguồn','/browse')],
    [button('Tạo gợi ý hôm nay','/today'),button('Thiết lập','/setup')],
    [button('Trạng thái','/status'),button('Lịch','/calendar')],
    [button('Thống kê xu hướng','/stats')]
  ]);
  if(c.text==='/help')return reply('Momevia · bàn làm việc nội bộ\n/setup · thiết lập · /browse · xem kho nguồn\n/settings · cấu hình và quyền /settings role\n/status · tình trạng · /calendar · lịch · /pause · /resume\n/today · /trends · /trend threads · /search · /weekly\n/analyze mô tả · /content · /ideas · /campaign · /competitors\n/ideas find từ khóa · tìm trong kho ý tưởng\n/ideas unread · chưa đọc · /ideas pinned · đã ghim · /ideas later · để sau · /ideas recent · vừa mở\n/cancel để dừng. Trả lời tin của bot để nhập tự nhiên. Không gửi khóa qua chat.',
    [[button('Thiết lập','/setup'),button('Xem kho nguồn','/browse')],[button('Kho ý tưởng','/ideas'),button('Lịch','/calendar')],
      [button('/stats · Thống kê xu hướng','/stats')]]);
  if(/^\/settings (role|target)\b/.test(c.text))return admin(c,c.text.slice(10));
  c.statusText=health(env,g.split(':')[1]);
  return extension(c);
}
