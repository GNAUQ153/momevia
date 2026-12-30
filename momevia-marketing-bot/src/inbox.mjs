import {config,privateRole} from './config.mjs';
import {first,run,roleOf} from './store.mjs';
import {dispatch} from './telegram.mjs';
import {groupEnvironment} from './group-connections.mjs';
import {validTrendGuard,missingSocialGuard} from './trend-guard.mjs';

const leaseMs=120000;
const attemptLimit=4;
const clock=env=>env.CLOCK?.()??Date.now();

// Duyệt khóa của những nhóm có việc, không nạp nội dung của cả hàng đợi.
// Mỗi nhóm chỉ tranh lượt bằng việc đang giữ hoặc ID đầu, kể cả khi đầu đang đợi thử lại.
const active="state IN ('working','pending')";
const head=`WITH RECURSIVE targets(g) AS (
  SELECT (SELECT g FROM updates INDEXED BY updates_pending_head
    WHERE bot=? AND ${active} ORDER BY g LIMIT 1)
  WHERE EXISTS (SELECT 1 FROM updates INDEXED BY updates_due WHERE bot=? AND ${active} AND due<=?)
  UNION ALL
  SELECT (SELECT g FROM updates INDEXED BY updates_pending_head
    WHERE bot=? AND ${active} AND g>t.g ORDER BY g LIMIT 1)
    FROM targets t WHERE t.g IS NOT NULL
), heads AS MATERIALIZED (
  SELECT coalesce(
    (SELECT rowid FROM updates WHERE bot=? AND g=t.g AND ${active} AND state='working' ORDER BY id LIMIT 1),
    (SELECT rowid FROM updates WHERE bot=? AND g=t.g AND ${active} AND state='pending' ORDER BY id LIMIT 1)
  ) rid FROM targets t WHERE t.g IS NOT NULL
)
SELECT u.rowid FROM heads h CROSS JOIN updates u ON u.rowid=h.rid WHERE u.due<=?
  AND NOT EXISTS (SELECT 1 FROM updates o WHERE o.g=u.g AND o.bot=u.bot AND o.state='working' AND o.id<>u.id AND o.due>?)
  ORDER BY u.due,(u.g<=?),u.g,u.id LIMIT 1`;
const oldHead=`SELECT u.rowid FROM updates u INDEXED BY updates_due
  WHERE u.bot=? AND u.state IN ('working','pending') AND u.due<=?
    AND NOT EXISTS(SELECT 1 FROM updates o WHERE o.g=u.g AND o.bot=u.bot AND o.state IN ('working','pending')
      AND (o.state='working' AND o.id!=u.id OR o.id<u.id AND u.state='pending'))
  ORDER BY u.due,(u.g<=?),u.g,u.id LIMIT 1`;

async function take(db,bot,now,claim,turn){
  const pick=legacy=>first(db,`UPDATE updates SET
    state=CASE WHEN attempts>=? THEN 'failed' ELSE 'working' END,
    claim=CASE WHEN attempts>=? THEN NULL ELSE ? END,
    due=?,attempts=attempts+(attempts<?)
    WHERE rowid=(${legacy?oldHead:head})
    RETURNING id,g,user,state,attempts,due,payload,reply`,
    attemptLimit,attemptLimit,claim,now+leaseMs,attemptLimit,
    ...(legacy?[bot,now]:[bot,bot,now,bot,bot,bot,now,now]),turn.g??'');
  if(turn.legacy)return pick(true);
  try{return await pick(false)}
  catch(error){
    if(!/no such index: (?:main\.)?updates_pending_head\b/i.test(error.message))throw error;
    turn.legacy=true;
    return pick(true);
  }
}

const sameRole='EXISTS (SELECT 1 FROM members m WHERE m.g=updates.g AND m.user=updates.user AND m.role=?)';
const hold=c=>run(c.db,`UPDATE updates SET state='failed',claim=NULL WHERE bot=? AND id=?
    AND state='working' AND claim=? AND due>?`,c.bot,c.updateId,c.claim,clock(c.env));

export async function consume(env,extension,queue,limit=3,turn={},canStart=()=>true) {
  const db=env.BOT_DB,{bot}=config(env);
  let processed=0;
  for(let i=0;i<limit&&canStart();i++){
    const now=clock(env),claim=crypto.randomUUID();
    const job=await take(db,bot,now,claim,turn);
    if(!job)break;
    processed++;
    turn.g=job.g;
    if(job.state!=='working'||job.due<=clock(env))continue;
    const {id,g,user}=job;
    try {
      const c={...JSON.parse(job.payload),env:await groupEnvironment(env,g),db,bot,g,user,now,key:'u'+id,claim,updateId:id};
      const mode=config(c.env).mode;
      if(c.receivedMode?c.receivedMode!==mode:mode==='authorized'){
        await run(db,"UPDATE updates SET state='failed',claim=NULL WHERE bot=? AND id=? AND claim=? AND due>?",bot,id,claim,now);
        continue;
      }
      // Gắn đúng vai trò khi dựng kết quả. Không thay bằng quyền mới khi xếp lại.
      let result;
      if(job.reply){
        const {deliveryRole,...stored}=JSON.parse(job.reply);
        if(missingSocialGuard(c.text,stored.trendGuard)){await hold(c);continue}
        c.role=deliveryRole;
        result=stored;
      }else result=await dispatch(c,extension);
      if(result){
        if(!c.role||c.priv&&privateRole(config(env),user)!==c.role||!await validTrendGuard(c,result.trendGuard)){
          await hold(c);continue;
        }
        if(!job.reply){
          const current=await first(db,`UPDATE updates SET reply=?
            WHERE bot=? AND id=? AND claim=? AND state='working' AND due>? AND ${sameRole} RETURNING id`,
            JSON.stringify({...result,deliveryRole:c.role}),bot,id,claim,clock(env),c.role);
          if(!current){await hold(c);continue}
        }
        if(await roleOf(db,g,user)!==c.role){await hold(c);continue}
        await queue(c,result);
      }
      const done=await run(db,`UPDATE updates SET state='done',payload=NULL,reply=NULL
        WHERE bot=? AND id=? AND claim=? AND state='working' AND due>?${result?' AND '+sameRole:''}`,
        bot,id,claim,clock(env),...(result?[c.role]:[]));
      if(done.meta?.changes===0)await hold(c);
    } catch {
      const failedAt=clock(env);
      await run(db,`UPDATE updates SET state=CASE WHEN attempts>=? THEN 'failed' ELSE 'pending' END,
        claim=NULL,due=? WHERE bot=? AND id=? AND claim=? AND due>?`,
        attemptLimit,failedAt+5000*job.attempts,bot,id,claim,failedAt);
    }
  }
  return processed;
}
