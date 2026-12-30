import {all,first,stmt,once,reply,button,denied} from './store.mjs';
import {config} from './config.mjs';
import {nextRuns,scheduleTime} from './schedule.mjs';
import {getSettings} from './settings.mjs';
import {validTrendGuard,expiredMessage,missingSocialGuard} from './trend-guard.mjs';

const failedFields=`id,user,created,payload,reply IS NOT NULL AS cached,
  CASE WHEN json_valid(reply) THEN json_extract(reply,'$.trendGuard') END AS trendGuard,
  CASE WHEN json_valid(reply) THEN json_extract(reply,'$.deliveryRole') END AS originalRole,
  (SELECT m.role FROM members m WHERE m.g=updates.g AND m.user=updates.user) AS currentRole`;
async function retryBlock(c,row,mode){
  let previous;
  try{previous=JSON.parse(row.payload)?.receivedMode}catch{return 'Không đọc được lệnh. Giữ nguyên và kiểm tra bản sao.'}
  if(previous?previous!==mode:mode==='authorized')return 'Chế độ nhận không khớp. Giữ lệnh lỗi. Khôi phục đúng chế độ gốc để kiểm tra, hoặc tạo lệnh mới.';
  if(row.cached&&(!row.originalRole||row.originalRole!==row.currentRole))
    return 'Không xác nhận được quyền gốc của phản hồi. Giữ lệnh cũ, hãy tạo yêu cầu mới với quyền hiện tại.';
  if(row.cached&&missingSocialGuard(JSON.parse(row.payload)?.text,JSON.parse(row.trendGuard)))return expiredMessage;
  if(row.trendGuard&&!await validTrendGuard({...c,user:row.user,role:row.originalRole,
    topic:JSON.parse(row.payload).topic},JSON.parse(row.trendGuard)))return expiredMessage;
  return '';
}

export async function failedUpdates(c,arg){
  if(c.role!=='admin')return denied();
  const {db,g}=c;
  const mode=config(c.env).mode;
  if(!arg){
    const rows=await all(db,`SELECT ${failedFields} FROM updates WHERE g=? AND state='failed' ORDER BY created DESC LIMIT 10`,g);
    if(!rows.length)return reply('Không có lệnh cần xử lý. Xem tin chờ ở /delivery.');
    const s=await getSettings(db,g),ready=[],blocked=[];
    for(const row of rows){
      const time=scheduleTime(s,row.created),reason=await retryBlock(c,row,mode);
      if(reason)blocked.push('Lệnh #'+row.id+' · '+time+' · '+reason);
      else ready.push([button('Thử lại · '+time,'/recover '+row.id)]);
    }
    return reply(['Lỗi xử lý lệnh. Kiểm tra trước khi thử lại trong cuộc trò chuyện gốc.',...blocked,
      'Xem lỗi từng phần tin ở /delivery.'].join('\n'),ready);
  }
  if(!/^\d+$/.test(arg))return reply('Dùng /recover để chọn một lệnh lỗi.');
  const row=await first(db,`SELECT ${failedFields} FROM updates WHERE g=? AND id=? AND state='failed'`,g,+arg);
  if(!row)return reply('Lệnh không còn ở hàng lỗi. Xem /recover.');
  const reason=await retryBlock(c,row,mode);
  if(reason)return reply(reason);
  const saved=await once(c,[stmt(db,`UPDATE updates SET state='pending',claim=NULL,due=?,attempts=0
    WHERE g=? AND id=? AND state='failed' AND (reply IS NULL OR
      EXISTS(SELECT 1 FROM members m WHERE m.g=updates.g AND m.user=updates.user
        AND m.role=json_extract(updates.reply,'$.deliveryRole')))`,c.now,g,+arg)],'recover',true);
  if(!saved)return reply('Lệnh hoặc quyền đã thay đổi. Mở lại /recover để kiểm tra.');
  return reply('Đã xếp lại lệnh, giữ nguyên người thực hiện và mã chống trùng. Kiểm tra /status.');
}
export function scheduleHint(c,text){
  const m=text.toLowerCase().match(/(\d{1,2})\s*(?:giờ|h|:)\s*(\d{1,2})?.*thứ\s*(hai|ba|tư|năm|sáu|bảy|[2-7])/);
  if(!m)return null;
  const h=+m[1],mins=+(m[2]??0);
  if(h>23||mins>59)return reply('Giờ chưa hợp lệ. Dùng /calendar để sửa mốc, các nháp khác vẫn còn.');
  const weekday=Number(m[3])-1||['hai','ba','tư','năm','sáu','bảy'].indexOf(m[3])+1;
  const options=(h>=1&&h<=12?[h%12,h%12+12]:[h]).map(v=>{
    const time=String(v).padStart(2,'0')+':'+String(mins).padStart(2,'0');
    const [next]=nextRuns({weekly:{days:[weekday],times:[time]}},c.s,c.now,1);
    return next.date+' · /calendar weekly '+time+' '+weekday;
  });
  return reply('Xem trước theo '+c.s.timezone+'. Chọn giờ bằng cách gửi một lệnh bên dưới. Lịch chưa thay đổi.\n'+options.join('\n'));
}
