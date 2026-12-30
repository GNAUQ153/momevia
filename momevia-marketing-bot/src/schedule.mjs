import {first,stmt,once,reply,denied,button,json} from './store.mjs';
import {getSettings} from './settings.mjs';
import {config,privateRole} from './config.mjs';
import {clipText} from './text.mjs';
import {trendSchedule} from './trend-store.mjs';

const day=86400000, minute=60000, infinity=8640000000000000;
const initial={
  daily:{times:['08:00','16:00'],days:[1,2,3,4,5,6,7]},
  weekly:{times:['08:30'],days:[1]},once:null
};
const validTime=t=>/^([01]\d|2[0-3]):[0-5]\d$/.test(t);
const validDate=d=>/^\d{4}-\d\d-\d\d$/.test(d) && Number.isFinite(Date.parse(d)) && new Date(d).toISOString().startsWith(d);
const localClock=timezone=>{
  const fmt=new Intl.DateTimeFormat('en-CA',{timeZone:timezone,year:'numeric',month:'2-digit',day:'2-digit',
    hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  return at=>{
    const v=Object.fromEntries(fmt.formatToParts(at).map(p=>[p.type,p.value]));
    return v.year+'-'+v.month+'-'+v.day+'T'+v.hour+':'+v.minute;
  };
};
export const scheduleTime=(s,at)=>localClock(s.timezone)(at).replace('T',' ')+' ('+s.timezone+')';

export function deliveryBlock(env,chat){
  const k=config(env);
  if(env.DELIVERY!=='authorized')return '';
  if(!k.live)return 'Chưa thể gửi thật. Kiểm tra danh tính bot, BOT_TOKEN và CONFIRMED_BOT.';
  if(!k.confirmedChats.includes(String(chat)))return 'Chưa thể gửi thật. Chat này chưa có trong CONFIRMED_CHATS.';
  return '';
}

// Lịch đã bật trong môi trường thử không tự trở thành lịch phát thật.
export function scheduleBlock(env,chat,spec){
  return deliveryBlock(env,chat)||(config(env).live&&spec.deliveryMode!=='authorized'?
    'Chưa xác nhận lịch ở chế độ gửi thật. Kiểm /calendar và bật lại bằng /calendar send on ở đúng đích.':'');
}

export async function canOwnSchedule(db,g,target,env,user){
  if(!target.chat.startsWith('-')&&privateRole(config(env),user)!=='admin')return false;
  return !!await first(db,"SELECT 1 FROM members WHERE g=? AND user=? AND role='admin'",g,user);
}

// Đổi giờ tường sang UTC. Đối chiếu hai phía ngày đổi giờ rồi kiểm lại ngày và giờ.
// Giờ không tồn tại bị bỏ qua. Với giờ lặp chỉ nhận lần đầu.
function toUTC(local,date,time){
  const wall=date+'T'+time,stamp=Date.parse(wall+'Z');
  let best=null;
  const offsets=new Set();
  for(const t of [stamp-day,stamp+day]) offsets.add(Date.parse(local(t)+'Z')-t);
  for(const off of offsets){
    const at=stamp-off;
    if(local(at)===wall && (best===null || at<best))best=at;
  }
  return best;
}
export function quietAt(s,at){
  if(!s.quiet)return false;
  const t=localClock(s.timezone)(at).slice(11),[from,to]=s.quiet.split('-');
  return from<to?t>=from&&t<to:t>=from||t<to;
}
export function nextRuns(spec,s,after,count=3){
  const local=localClock(s.timezone),start=Date.parse(local(after).slice(0,10)),slots=[];
  function push(kind,date,time){
    const at=toUTC(local,date,time);
    if(at!==null&&at>after)slots.push({at,kind,date,time});
  }
  for(let i=0;i<=29&&slots.length<count;i++){
    const d=new Date(start+i*day),weekday=d.getUTCDay()||7,date=d.toISOString().slice(0,10);
    if(!spec.daily&&!spec.weekly)break;
    const kinds=new Map();
    for(const kind of ['daily','weekly']){
      const rule=spec[kind];
      if(!rule?.days.includes(weekday))continue;
      for(const time of rule.times){
        if(s.mergeWeekly&&kinds.has(time))kinds.set(time,'both');
        else if(!s.mergeWeekly)push(kind,date,time);
        else kinds.set(time,kind);
      }
    }
    for(const [time,kind] of kinds)push(kind,date,time);
  }
  if(spec.once)push('once',spec.once.date,spec.once.time);
  return slots.sort((a,b)=>a.at-b.at).slice(0,count);
}

export const loadSchedule=(db,g)=>first(db,'SELECT * FROM schedules WHERE g=?',g);
export const getTarget=(db,g)=>first(db,'SELECT * FROM groups WHERE g=?',g);
export const policy=s=>json([s.quiet,s.approval,s.catchupMinutes,s.mergeWeekly]);
export const nextDue=(a,b)=>a===null?b:b===null?a:Math.min(a,b);
export const blank=(c,target)=>({owner:c.user,spec:json(initial),target:target.target_version,rev:0,
  active:0,scan:0,paused_until:0,stop_scan:0,action:null});
const changes=(r,t,s)=>r.timezone!==s.timezone||r.scan_minutes!==s.scanMinutes||
  r.target!==t.target_version||r.policy!==policy(s);
export const sendChanges=(previous,r,t,s)=>previous.target!==t.target_version||previous.timezone!==s.timezone||
  previous.policy!==policy(s)||previous.spec!==r.spec||previous.active!==r.active||
  (previous.active||r.active)&&(previous.owner!==r.owner||previous.paused_until!==r.paused_until);

export async function scheduleStatements(c,r,t,s,manual,previous){
  const {g,db,now,key}=c;
  const changeSend=sendChanges(previous,r,t,s);
  const start=Math.max(now,r.paused_until-1);
  const next=previous.action&&!changeSend?r.next_at:
    r.active&&start<infinity-1?nextRuns(JSON.parse(r.spec),s,start,1)[0]?.at??null:null;
  const scanPause=r.stop_scan?r.paused_until:0;
  const previousScanPause=previous.stop_scan?previous.paused_until:0;
  // Bỏ mốc quét do hạn tạm dừng đẩy lùi khi quản trị rút ngắn hoặc kết thúc kỳ dừng.
  const resetScan=previousScanPause>now&&scanPause<previousScanPause&&previous.next_scan===previousScanPause;
  const keepScanTime=!resetScan&&r.scan_minutes===s.scanMinutes&&r.next_scan!=null;
  const scan=r.scan&&s.scanMinutes&&scanPause!==infinity
    ? Math.max(keepScanTime?r.next_scan:now+s.scanMinutes*minute,scanPause):null;
  const statements=[stmt(db,`INSERT INTO schedules
    (g,bot,owner,rev,target,spec,timezone,scan_minutes,policy,active,scan,paused_until,stop_scan,next_at,next_scan,due,changed,action)
    SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,? WHERE EXISTS
    (SELECT 1 FROM groups WHERE g=? AND target_version=?) AND EXISTS
    (SELECT 1 FROM members WHERE g=? AND user=? AND role='admin')
    ON CONFLICT(g) DO UPDATE SET owner=excluded.owner,rev=excluded.rev,target=excluded.target,
    spec=excluded.spec,timezone=excluded.timezone,scan_minutes=excluded.scan_minutes,policy=excluded.policy,
    active=excluded.active,scan=excluded.scan,paused_until=excluded.paused_until,stop_scan=excluded.stop_scan,
    next_at=excluded.next_at,next_scan=excluded.next_scan,due=excluded.due,lease=0,claim=NULL,issue=NULL,
    changed=excluded.changed,action=excluded.action WHERE schedules.rev=? AND schedules.action IS ?
      AND schedules.next_at IS ? AND schedules.next_scan IS ? AND schedules.active=? AND schedules.scan=?`,
    g,t.bot,r.owner,r.rev+Number(changeSend||!previous.action),t.target_version,r.spec,s.timezone,s.scanMinutes,policy(s),r.active,r.scan,
    r.paused_until,r.stop_scan,next,scan,nextDue(next,scan),now,key,g,t.target_version,g,c.user,r.rev,
    previous.action,previous.next_at??null,previous.next_scan??null,previous.active,previous.scan)];
  if(changeSend)statements.push(stmt(db,`UPDATE deliveries SET state='cancelled',reason='schedule',updated=?
      WHERE g=? AND schedule='calendar' AND rev<=? AND state IN ('pending','review','retry','leased')
      AND EXISTS(SELECT 1 FROM schedules WHERE g=? AND action=?)`,now,g,r.rev,g,key));
  const field=manual&&c.text.match(/^\/calendar\s+(daily|weekly|once)\s/);
  if(field)statements.push(stmt(db,`DELETE FROM schedule_drafts WHERE g=? AND user=?
    AND spec LIKE ? AND EXISTS(SELECT 1 FROM schedules WHERE g=? AND action=?)`,
    g,c.user,'/calendar '+field[1]+'%',g,key));
  statements.push(...await trendSchedule(c,s));
  return statements;
}
async function persist(c,r,t,s,manual=true,previous=r){
  const {db,g,key}=c;
  const statements=await scheduleStatements(c,r,t,s,manual,previous);
  if(manual)await once(c,statements,'schedule.change');
  else await db.batch(statements);
  return (await loadSchedule(db,g))?.action===key;
}
export async function sync(c){
  const r=await loadSchedule(c.db,c.g);
  if(!r)return;
  const t=await getTarget(c.db,c.g),s=await getSettings(c.db,c.g);
  if(!changes(r,t,s))return;
  await persist({...c,key:'sync-'+c.key},{...r,active:t.target_version===r.target?r.active:0},t,s,false,r);
}
const titles={daily:'ngày',weekly:'tuần',both:'ngày và tuần',once:'một lần'};
function calendarSlots(spec,s,after){
  return nextRuns(spec,s,after).map(x=>x.date+' '+x.time+' · '+titles[x.kind]+(quietAt(s,x.at)?' (giờ im lặng, bỏ qua)':''));
}
export async function scheduleImpact(db,g,onlyPending=false){
  const {parts,periods}=await first(db,`SELECT count(*) parts,count(DISTINCT json_array(topic,kind,period)) periods FROM deliveries
    WHERE g=? AND schedule='calendar' AND state IN ('pending','review','retry','leased')`,g);
  if(onlyPending&&!parts)return '';
  return parts?periods+' kỳ có phần đang chờ ('+parts+' phần tin chưa gửi).':'Không có phần tin theo lịch đang chờ.';
}
export async function calendarText(c){
  const {db,g,s,now}=c;
  const target=await first(db,`SELECT t.topic,t.target_version,t.chat,s.* FROM groups t
    LEFT JOIN schedules s ON s.g=t.g WHERE t.g=?`,g);
  const row=target.spec==null?blank(c,target):target,spec=JSON.parse(row.spec);
  const active=row.active&&row.target===target.target_version;
  const pause=row.paused_until>now?(row.paused_until===infinity?'tạm dừng':'dừng đến '+scheduleTime(s,row.paused_until)):'';
  const blocked=scheduleBlock(c.env,target.chat,spec);
  const send=active?(blocked?'Đã bật lịch. '+blocked:s.approval==='review'?'Đã bật gửi · lịch tạo bản chờ duyệt':'Đã bật gửi · lịch tự gửi theo chế độ '+config(c.env).mode):
    row.active?'Chưa bật gửi ở đích mới. Cần xác nhận và bật lại lúc sẵn sàng.':'Chưa bật gửi · các mốc bên dưới để tham khảo.';
  const scan=row.scan&&s.scanMinutes?'Quét nền mỗi '+s.scanMinutes+' phút'+(pause&&row.stop_scan?' · '+pause:''):
    row.scan?'Quét nền chưa chạy vì scanMinutes = 0. Có thể quét một lượt bằng /trends refresh.':'Quét nền tắt. Có thể quét một lượt bằng /trends refresh.';
  const owner=target.spec!=null&&c.role==='admin'?(row.owner===c.user?'Bạn đang phụ trách lịch.':
    'Lịch do quản trị khác phụ trách. Dùng /calendar owner here để nhận phụ trách.'):'';
  const after=row.paused_until<infinity?Math.max(now,row.paused_until-1):now;
  const list=calendarSlots(spec,s,after),[quietFrom,quietTo]=(s.quiet||'').split('-');
  const issue=row.issue==='role'?'Lịch đã ngừng vì người phụ trách mất quyền. Nhờ quản trị hiện tại nhận phụ trách và bật lại khi sẵn sàng.':
    row.issue?'Lỗi dựng lịch. Kiểm tra cài đặt và /delivery.':'';
  return [send,pause?'Phát '+pause:'',scan,owner,issue,
    target.topic===null?'Chưa chọn đích lịch.':target.topic?'Đích lịch · chủ đề '+target.topic:'Đích lịch · cuộc trò chuyện chung.',
    'Múi giờ lịch · '+s.timezone,
    s.quiet&&quietFrom===quietTo?'Giờ im lặng cả ngày theo cấu hình cũ. Sửa /settings quiet để thay đổi.':'',
    row.next_scan!=null?'Lượt quét kế · '+scheduleTime(s,row.next_scan):'',
    ...(list.length?list:['Không có mốc sắp tới.'])].filter(Boolean).join('\n');
}
const syntax='Ví dụ /calendar daily 08:17,16:00 1,3,5 hoặc /calendar weekly 08:30 1 (1 là thứ Hai). Một lần dùng /calendar once 2027-01-01 08:17. Tắt riêng bằng /calendar daily off.';
export function parseRule(type,parts,s,now){
  const [a,b]=parts;
  if(a==='off'&&parts.length===1)return null;
  if(parts.length>2)return;
  if(type==='once'){
    if(validDate(a)&&validTime(b)&&toUTC(localClock(s.timezone),a,b)>now)return {date:a,time:b};
    return;
  }
  const times=[...new Set(a?.split(','))].sort();
  const days=[...new Set((b??(type==='daily'?'1,2,3,4,5,6,7':'1')).split(',').map(Number))].sort((a,b)=>a-b);
  if(times.length&&times.length<=12&&times.every(validTime)&&days.every(n=>Number.isInteger(n)&&n>=1&&n<=7))return {times,days};
}
const sameRule=(left,right)=>left?.days&&right?.days?
  json(left.times)===json(right.times)&&json([...left.days].sort((a,b)=>a-b))===json(right.days):json(left)===json(right);
export async function calendarCommand(c){
  const {db,g,user,now,s}=c;
  const [cmd,op,...args]=c.text.trim().split(/\s+/);
  const target=await getTarget(db,g),previous=await loadSchedule(db,g)??blank(c,target),row={...previous};
  const spec=JSON.parse(row.spec);
  const draft=await first(db,'SELECT * FROM schedule_drafts WHERE g=? AND user=?',g,user);
  if(cmd==='/calendar'&&!op)return reply([await calendarText(c),syntax,
    '/calendar send on|off đổi riêng lịch phát. /calendar scan on|off đổi riêng quét nền. /calendar on bật cả hai, /calendar off tắt cả hai.',
    'Xem trước giờ và các phần chịu tác động bằng /calendar preview daily 08:17. Dùng /pause hoặc /pause all để tạm dừng.',
    draft?'Nháp riêng · '+draft.spec+' · nhập lại mốc để sửa hoặc /calendar discard.':''].filter(Boolean).join('\n'),
    [[button('Xem hàng chờ','/delivery'),button('Thiết lập','/settings')]]);
  if(c.role!=='admin')return denied();
  if(c.callback)return reply('Để thay đổi lịch hãy gửi lệnh mới từ /calendar.');
  if(target.target_version!==row.target)row.active=0;
  let notice='';
  if(cmd==='/calendar'&&op==='preview'){
    const [type,...rule]=args;
    const value=['daily','weekly','once'].includes(type)?parseRule(type,rule,s,now):undefined;
    if(value===undefined)return reply(syntax);
    const same=sameRule(spec[type],value);
    spec[type]=value;
    return reply(['Xem trước · '+s.timezone,...calendarSlots(spec,s,now),
      same?'Mốc này giữ nguyên.':`Áp dụng mốc này sẽ hủy các phần chưa gửi của lịch cũ. ${await scheduleImpact(db,g)}`,
      'Nếu chọn thay đổi, gửi /calendar '+args.join(' ')+'.'].join('\n'));
  }
  if(cmd==='/pause'){
    const all=op==='all',date=all?args[0]:op;
    const until=date?(validDate(date)?toUTC(localClock(s.timezone),date,'00:00'):null):infinity;
    if(!(until>now)||args.length>(all?1:0))return reply('Dùng /pause, /pause all hoặc /pause all YYYY-MM-DD với ngày tương lai.');
    row.paused_until=until;row.stop_scan=+all;
  }else if(cmd==='/resume'){
    if(op)return reply('Dùng /resume để tiếp tục lịch đã bật.');
    if(row.paused_until<=now)return reply('Lịch không tạm dừng.\n'+await calendarText(c));
    const blocked=row.active&&deliveryBlock(c.env,target.chat);
    if(blocked){
      notice=blocked+' Lịch phát vẫn tạm dừng.';
      if(!row.stop_scan||!row.scan||!s.scanMinutes)return reply(notice);
    }else row.paused_until=0;
    row.stop_scan=0;
  }else if(op==='owner'&&args.length===1&&args[0]==='here'){
    if(!previous.action)return reply('Chưa có lịch để nhận phụ trách. Dùng /calendar scan hoặc /calendar send on khi sẵn sàng.');
    if(row.owner!==user&&!await canOwnSchedule(db,g,target,c.env,row.owner)){
      row.active=0;row.scan=0;
    }
    row.owner=user;
  }else if((['on','off'].includes(op)&&!args.length)||(op==='send'&&args.length===1&&['on','off'].includes(args[0]))){
    const on=(op==='send'?args[0]:op)==='on';
    if(on){
      if(target.topic===null||c.topic!==target.topic)return reply('Chọn /settings target here tại đúng đích rồi bật lịch phát ở đó. Có thể bật quét nền riêng bằng /calendar scan.');
      const blocked=deliveryBlock(c.env,target.chat);
      if(blocked)return reply(blocked+' Có thể lưu mốc và bật quét nền riêng bằng /calendar scan.');
      spec.deliveryMode=config(c.env).mode;
      row.spec=json(spec);
      if(!row.active||!await canOwnSchedule(db,g,target,c.env,row.owner))row.owner=user;
    }
    row.active=+on;
    if(op!=='send')row.scan=+on;
  }else if(op==='scan'&&(!args.length||args.length===1&&['on','off'].includes(args[0]))){
    if(args[0]!=='off'&&!await canOwnSchedule(db,g,target,c.env,row.owner))
      return reply('Người phụ trách lịch mất quyền. Dùng /calendar owner here để nhận phụ trách, rồi chọn lại chế độ quét.');
    row.scan=+(args[0]!=='off');
  }else if(op==='discard'){
    await once(c,[stmt(db,'DELETE FROM schedule_drafts WHERE g=? AND user=?',g,user)],'schedule.discard');
    return reply('Đã bỏ nháp lịch riêng. Lịch nhóm giữ nguyên.');
  }else if(['daily','weekly','once'].includes(op)){
    const value=parseRule(op,args,s,now);
    if(value===undefined){
      await once(c,[stmt(db,`INSERT INTO schedule_drafts VALUES(?,?,?,?)
        ON CONFLICT(g,user) DO UPDATE SET spec=excluded.spec,base=excluded.base`,g,user,clipText(c.text,256),json(spec[op]))],'schedule.draft');
      return reply('Đã lưu nháp giờ chưa hợp lệ. Lịch đang chạy giữ nguyên. '+syntax);
    }
    if(draft?.spec.split(/\s+/)[1]===op&&draft.base!==json(spec[op]))
      return reply('Mốc nhóm đã thay đổi thành '+json(spec[op])+'. Nháp của bạn còn ở /calendar. Dùng /calendar discard rồi chọn lại.');
    if(!sameRule(spec[op],value)){spec[op]=value;row.spec=json(spec)}
  }else return reply(syntax);
  const clearDraft=draft&&['daily','weekly','once'].includes(op)&&draft.spec.split(/\s+/)[1]===op;
  const unchanged=(!previous.action||!changes(previous,target,s))&&
    ['owner','spec','active','scan','paused_until','stop_scan'].every(f=>row[f]===previous[f]);
  if(unchanged){
    if(clearDraft)await once(c,[stmt(db,'DELETE FROM schedule_drafts WHERE g=? AND user=? AND spec=? AND base=?',g,user,draft.spec,draft.base)],'schedule.discard');
    return reply('Lịch giữ nguyên.\n'+await calendarText(c));
  }
  const impact=previous.action&&sendChanges(previous,row,target,s)?await scheduleImpact(db,g):null;
  if(!await persist(c,row,target,s,true,previous))return reply('Lịch đã thay đổi hoặc quyền không còn. Mở lại /calendar trước khi chọn.');
  return reply([notice,impact?'Đã đổi lịch. Phần tin đang chờ trước khi đổi · '+impact:'',await calendarText(c)].filter(Boolean).join('\n'));
}
