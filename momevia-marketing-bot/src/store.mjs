export const stmt=(db,sql,...args)=>args.length?db.prepare(sql).bind(...args):db.prepare(sql);
export const first=(db,...args)=>stmt(db,...args).first();
export const all=async(db,...args)=>(await stmt(db,...args).all()).results;
export const run=(db,...args)=>stmt(db,...args).run();
export const button=(text,callback_data)=>({text,callback_data});
export const reply=(text,buttons=[])=>({text,buttons});
export const json=JSON.stringify;
export async function once(c, statements, event,requireWrite=false) {
  // Dấu xử lý và thay đổi nghiệp vụ nằm trong cùng giao dịch.
  const {db,g,key,now}=c;
  try {
    const t=c.env?.CLOCK?.()??Date.now();
    const guard=c.scheduleClaim?stmt(db,`INSERT INTO operations VALUES(?,
      CASE WHEN EXISTS (SELECT 1 FROM schedules s JOIN members m ON s.g=m.g AND s.owner=m.user
        JOIN groups t ON t.g=s.g AND t.target_version=s.target
        WHERE s.g=? AND s.owner=? AND s.claim=? AND s.lease>? AND s.active=1 AND s.paused_until<=?
        AND m.role='admin') THEN ? ELSE NULL END,?)`,g,g,c.user,c.scheduleClaim,t,t,key,now):
      c.claim?stmt(db,`INSERT INTO operations VALUES(?,
      CASE WHEN EXISTS (SELECT 1 FROM updates WHERE g=? AND user=? AND claim=? AND state='working' AND due>?)
      AND (?='start' OR EXISTS (SELECT 1 FROM members WHERE g=? AND user=? AND role=?)) THEN ? ELSE NULL END,?)`,
      g,g,c.user,c.claim,c.env?.CLOCK?.()??Date.now(),event,g,c.user,c.role??'',key,now):
      stmt(db,'INSERT INTO operations VALUES(?,?,?)',g,key,now);
    const results=await db.batch([guard, ...statements,
      stmt(db,'INSERT INTO audit VALUES(?,?,?)',g,now,event)]);
    return !requireWrite||results[1].meta.changes>0;
  } catch(e) {
    if(await first(db,'SELECT 1 FROM operations WHERE g=? AND key=?',g,key)) return false;
    throw e;
  }
}
export const roleOf=async(db,g,user)=>(await first(db,'SELECT role FROM members WHERE g=? AND user=?',g,user))?.role;
export const denied=()=>reply('Bạn chưa có quyền cho thao tác này. Có thể xem bằng /help hoặc nhờ quản trị cấp quyền.');
