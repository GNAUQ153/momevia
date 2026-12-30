import {config,privateRole} from './config.mjs';
import {first,all,run,stmt,roleOf,once,json,reply,denied,button} from './store.mjs';
import {getSettings} from './settings.mjs';
import {validTrendGuard,expiredMessage} from './trend-guard.mjs';
import {bindingKey,groupEnvironment} from './group-connections.mjs';
import {connectionGuard} from './connection-guard.mjs';
import {getTarget,quietAt,policy,deliveryBlock,scheduleTime} from './schedule.mjs';

export const clock=env=>env.CLOCK?.()??Date.now();
const token=()=>crypto.randomUUID();
export function splitText(text,max=4000){
  const parts=[];
  let rest=text.toWellFormed().trim();
  while(rest.length>max){
    let n=rest.lastIndexOf('\n',max);
    if(n<1)n=rest.lastIndexOf(' ',max);
    if(n<1)n=max;
    if(/[\uD800-\uDBFF]/.test(rest[n-1]))n=n===1?2:n-1;
    parts.push(rest.slice(0,n));rest=rest.slice(n).trimStart();
  }
  if(rest)parts.push(rest);
  return parts;
}
// Dựa vào cùng phép cắt với payloads. Không ghi thông tin nội bộ vào JSON của Telegram.
export function exposedParts(result){
  let offset=0;
  const text=result.text.toWellFormed();
  const ends=splitText(text).map(part=>{
    offset=text.indexOf(part,offset)+part.length;
    return offset;
  });
  return (result.exposed??[]).map((id,i)=>{
    const start=result.offsets?.[i];
    const part=Number.isInteger(start)?ends.findIndex(end=>end>start)+1:0;
    return {id,part};
  }).filter(x=>x.part>0);
}
function normalizePayloadText(data){
  const fields=[data,...(data.reply_markup?.inline_keyboard?.flat()??[])];
  let changed=false;
  for(const field of fields){
    if(typeof field?.text!=='string'||field.text.isWellFormed())continue;
    field.text=field.text.toWellFormed();
    changed=true;
  }
  return changed;
}
function payloads(c,result){
  const {site}=config(c.env);
  const buttons=(result.buttons??[]).map(row=>row.filter(b=>b.text&&
    typeof b.callback_data==='string'&&b.callback_data.startsWith('/')&&
    new TextEncoder().encode(b.callback_data).length<=64).map(({text,callback_data})=>({text,callback_data}))).filter(row=>row.length);
  if(site)buttons.push([{text:'Mở Momevia',url:site}]);
  const parts=splitText(result.text);
  const fallback=[[{text:'Kho ý tưởng',callback_data:'/ideas'},{text:'Việc của tôi',callback_data:'/tasks'}]];
  return parts.map((text,i)=>{
    const data={chat_id:c.g.split(':')[1],...(c.topic?{message_thread_id:c.topic}:{}),
      text:parts.length>1?'['+(i+1)+'/'+parts.length+'] '+text:text,
      link_preview_options:{is_disabled:true},
      ...(i===parts.length-1&&buttons.length?{reply_markup:{inline_keyboard:buttons}}:
        i===0&&parts.length>1&&result.exposed?.length?{reply_markup:{inline_keyboard:fallback}}:{})};
    normalizePayloadText(data);
    return data;
  });
}

function inboxGuard(c){
  return c.claim?{
    sql:" AND EXISTS(SELECT 1 FROM updates WHERE g=? AND user=? AND claim=? AND state='working' AND due>?)",
    args:[c.g,c.user,c.claim,clock(c.env)]
  }:{sql:'',args:[]};
}
// Một lần INSERT tạo tất cả các phần. Lặp lại sau mất xác nhận không tạo thêm phần.
export function insertParts(c,result,meta,parts=payloads(c,result)){
  const {db,g,now,user,topic}=c,{mode,bot}=config(c.env);
  const {schedule,kind,period,target=null,rev=null,role,review=false,guard=null}=meta;
  if(result.trendGuard)for(const part of parts)part._trend=schedule==='calendar'
    ?{...result.trendGuard,calendar:{rev,target,owner:user}}:result.trendGuard;
  const extra=guard?` AND EXISTS(SELECT 1 FROM schedules s JOIN groups t ON s.g=t.g
    WHERE s.g=? AND s.claim=? AND s.lease>? AND s.rev=? AND s.target=t.target_version AND t.topic=?)`:'';
  const check=inboxGuard(c);
  const access=connectionGuard(c);
  return stmt(db,`INSERT OR IGNORE INTO deliveries
    (bot,g,topic,schedule,kind,period,part,total,owner,role,target,rev,mode,body,state,due,updated)
    SELECT ?,?,?,?,?,?,p.key+1,?,?,?,?,?,?,p.value,?,?,? FROM json_each(?) p
    WHERE NOT EXISTS(SELECT 1 FROM deliveries d WHERE d.g=? AND d.topic=? AND d.schedule=? AND d.kind=? AND d.period=?)
    AND EXISTS(SELECT 1 FROM members WHERE g=? AND user=? AND role=?) AND ${access.sql}`+extra+check.sql+
    (schedule==='test'?' AND EXISTS(SELECT 1 FROM groups WHERE g=? AND target_version=? AND topic=?)':''),
    bot,g,topic,schedule,kind,String(period),parts.length,user,role,target,rev,mode,review?'review':'pending',now,now,
    json(parts),g,topic,schedule,kind,String(period),g,user,role,...access.params,...(guard?[g,guard,clock(c.env),rev,topic]:[]),
    ...check.args,...(schedule==='test'?[g,target,topic]:[]));
}
// D1 rollback cả batch nếu một trigger bỏ qua một phần. Không tạo dấu nghiệp vụ khi đủ phần.
export function queueParts(c,result,meta){
  const parts=payloads(c,result),insert=insertParts(c,result,meta,parts);
  const {g,topic,db,user,now}=c,{bot,mode}=config(c.env);
  const args=[g,topic,meta.schedule,meta.kind,String(meta.period)];
  // Lịch có thể dựng lại một kỳ đầy đủ đã ghi từ lượt trước. Không ghi đè kỳ đó.
  const duplicate=meta.schedule==='calendar'?`NOT (changes()=0 AND EXISTS(
    SELECT count(*) FROM deliveries WHERE ${periodWhere}
    HAVING count(*)=min(total) AND min(total)=max(total) AND min(part)=1 AND max(part)=max(total))) AND `:'';
  const verify=stmt(db,`INSERT INTO operations(g,key,at)
    SELECT ?,NULL,? WHERE ${duplicate}(?=0 OR
      (SELECT count(*) FROM deliveries WHERE ${periodWhere})<>? OR
      EXISTS (SELECT 1 FROM json_each(?) p WHERE NOT EXISTS(
        SELECT 1 FROM deliveries WHERE ${periodWhere} AND part=p.key+1 AND total=?
          AND bot=? AND owner=? AND role=? AND mode=? AND body=p.value AND target IS ? AND rev IS ?)))`,
    g,now,...(duplicate?args:[]),parts.length,...args,parts.length,json(parts),...args,parts.length,bot,user,meta.role,mode,
    meta.target??null,meta.rev??null);
  return [insert,verify];
}

export async function enqueue(c,result){
  const role=c.role??await roleOf(c.db,c.g,c.user);
  if(!role)throw Error('Không còn vai trò để xếp tin.');
  if(!await validTrendGuard({...c,role},result.trendGuard))throw Error(expiredMessage);
  if(c.receivedMode&&c.receivedMode!==config(c.env).mode)throw Error('Chế độ nhận lệnh đã thay đổi');
  if(config(c.env).mode==='preview'){
    const parts=payloads(c,result),check=inboxGuard(c),access=connectionGuard(c);
    const saved=await run(c.db,`INSERT OR IGNORE INTO previews SELECT ?,?,?,?
      WHERE EXISTS(SELECT 1 FROM members WHERE g=? AND user=? AND role=?) AND ${access.sql}`+check.sql,
      c.g,c.key,c.now,json({...result,parts}),c.g,c.user,role,...access.params,...check.args);
    if(!saved.meta.changes&&!await first(c.db,'SELECT 1 FROM previews WHERE g=? AND key=?',c.g,c.key))
      throw Error('Chưa xác nhận lưu bản xem trước.');
    return;
  }
  await c.db.batch(queueParts(c,result,{schedule:'reply',kind:'reply',period:c.key,role}));
}

const samePeriod=`p.g=d.g AND p.topic=d.topic AND p.schedule=d.schedule AND p.kind=d.kind AND p.period=d.period`;
const authorized=`EXISTS(SELECT 1 FROM members m JOIN groups t ON m.g=t.g
  WHERE m.g=deliveries.g AND t.bot=deliveries.bot AND m.user=deliveries.owner AND m.role=deliveries.role
  AND (deliveries.target IS NULL OR (t.target_version=deliveries.target AND t.topic=deliveries.topic)))`;
const active=`EXISTS(SELECT 1 FROM schedules s WHERE s.g=deliveries.g AND s.active=1
  AND s.rev=deliveries.rev AND s.paused_until<=? AND s.target=deliveries.target AND s.owner=deliveries.owner)`;
const allow=env=>config(env).confirmedChats??[];
async function transport(env,row,data){
  // Sửa bản gửi của các phần đã xếp từ trước. Giữ nguyên bản lưu để đối chiếu.
  const normalized=normalizePayloadText(data)||Object.hasOwn(data,'_trend');
  delete data._trend;
  if(row.mode==='mock'){
    if(env.TELEGRAM_MOCK)return env.TELEGRAM_MOCK(data);
    if(!env.MAILBOX)return {ok:false,error_code:403};
    env.MAILBOX.push(data);
    return {ok:true,result:{message_id:row.id}};
  }
  if(!config(env).live||!allow(env).includes(data.chat_id))return {ok:false,error_code:403};
  const response=await fetch('https://api.telegram.org/bot'+env.BOT_TOKEN+'/sendMessage',{
    method:'POST',headers:{'content-type':'application/json'},body:normalized?json(data):row.body,
    redirect:'error',signal:AbortSignal.timeout(10000)});
  return response.json();
}
const grace=30000;
// Chỉ dùng khi kho mất cả kết quả lẫn hạn Telegram. Mốc được lưu lúc phục hồi,
// tính từ cuối thời gian nhận việc, nên khởi động lại không đẩy hạn trôi tiếp.
function uncertainDelay(env){
  const raw=env.TELEGRAM_UNCERTAIN_SECONDS;
  const seconds=typeof raw==='number'||typeof raw==='string'&&/^\d+$/.test(raw)?Number(raw):NaN;
  return Number.isSafeInteger(seconds)&&seconds>0&&seconds*1000<=8640000000000000-clock(env)
    ? seconds*1000 : 300000;
}
const missingLedger=error=>/no such table: (?:main\.)?telegram_cooldowns\b/i.test(error.message);
// Không giữ khóa DB trong lúc truyền. Khi đã nhận 429, giữ hạn dù kỳ vừa bị hủy.
const coolingDown=alias=>`EXISTS(SELECT 1 FROM telegram_cooldowns q WHERE
  q.bot=${alias}.bot AND q.g=${alias}.g AND q.mode=${alias}.mode AND q.until_at>?)`;
const periodWhere='g=? AND topic=? AND schedule=? AND kind=? AND period=?';
const periodArgs=r=>[r.g,r.topic,r.schedule,r.kind,r.period];
// Thứ tự và toàn bộ payload (kể cả nút) cố định, trạng thái gửi và ACK thay đổi theo từng phần.
const contents=`(SELECT json_group_array(json_array(id,bot,part,total,owner,role,target,rev,mode,body))
  FROM (SELECT * FROM deliveries WHERE ${periodWhere} ORDER BY part))`;
const reviewKey=(d,user)=>'delivery:show:'+user+':'+d.id;
const reviewWindow=5*60000;
async function periodProof(db,d,user){
  const {raw}=await first(db,'SELECT '+contents+' AS raw',...periodArgs(d));
  const rows=JSON.parse(raw);
  if(!rows.length||rows.length!==d.total||rows[d.part-1]?.[0]!==d.id||rows[d.part-1]?.[9]!==d.body||
    rows.some(([,bot,part,total,owner,role,target,rev,mode,body],i)=>
      bot!==d.bot||part!==i+1||total!==d.total||owner!==d.owner||role!==d.role||
      target!==d.target||rev!==d.rev||mode!==d.mode||!body||body==='{}'))return null;
  const digest=await bindingKey(d.g,'delivery:approved',[user,...periodArgs(d),raw]);
  const shown=await bindingKey(d.g,'delivery:show',[digest,d.id,d.state,d.attempts]);
  return {raw,digest,shown,key:'delivery:approved:'+rows[0][0]};
}
// Chỉ thay phần chưa truyền. Hàng sending/unknown phải được đối chiếu riêng.
async function stopPeriod(db,row,now,reason,state='cancelled'){
  return run(db,`UPDATE deliveries SET state=?,reason=?,updated=?,claim=NULL,lease=0,
    attempts=attempts+CASE WHEN ?='review' THEN 1 ELSE 0 END
    WHERE ${periodWhere} AND mode=? AND (state IN ('pending','retry','leased','review') OR id=? AND state='sending')
    AND EXISTS(SELECT 1 FROM deliveries x WHERE x.id=? AND x.claim=? AND x.lease>? AND x.state IN ('leased','sending'))`,
    state,reason,now,state,...periodArgs(row),row.mode,row.id,row.id,row.claim,now);
}
async function deliver(env,row,hasLedger){
  const db=env.BOT_DB;
  const change=(state,reason,due=0,message=null)=>stmt(db,`UPDATE deliveries SET state=?,reason=?,due=?,updated=?,
    message_id=?,claim=NULL,lease=0 WHERE id=? AND claim=? AND state IN ('leased','sending') AND lease>?`,
    state,reason,due,clock(env),message,row.id,row.claim,clock(env));
  const update=(...args)=>change(...args).run();
  env=await groupEnvironment(env,row.g);
  if(config(env).mode!==row.mode)return update('blocked','target');
  const access=connectionGuard({env,g:row.g});
  const data=JSON.parse(row.body);
  const allowed=()=>validTrendGuard({db,env,g:row.g,topic:row.topic,user:row.owner,role:row.role},data._trend);
  if(!await allowed())return stopPeriod(db,row,clock(env),'source');
  if(data.chat_id!==row.g.split(':')[1]||(data.message_thread_id??0)!==row.topic||
    (!data.chat_id.startsWith('-')&&(data.chat_id!==row.owner||privateRole(config(env),row.owner)!==row.role))||
    (row.mode==='authorized'&&!allow(env).includes(data.chat_id)))return update('blocked','target');
  if(row.schedule==='calendar'){
    const s=await getSettings(db,row.g),now=clock(env);
    if(quietAt(s,now))return stopPeriod(db,row,now,'quiet','review');
    if(!await first(db,'SELECT 1 FROM schedules WHERE g=? AND timezone=? AND policy=?',
      row.g,s.timezone,policy(s)))return stopPeriod(db,row,clock(env),'policy');
    // Chỉ phần đầu mở kỳ. Phần sau đã qua kiểm tra thứ tự.
    if(row.part===1&&s.approval==='auto'&&Math.floor((now-Number(row.period))/60000)>s.catchupMinutes&&row.attempts===0&&row.reason!=='approved')
      return stopPeriod(db,row,clock(env),'late','review');
    if(quietAt(s,clock(env)))return stopPeriod(db,row,clock(env),'quiet','review');
    row.settings=s;
  }
  const now=clock(env);
  // Chỉ tiến trình còn quyền nhận việc mới được chuyển sang đang gửi.
  const sending=await first(db,`UPDATE deliveries SET state='sending',attempts=attempts+1,updated=?,lease=?
    WHERE id=? AND state='leased' AND claim=? AND lease>? AND ${authorized}
    AND (schedule<>'calendar' OR ${active}) RETURNING attempts,lease`,now,now+grace,row.id,row.claim,now,now);
  if(!sending)return stopPeriod(db,row,clock(env),'revoked');
  if(clock(env)>=sending.lease)return;
  if(!await allowed())return stopPeriod(db,row,clock(env),'source');
  // Đích và người duyệt có thể đổi trong lúc chờ D1 trả kết quả.
  const proof=row.approved_by?await periodProof(db,row,row.approved_by):null;
  if(row.approved_by&&!proof)return stopPeriod(db,row,clock(env),'changed','review');
  const intact=proof?`${contents}=? AND EXISTS(SELECT 1 FROM previews WHERE g=? AND key=? AND body=?)`:
    `(SELECT count(*) FROM deliveries p WHERE ${periodWhere} AND p.mode=? AND p.total=? AND p.part BETWEEN 1 AND ?)=?`;
  const proofArgs=proof?[...periodArgs(row),proof.raw,row.g,proof.key,proof.digest]:
    [...periodArgs(row),row.mode,row.total,row.total,row.total];
  const right=await first(db,`SELECT
    ${hasLedger?coolingDown('deliveries'):'0'} AS cooling,
    (${intact}) AS intact,
    EXISTS(SELECT 1 FROM members m WHERE m.g=deliveries.g AND m.user=? AND m.role='admin') approved,
    EXISTS(SELECT 1 FROM members m WHERE m.g=deliveries.g AND m.user=? AND m.role='admin') retried
    FROM deliveries WHERE id=? AND claim=? AND state='sending' AND lease>? AND body=? AND approved_by IS ? AND retried_by IS ? AND ${authorized}
      AND (schedule<>'calendar' OR ${active}) AND ${access.sql}`,
    ...(hasLedger?[clock(env)]:[]),...proofArgs,row.approved_by??null,row.retried_by??null,row.id,row.claim,clock(env),
    row.body,row.approved_by,row.retried_by,clock(env),...access.params);
  const before=clock(env);
  if(before>=sending.lease)return;
  if(data._trend?.until<=before)return stopPeriod(db,row,before,'source');
  if(!right)return stopPeriod(db,row,before,'revoked');
  if(!right.intact)return stopPeriod(db,row,before,'changed',row.schedule==='calendar'?'review':'cancelled');
  if(right.cooling){
    // Chưa truyền nên trả phần tin lại hàng chờ, không tăng số lần thử.
    return run(db,`UPDATE deliveries SET state='pending',attempts=attempts-1,claim=NULL,lease=0,updated=?
      WHERE id=? AND claim=? AND state='sending' AND lease>?`,before,row.id,row.claim,before);
  }
  if(row.retried_by&&!right.retried)return update('blocked','reviewer');
  if(row.approved_by&&!right.approved||row.settings?.approval==='review'&&!row.approved_by)
    return stopPeriod(db,row,before,'reviewer','review');
  if(row.settings&&quietAt(row.settings,before))return stopPeriod(db,row,before,'quiet','review');
  const check=config(env);
  if(check.bot!==row.bot||check.mode!==row.mode||(!data.chat_id.startsWith('-')&&privateRole(check,row.owner)!==row.role))
    return update('blocked','target');
  let quotaWrite,saveDeadline;
  try{
    if(row.mode==='preview'){
      await run(db,'INSERT OR IGNORE INTO previews VALUES(?,?,?,?)',row.g,'d'+row.id,now,row.body);
      await update('preview','preview');
      return;
    }
    const result=await transport(env,row,data);
    if(result?.ok===true&&Number.isSafeInteger(result.result?.message_id)&&result.result.message_id>0)
      return await update('sent',null,0,result.result.message_id);
    const code=result?.ok===false?result.error_code:0;
    if(code===429||row.mode==='mock'&&result?.beforeSend===true){
      const attempts=sending.attempts;
      const seconds=Number(result?.parameters?.retry_after);
      const delay=Math.max(Number.isFinite(seconds)&&seconds>0?seconds*1000:0,
        Math.floor((2**Math.min(8,attempts)+Math.random())*1000));
      const due=Math.ceil(clock(env)+delay);
      const resultState=attempts<5?'retry':'blocked';
      if(code===429&&hasLedger){
        saveDeadline=()=>stmt(db,`INSERT INTO telegram_cooldowns(bot,g,mode,until_at) VALUES(?,?,?,?)
            ON CONFLICT(bot,g,mode) DO UPDATE SET until_at=MAX(until_at,excluded.until_at)`,
            row.bot,row.g,row.mode,due);
        quotaWrite=()=>db.batch([
          saveDeadline(),change(resultState,'quota',due)
        ]);
        return await quotaWrite();
      }
      return await update(resultState,code===429?'quota':'offline',due);
    }
    if([400,401,403,404].includes(code))return await update('blocked','telegram-'+code);
    return await update('unknown','confirmation');
  }catch{
    // Nếu D1 không trả xác nhận, chỉ lặp giao dịch lưu hạn. MAX và mã nhận
    // làm cho cả trường hợp commit rồi mới mất kết nối cũng an toàn.
    if(quotaWrite){
      try{return await quotaWrite()}
      catch(error){
        // Bảo vệ những tin khác nếu riêng giao dịch cập nhật phần gửi bị lỗi.
        // Không đoán trạng thái commit của phần này và không tiếp tục phát.
        await saveDeadline().run();
        throw error;
      }
    }
    // Kho có thể mất ngay sau khi Telegram nhận. Nếu vẫn lỗi, lease hết hạn chuyển sang chưa rõ.
    await update('unknown','confirmation');
  }
}

// Trong một kỳ, chỉ mở phần kế sau khi mọi phần trước đã được xác nhận.
// Giữ vị trí của phần phải thử lại để lời đáp khác không chen giữa.
const inSequence=`
  NOT EXISTS (SELECT 1 FROM deliveries p WHERE ${samePeriod}
    AND p.part<d.part AND p.state NOT IN ('sent','preview'))
  AND NOT EXISTS (SELECT 1 FROM deliveries a INDEXED BY deliveries_group
    WHERE a.g=d.g AND a.mode=d.mode AND a.bot=d.bot AND a.id<d.id AND a.state='retry'
      AND a.part>1 AND NOT EXISTS (SELECT 1 FROM deliveries prev WHERE prev.g=a.g
        AND prev.schedule=a.schedule AND prev.topic=a.topic AND prev.kind=a.kind AND prev.period=a.period
        AND prev.part<a.part AND prev.state NOT IN ('sent','preview')))`;
const freeGroup=alias=>`NOT EXISTS (SELECT 1 FROM deliveries a
  WHERE a.g=${alias}.g AND a.mode=${alias}.mode AND a.bot=${alias}.bot
    AND a.state IN ('leased','sending','unknown')
    AND ((a.state='sending' AND a.attempts>0) OR CASE WHEN a.state='unknown' THEN a.due ELSE a.lease END>?))`;

// Telegram giới hạn theo nhóm. Tìm nhóm tiếp theo bằng khóa trên hàng đang
// hoạt động, bỏ cả nhóm bị chặn trước khi đọc từng phần, kể cả khi có nhiều topic.
const activeRows="state IN ('pending','retry','leased')";
function claimTelegram(db,bot,mode,now,previous){
  const groupHeads=['pending','retry','leased'].map(state=>`
    SELECT (SELECT d.id FROM deliveries d
      WHERE d.bot=t.bot AND d.mode=t.mode AND d.g=t.g AND d.${activeRows}
        AND d.state='${state}' AND d.${state==='leased'?'lease':'due'}<=?
        AND ${inSequence}
      ORDER BY d.due,d.id LIMIT 1) id FROM available t`);
  return first(db,`UPDATE deliveries SET claim=?,lease=?,state='leased' WHERE id=(
    WITH RECURSIVE targets(g) AS (
      SELECT (SELECT g FROM deliveries WHERE bot=? AND mode=? AND ${activeRows} ORDER BY g LIMIT 1)
      UNION ALL
      SELECT (SELECT g FROM deliveries WHERE bot=? AND mode=? AND ${activeRows} AND g>targets.g
        ORDER BY g LIMIT 1) FROM targets WHERE g IS NOT NULL
    ), available AS MATERIALIZED (
      SELECT t.* FROM (SELECT g,? bot,? mode FROM targets WHERE g IS NOT NULL) t
      WHERE NOT ${coolingDown('t')} AND ${freeGroup('t')}
        AND NOT EXISTS (SELECT 1 FROM deliveries a WHERE a.g=t.g AND a.mode=t.mode
          AND a.bot=t.bot AND a.state='sent' AND a.updated>?)
        AND NOT EXISTS (SELECT 1 FROM deliveries a WHERE a.g=t.g AND a.mode=t.mode
          AND a.bot=t.bot AND a.state='retry' AND a.reason='quota' AND a.due>?)
    ), heads AS MATERIALIZED (${groupHeads.join(' UNION ALL ')})
    SELECT d.id FROM heads h CROSS JOIN deliveries d ON d.id=h.id
    ORDER BY d.due,(d.g<=?),d.g,d.id LIMIT 1) RETURNING *`,
    token(),now+grace,bot,mode,bot,mode,bot,mode,now,now,now-3050,now,now,now,now,previous?.g??'');
}

// Lọc đủ điều kiện rồi mới LIMIT. Mỗi nhánh chỉ trả một ứng viên.
// Khi trùng giờ, tìm nhóm kế theo chỉ mục và quay vòng nếu đã đến nhóm cuối.
function claim(db,bot,mode,now,previous,hasLedger){
  if(mode==='authorized')return claimTelegram(db,bot,mode,now,previous);
  // Giữ điều kiện chung giống chỉ mục từng phần deliveries_turn. SQLite
  // không suy ra biểu thức IN của chỉ mục từ một phép so sánh đơn lẻ.
  const waiting="state IN ('pending','retry')";
  const queues=['pending','retry'];
  const heads=queues.map(state=>`SELECT * FROM (
    SELECT id,g,due FROM ready WHERE ${waiting} AND state='${state}' AND due<=?
    ORDER BY due,g,id LIMIT 1)`);
  heads.push(`SELECT * FROM (SELECT id,g,due FROM ready WHERE state='leased' AND lease<=?
    ORDER BY due,g,id LIMIT 1)`);
  const params=[now,now,now];
  if(previous){
    for(const state of queues){
      heads.push(`SELECT * FROM (
        SELECT id,g,due FROM ready WHERE ${waiting} AND state='${state}' AND due=? AND g>? AND due<=?
        ORDER BY g,id LIMIT 1)`);
      params.push(previous.due,previous.g,now);
    }
  }
  return first(db,`UPDATE deliveries SET claim=?,lease=?,state='leased'
    WHERE id=(WITH ready AS NOT MATERIALIZED (
      SELECT d.id,d.g,d.due,d.state,d.lease FROM deliveries d
      WHERE d.bot=? AND d.mode=?
      AND ${inSequence} AND ${freeGroup('d')}
      ${hasLedger?'AND NOT '+coolingDown('d'):''}
    )
    SELECT id FROM (${heads.join(' UNION ALL ')})
    ORDER BY due,(g<=?),g,id LIMIT 1) RETURNING *`,
    token(),now+grace,bot,mode,now,...(hasLedger?[now]:[]),
    ...params,previous?.g??'');
}

export async function drain(env,limit=6,recovery={}){
  const k=config(env);
  const count=await drainMode(env,k.mode,limit,recovery);
  // Hộp chờ tách theo chế độ. Không chuyển tin preview thành tin gửi thật.
  if(count===limit||k.mode==='mock'||!k.identity||!env.BOT_TOKEN||env.CONFIRMED_BOT!==k.bot||
     !k.confirmedChats.length||env.DELIVERY!=null&&env.DELIVERY!=='authorized')return count;
  return count+await drainMode(env,k.live?'preview':'authorized',limit-count,recovery.other??={});
}
async function drainMode(env,mode,limit,recovery){
  const db=env.BOT_DB,{bot}=config(env);
  let now=clock(env),processed=0,previous=null;
  // Chỉ dùng lại dấu đã quét hết trong chính lượt đánh thức hiện tại.
  // Các quyền, hạn và phần đủ điều kiện vẫn được kiểm lại trước mỗi lần gửi.
  let hasLedger=mode!=='preview';
  if(!recovery.expired){
    // Khi còn sending, chặn cả nhóm dù lease vừa hết hoặc lượt này chưa tới lô đó.
    // Hạn thật ghi sau khi nhận việc luôn thắng dự phòng, kể cả khi đã hết.
    const recover=()=>run(db,`UPDATE deliveries SET state='unknown',reason='confirmation',claim=NULL,updated=?,
      due=${hasLedger?`CASE WHEN attempts>0 AND lease>0 AND NOT EXISTS (
        SELECT 1 FROM telegram_cooldowns q WHERE q.bot=deliveries.bot AND q.g=deliveries.g
          AND q.mode=deliveries.mode AND q.until_at>deliveries.updated)
        THEN lease+? ELSE 0 END`:'0'}
      WHERE id IN (SELECT id FROM deliveries WHERE bot=? AND mode=? AND state='sending' AND lease<=? LIMIT 20)`,
      now,...(hasLedger?[uncertainDelay(env)]:[]),bot,mode,now);
    let expired;
    try{expired=await recover()}catch(error){
      if(mode!=='mock'||!missingLedger(error))throw error;
      hasLedger=false;
      expired=await recover();
    }
    recovery.expired=expired.meta?.changes<20;
  }
  // Kỳ bị kẹt từ bản cũ chỉ được đưa về chờ đối chiếu.
  if(!recovery.interrupted){
    const interrupted=await run(db,`UPDATE deliveries SET state='review',reason='interrupted',attempts=attempts+1,updated=?
    WHERE id IN (SELECT d.id FROM deliveries d WHERE d.bot=? AND d.mode=? AND d.schedule='calendar' AND d.part>1
      AND d.state IN ('pending','retry') AND EXISTS (SELECT 1 FROM deliveries p WHERE ${samePeriod}
        AND p.part<d.part AND p.state='cancelled') LIMIT 50)`,now,bot,mode);
    recovery.interrupted=interrupted.meta?.changes<50;
  }
  // Chỉ dùng vị trí của lô trước để chọn giữa các việc cùng hạn.
  let remember=true;
  try{
    previous=await first(db,'SELECT g,due FROM delivery_turns WHERE bot=? AND mode=?',bot,mode);
  }catch(error){
    if(mode!=='mock'||!/no such table: (?:main\.)?delivery_turns\b/i.test(error.message))throw error;
    remember=false;
  }
  for(let i=0;i<limit;i++){
    now=clock(env);
    const take=()=>claim(db,bot,mode,now,previous,hasLedger);
    let row;
    try{row=await take()}catch(error){
      // Chỉ hỗ trợ phục hồi DB trước 0014 khi dùng hộp giả.
      if(mode!=='mock'||!missingLedger(error))throw error;
      hasLedger=false;
      row=await take();
    }
    if(!row)break;
    previous={g:row.g,due:row.due};
    processed++;
    await deliver(env,row,hasLedger);
  }
  if(remember&&processed>0&&processed===limit){
    await run(db,`INSERT INTO delivery_turns(bot,mode,g,due) VALUES(?,?,?,?)
      ON CONFLICT(bot,mode) DO UPDATE SET g=excluded.g,due=excluded.due
      WHERE delivery_turns.g<>excluded.g OR delivery_turns.due<>excluded.due`,
      bot,mode,previous.g,previous.due);
  }
  return processed;
}

const labels={review:'chờ duyệt',retry:'đợi thử lại',unknown:'chưa rõ',blocked:'cần sửa',pending:'đang chờ',
  leased:'đã nhận việc',sending:'đang gửi',sent:'đã gửi',cancelled:'đã hủy',preview:'đã xem trước'};
const reasons={changed:'thiếu phần hoặc nội dung đã đổi, kiểm lại cả kỳ',reviewer:'quyền xác nhận đã thay đổi, cần quản trị xác nhận lại',quiet:'giờ im lặng',interrupted:'phần trước bị hủy, kiểm tra cả kỳ',late:'quá hạn bắt đầu',admin:'quản trị hủy',
  schedule:'đã đổi lịch',policy:'đã đổi chính sách',revoked:'quyền hoặc lịch đã đổi',target:'kiểm tra đích',offline:'chưa truyền',
  quota:'đợi hạn mức',confirmation:'đối chiếu tin đã nhận',manual:'quản trị xác nhận',approved:'đã duyệt'};
const timeLabel=(c,at)=>c.s?.timezone?scheduleTime(c.s,at):new Date(at).toISOString()+' UTC';
const detail=(c,d)=>(d.reason?' · '+(reasons[d.reason]??(d.reason.startsWith('telegram-')?'Telegram từ chối '+d.reason.slice(9):'')):'')+
  (['pending','retry'].includes(d.state)&&d.due?' · xét từ '+timeLabel(c,d.due):'');
const summary=(c,d)=>'#'+d.id+' · '+d.kind+' · '+d.part+'/'+d.total+' · '+labels[d.state]+(d.message_id?' · tin '+d.message_id:'')+detail(c,d);
const uncertainNotice=(c,until)=>'Chưa ghi được kết quả truyền. Nhóm tạm chờ đến '+timeLabel(c,until)+' · '+new Date(until).toISOString()+' UTC'+
  ' theo mốc dự phòng. Kiểm tra tin đã nhận trong chủ đề gốc qua /delivery. Nếu Telegram yêu cầu lâu hơn, cần dừng phát.';
export async function progress(c){
  const {bot,mode}=config(c.env);
  const rows=await all(c.db,`WITH parts AS (
    SELECT d.id,d.kind,d.part,d.total,d.state,d.message_id,d.reason,d.due,
      (SELECT COUNT(*) FROM deliveries p WHERE ${samePeriod} AND p.state='sent') confirmed
    FROM deliveries d WHERE d.g=? AND d.topic=? AND d.bot=? AND d.mode=? AND d.schedule='calendar' AND d.total>1
    AND d.state IN ('pending','leased','review','retry','blocked','unknown','sending')
    AND NOT EXISTS (SELECT 1 FROM deliveries p WHERE ${samePeriod} AND p.part<d.part AND p.state NOT IN ('sent','preview','cancelled'))
    ORDER BY d.due,d.id LIMIT 4)
    SELECT parts.*,hold.until_at FROM (
      SELECT MAX(due) until_at FROM deliveries WHERE g=? AND bot=? AND mode=? AND state='unknown' AND due>?
    ) hold LEFT JOIN parts ON 1 WHERE parts.id IS NOT NULL OR hold.until_at IS NOT NULL
    ORDER BY parts.due,parts.id`,c.g,c.topic,bot,mode,c.g,bot,mode,clock(c.env));
  const lines=rows.filter(d=>d.id!=null).map(d=>'Đã xác nhận '+d.confirmed+'/'+d.total+' · tiếp '+summary(c,d)+' · /delivery show '+d.id);
  if(rows[0]?.until_at)lines.unshift(uncertainNotice(c,rows[0].until_at));
  return lines.join('\n');
}
export async function outboxCommand(c){
  const {db,g,user,topic,key,now,role}=c;
  if(role!=='admin')return denied();
  const [,op,id,arg,stamp]=c.text.trim().split(/\s+/);
  const {bot,mode}=config(c.env);
  const mismatch=()=>reply('Chế độ đã thay đổi. Giữ nguyên kỳ để đối chiếu. Mở /delivery trong chế độ gốc.');
  if(c.receivedMode&&c.receivedMode!==mode)return mismatch();
  if(!op){
    const rows=await all(db,`SELECT * FROM deliveries WHERE g=? AND topic=? AND bot=? AND mode=?
      ORDER BY CASE WHEN state IN ('unknown','blocked','review') THEN 0 ELSE 1 END,id DESC LIMIT 12`,g,topic,bot,mode);
    return reply(['Các phần tin của chủ đề này',await progress(c),...rows.map(d=>summary(c,d)),
      'Dùng /delivery check để xem điều kiện, /delivery send để xếp tin thử, /recover để xem lỗi lệnh.'].filter(Boolean).join('\n'),
      rows.slice(0,8).map(d=>[button('Xem #'+d.id,'/delivery show '+d.id)]));
  }
  const target=await getTarget(db,g);
  if(op==='check'&&!id){
    const needsTarget=target.topic===null||target.topic!==topic;
    return reply([needsTarget?'Chưa xác nhận chủ đề này làm đích. Xem /settings target here.':'Đúng chủ đề đã xác nhận.',
      deliveryBlock(c.env,target.chat)||'Chế độ giao nhận · '+config(c.env).mode+'.',
      'Đây là đối chiếu cấu hình. /delivery send xếp một tin thử để kiểm tra kết quả tại chủ đề.'].join('\n'));
  }
  if(op==='send'&&!c.callback){
    if(target.topic===null||target.topic!==topic)return reply('Chọn đúng chủ đề bằng /settings target here trước khi gửi thử. Bản nháp vẫn dùng được.');
    const blocked=deliveryBlock(c.env,target.chat);
    if(blocked)return reply(blocked+' Có thể kiểm tra lại bằng /delivery check.');
    const message=reply('Tin thử nội bộ · Momevia. Đối chiếu đúng nhóm và chủ đề trước khi bật lịch.');
    const staged=await once(c,[insertParts(c,message,{schedule:'test',kind:'test',period:key,role,target:target.target_version})],'delivery.test',true);
    if(!staged&&!await first(db,"SELECT 1 FROM deliveries WHERE g=? AND topic=? AND schedule='test' AND period=?",g,topic,key))
      return reply('Đích hoặc quyền đã thay đổi. Mở /delivery check rồi thử lại.');
    return reply('Đã xếp tin thử · '+config(c.env).mode+'. Xem /delivery để đối chiếu kết quả sau khi xử lý.');
  }
  const d=await first(db,'SELECT * FROM deliveries WHERE g=? AND topic=? AND id=?',g,topic,id??'');
  if(!d)return reply('Mở /delivery ngay trong chủ đề cần đối chiếu để chọn phần tin.');
  // Kiểm cả tin cũ không có _trend trước khi đọc nội dung hoặc dựng nút.
  const sameMode=()=>d.bot===bot&&d.mode===mode&&config(c.env).mode===mode;
  if(!sameMode())return mismatch();
  if(['show','approve','retry'].includes(op)&&await roleOf(db,g,d.owner)!==d.role)return reply(expiredMessage);
  const trendGuard=JSON.parse(d.body)._trend;
  if(trendGuard&&['show','approve','retry'].includes(op)){
    if(d.mode!==config(c.env).mode||d.target!=null&&(d.target!==target.target_version||topic!==target.topic)||
       !await validTrendGuard({...c,user:d.owner,role:d.role},trendGuard))return reply(expiredMessage);
    if(op==='show')c.trendGuard=trendGuard;
  }
  if(op==='show'){
    const b=[];
    const staleTarget=d.schedule==='calendar'&&(d.target!==target.target_version||topic!==target.topic);
    if(d.state==='review'&&!staleTarget||['unknown','blocked'].includes(d.state)){
      const proof=await periodProof(db,d,user);
      if(!proof)return reply(summary(c,d)+' · Kỳ thiếu phần hoặc nội dung không khớp. Đối chiếu trước khi duyệt.');
      if(d.state==='review'){
        await run(db,`INSERT OR REPLACE INTO previews(g,key,at,body) VALUES(?,?,?,?)`,
          g,reviewKey(d,user),now,proof.shown);
        b.push(button('Duyệt kỳ này','/delivery approve '+d.id+' '+proof.shown.slice(0,24)));
      }else b.push(button('Xác nhận gửi lại phần này','/delivery retry '+d.id+' yes '+proof.shown.slice(0,24)));
    }
    if(!sameMode())return mismatch();
    return reply([summary(c,d),JSON.parse(d.body).text,
      d.state==='unknown'&&d.due>clock(c.env)?uncertainNotice(c,d.due):'',
      d.state==='unknown'?'Đối chiếu nhóm trước. Nếu đã nhận dùng /delivery received '+id+' mã_tin. Gửi lại có thể tạo bản trùng.':'',
      d.state==='blocked'?'Kiểm tra đích, quyền bot, nội dung, quota rồi thử lại.':'',
      d.state==='review'&&staleTarget?'Kỳ của đích cũ, không thể duyệt. Đối chiếu tại đây trước khi dùng /delivery cancel '+d.id+'.':
      d.state==='review'?'Đọc đủ '+d.total+' phần trước khi duyệt toàn kỳ. Xác nhận trong 5 phút.':''].filter(Boolean).join('\n'),[b].filter(row=>row.length));
  }
  if(!sameMode())return mismatch();
  const same='g=? AND topic=? AND schedule=? AND kind=? AND period=? AND mode=?';
  const binds=[g,topic,d.schedule,d.kind,d.period,d.mode];
  let statement,approval;
  if(op==='cancel'){
    statement=stmt(db,`UPDATE deliveries SET state='cancelled',updated=?,reason='admin' WHERE ${same}
      AND state IN ('review','leased','pending','retry','blocked')`,now,...binds);
  }else if(op==='received'&&d.state==='unknown'&&/^[1-9]\d{0,12}$/.test(arg)&&!c.callback){
    statement=stmt(db,`UPDATE deliveries SET state='sent',message_id=?,updated=?,reason='manual'
      WHERE id=? AND g=? AND topic=? AND mode=? AND state='unknown' AND attempts=?`,Number(arg),now,d.id,g,topic,d.mode,d.attempts);
  }else if(op==='approve'&&d.state==='review'){
    const s=await getSettings(db,g);
    if(quietAt(s,clock(c.env))){
      const [from,to]=s.quiet.split('-');
      return reply('Đang trong giờ im lặng. Giữ kỳ chờ duyệt. '+(from===to?
        'Cấu hình cũ giữ im lặng cả ngày. Xem /settings quiet.':'Mở lại /delivery sau '+to+' theo '+s.timezone+'.'));
    }
    if(d.target!==target.target_version||topic!==target.topic)
      return reply('Đích hoặc chế độ đã thay đổi. Giữ nguyên kỳ để đối chiếu. Xem /calendar.');
    if(await first(db,`SELECT 1 FROM deliveries WHERE ${same} AND
      (state IN ('cancelled','review') AND body='{}' OR state='cancelled' AND coalesce(reason,'') NOT IN ('late','quiet')) LIMIT 1`,...binds))
      return reply('Kỳ thiếu nội dung hoặc có phần đã hủy vĩnh viễn. Không gửi lại. Đối chiếu /ideas và dùng /delivery cancel '+d.id+' để kết thúc phần còn lại.');
    const proof=await periodProof(db,d,user);
    if(!proof||c.callback&&arg!==proof.shown.slice(0,24)||
      !await first(db,'SELECT 1 FROM previews WHERE g=? AND key=? AND body=? AND at>?',
        g,reviewKey(d,user),proof.shown,clock(c.env)-reviewWindow))
      return reply('Nội dung đã đổi hoặc lần xem không còn hiệu lực. Mở /delivery show '+d.id+' để kiểm tra lại.');
    statement=stmt(db,`UPDATE deliveries SET state='pending',due=MAX(due,?),updated=?,reason='approved',approved_by=?,retried_by=NULL
      WHERE ${same} AND (state='review' OR state='cancelled' AND reason IN ('late','quiet'))
      AND ${active} AND ${authorized} AND EXISTS(SELECT 1 FROM deliveries x WHERE x.id=? AND x.mode=? AND x.state='review' AND x.attempts=?)
      AND ${contents}=? AND EXISTS(SELECT 1 FROM previews WHERE g=? AND key=? AND body=? AND at>?)
      AND EXISTS(SELECT 1 FROM members WHERE g=? AND user=? AND role='admin')
      AND NOT EXISTS (SELECT 1 FROM deliveries x WHERE x.g=? AND x.topic=? AND x.schedule=? AND x.kind=? AND x.period=? AND x.mode=?
        AND x.state='cancelled' AND x.reason NOT IN ('late','quiet'))`,now,now,user,...binds,now,d.id,d.mode,d.attempts,
      ...periodArgs(d),proof.raw,g,reviewKey(d,user),proof.shown,clock(c.env)-reviewWindow,g,user,...binds);
    approval=stmt(db,'INSERT OR REPLACE INTO previews(g,key,at,body) SELECT ?,?,?,? WHERE changes()>0',
      g,proof.key,now,proof.digest);
  }else if(op==='retry'&&['unknown','blocked'].includes(d.state)&&arg==='yes'){
    if(d.due>now)return reply(d.state==='unknown'?uncertainNotice(c,d.due):
      'Đợi hết thời gian Telegram yêu cầu rồi mở /delivery show '+id+'.');
    const proof=await periodProof(db,d,user);
    const approved=d.approved_by&&d.approved_by!==user?await periodProof(db,d,d.approved_by):proof;
    if(!proof||stamp!==(c.callback?proof.shown.slice(0,24):String(d.attempts))||
      d.approved_by&&(!approved||approved.raw!==proof.raw||!await first(db,
        "SELECT 1 FROM previews p JOIN members m ON m.g=p.g WHERE p.g=? AND p.key=? AND p.body=? AND m.user=? AND m.role='admin'",
        g,approved.key,approved.digest,d.approved_by)))
      return reply('Nội dung, quyền hoặc lần thử đã đổi. Giữ trạng thái hiện tại, đối chiếu lại bằng /delivery show '+d.id+'.');
    statement=stmt(db,`UPDATE deliveries SET state='pending',due=?,updated=?,reason='manual',retried_by=?
      WHERE id=? AND g=? AND topic=? AND mode=? AND attempts=? AND state=? AND ${authorized} AND ${contents}=?
      AND EXISTS(SELECT 1 FROM members WHERE g=? AND user=? AND role='admin')`,
      now,now,user,d.id,g,topic,d.mode,d.attempts,d.state,...periodArgs(d),proof.raw,g,user);
  }else return reply('Mở /delivery show '+d.id+' để kiểm tra trạng thái mới và xác nhận đúng phần. Không tự thử lại.');
  if(!sameMode())return mismatch();
  await once(c,approval?[statement,approval]:[statement],'delivery.'+op);
  const live=await first(db,'SELECT * FROM deliveries WHERE g=? AND id=?',g,d.id);
  return reply(summary(c,live)+' · Mở /delivery để đối chiếu.');
}
