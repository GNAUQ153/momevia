import {config} from './config.mjs';
import {first,stmt,run} from './store.mjs';
import {getSettings} from './settings.mjs';
import {nextRuns,calendarCommand,calendarText,sync,nextDue,policy,quietAt,getTarget,canOwnSchedule,scheduleBlock,scheduleTime} from './schedule.mjs';
import {outboxCommand,clock,queueParts,exposedParts,progress} from './outbox.mjs';
import {validTrendGuard} from './trend-guard.mjs';
import {groupEnvironment} from './group-connections.mjs';

export {sync};
export {enqueue,drain} from './outbox.mjs';

export async function deliveryCommand(c){
  const cmd=c.text.split(/\s+/)[0];
  if(['/calendar','/pause','/resume'].includes(cmd))return calendarCommand(c);
  if(cmd==='/delivery')return outboxCommand(c);
  return null;
}
export async function deliveryStatus(c){
  const [stateResult,eventResult]=await c.db.batch([
    stmt(c.db,`SELECT state,count(*) n FROM deliveries WHERE g=? AND topic=?
      AND state IN ('unknown','blocked','review','retry') GROUP BY state`,c.g,c.topic),
    stmt(c.db,`SELECT * FROM schedule_events WHERE g=? AND checked>=?
      ORDER BY checked DESC,slot DESC LIMIT 4`,c.g,c.now-86400000)
  ]);
  const states=stateResult.results,events=eventResult.results;
  const labels={unknown:'chưa rõ',blocked:'cần sửa',review:'chờ duyệt',retry:'đợi thử lại'};
  const labelsByReason={quiet:'giờ im lặng',late:'quá cửa sổ bù',empty:'không có nội dung gửi',duplicate:'kỳ đã tồn tại',target:'chưa đủ điều kiện gửi thật'};
  const skipped=events.map(e=>'Bỏ '+scheduleTime(c.s,e.slot)+(e.until_at?' đến trước '+scheduleTime(c.s,e.until_at):'')+
    ' · '+labelsByReason[e.reason]).join('\n');
  return [await calendarText(c),await progress(c),skipped,...states.map(r=>labels[r.state]+' · '+r.n+' · /delivery')].join('\n');
}
async function processSchedule(env,r,build){
  const db=env.BOT_DB,g=r.g,now=clock(env);
  const target=await getTarget(db,g),s=await getSettings(db,g);
  env=await groupEnvironment(env,g,s.connectionRecord);
  const c={db,env,g,user:r.owner,role:'admin',now,s,bot:r.bot,topic:target.topic??0,
    scheduleClaim:r.claim,key:'calendar-'+r.rev+'-'+r.due};
  if(!await canOwnSchedule(db,g,target,env,r.owner)){
    await run(db,`UPDATE schedules SET active=0,scan=0,next_at=NULL,next_scan=NULL,due=NULL,issue='role',lease=0,claim=NULL,changed=?
      WHERE g=? AND claim=? AND lease>?`,now,g,r.claim,clock(env));
    return;
  }
  if(r.target!==target.target_version||r.timezone!==s.timezone||r.scan_minutes!==s.scanMinutes||r.policy!==policy(s)){
    await sync(c);
    return;
  }
  const ready=[],events=[];
  const skip=(at,kind,reason,until=null)=>events.push(stmt(db,`INSERT OR IGNORE INTO schedule_events
    SELECT ?,?,?,?,?,?,? WHERE EXISTS (SELECT 1 FROM schedules WHERE g=? AND claim=? AND lease>? AND rev=?)`,
    g,r.rev,at,kind,reason,now,until,g,r.claim,clock(env),r.rev));
  if(r.scan&&r.next_scan!==null&&r.next_scan<=now&&(!r.stop_scan||r.paused_until<=now)){
    const step=s.scanMinutes*60000;
    await build({...c,key:'scan-'+r.next_scan},'scan');
    r.next_scan=step?r.next_scan+(Math.floor((now-r.next_scan)/step)+1)*step:null;
  }
  if(r.active&&r.next_at!==null&&r.next_at<=now&&r.paused_until<=now&&target.topic!==null){
    const spec=JSON.parse(r.spec);
    // Tối đa một mốc bù trong cửa sổ cho phép. Loại tuần và ngày có thể trùng mốc.
    const start=Math.max(r.next_at,Math.floor(now/60000)*60000-s.catchupMinutes*60000);
    if(start>r.next_at)skip(r.next_at,'range','late',start);
    const slots=nextRuns(spec,s,start-1);
    const blocked=scheduleBlock(env,target.chat,spec);
    for(const slot of slots){
      if(slot.at!==slots[0].at||slot.at>now)continue;
      if(blocked){skip(slot.at,slot.kind,'target');continue}
      if(quietAt(s,slot.at)||quietAt(s,now)){skip(slot.at,slot.kind,'quiet');continue}
      if(!await first(db,`SELECT 1 FROM schedules WHERE g=? AND claim=? AND lease>? AND active=1`,g,r.claim,clock(env)))return;
      const ctx={...c,key:'calendar-'+slot.kind+'-'+slot.at};
      const result=await build(ctx,slot.kind);
      if(result?.text&&await validTrendGuard(ctx,result.trendGuard))ready.push({ctx,result,slot});
      else skip(slot.at,slot.kind,'empty');
    }
    // Mỗi lần chốt đúng một mốc và các loại trùng giờ. Mốc bù khác còn hạn tiếp tục ở lô kế.
    r.next_at=nextRuns(spec,s,slots[0]?.at<=now?slots[0].at:now,1)[0]?.at??null;
  }
  // Dựng xong cả kỳ mới chốt thời hạn nhận việc cho mọi phần trong cùng giao dịch.
  if(clock(env)>=r.lease)return;
  const statements=ready.flatMap(({ctx,result,slot})=>queueParts(ctx,result,{
    schedule:'calendar',kind:slot.kind,period:slot.at,role:'admin',rev:r.rev,
    target:r.target,review:s.approval==='review',guard:r.claim}));
  for(const {ctx,result,slot} of ready){
    if(!result.exposed?.length)continue;
    statements.push(stmt(db,`INSERT OR IGNORE INTO exposure
      SELECT ?,value,?,? FROM json_each(?) WHERE EXISTS
      (SELECT 1 FROM schedules s JOIN deliveries d ON s.g=d.g AND s.rev=d.rev
       WHERE s.g=? AND s.claim=? AND s.lease>? AND d.kind=? AND d.period=? AND d.part=1
       AND d.schedule='calendar' AND d.state IN ('pending','review'))`,
      g,now,ctx.key,JSON.stringify(result.exposed),g,r.claim,clock(env),slot.kind,String(slot.at)));
    statements.push(stmt(db,`INSERT OR IGNORE INTO exposure_parts
      SELECT d.g,?,json_extract(j.value,'$.id'),d.id FROM deliveries d JOIN json_each(?) j
      ON d.part=json_extract(j.value,'$.part') JOIN schedules s ON s.g=d.g AND s.rev=d.rev
      WHERE d.g=? AND d.topic=? AND d.kind=? AND d.period=? AND d.schedule='calendar'
        AND s.claim=? AND s.lease>? AND d.state IN ('pending','review')`,
      ctx.key,JSON.stringify(exposedParts(result)),g,ctx.topic,slot.kind,String(slot.at),r.claim,clock(env)));
  }
  statements.push(...events);
  statements.push(stmt(db,`UPDATE schedules SET next_at=?,next_scan=?,due=?,lease=0,claim=NULL,issue=NULL
    WHERE g=? AND rev=? AND claim=? AND lease>?`,r.next_at,r.next_scan,nextDue(r.next_at,r.next_scan),g,r.rev,r.claim,clock(env)));
  await db.batch(statements);
}
export async function tick(env,build,limit=2){
  const {bot}=config(env),db=env.BOT_DB;
  let processed=0;
  for(let i=0;i<limit;i++){
    const now=clock(env);
    const r=await first(db,`UPDATE schedules SET claim=?,lease=? WHERE g=(
      SELECT g FROM schedules WHERE bot=? AND due<=? AND lease<=? ORDER BY due,g LIMIT 1) RETURNING *`,
      crypto.randomUUID(),now+120000,bot,now,now);
    if(!r)break;
    processed++;
    try{await processSchedule(env,r,build)}
    catch{await run(db,`UPDATE schedules SET issue='build',lease=?,claim=NULL WHERE g=? AND claim=? AND lease>?`,
      clock(env)+60000,r.g,r.claim,clock(env))}
  }
  return processed;
}
