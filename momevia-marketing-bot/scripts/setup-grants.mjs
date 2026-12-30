import {randomUUID} from 'node:crypto';
import {basePermissions,optionalPermissions,parseGrants,validActor} from '../src/admin-grants.mjs';
import {mask,group,validId,safeText,suggestedGroups,discoverGroup} from './setup-telegram.mjs';

const presets=[
  ['Chỉ theo dõi',[]],
  ['Hồ sơ và nội dung',['content','profile']],
  ['Quản lý nguồn',['content','sources']],
  ['Trả lời và lịch',['content','schedule']],
  ['Quản lý marketing',['content','profile','sources','schedule']],
  ['Quản trị các mục Marketing',[...optionalPermissions]]
];

export function summarizeAccess(permissions){
  const can=name=>permissions.includes(name);
  const topics={profile:'hồ sơ',sources:'nguồn',schedule:'lịch và trả lời Telegram',ai:'AI'};
  const areas=Object.keys(topics).filter(can).map(name=>topics[name]);
  const edit=can('content')?areas:[];
  return [
    'Xem được · '+['tổng quan','giao nhận','lịch sử của mình',...areas].join(', '),
    'Sửa được · '+(edit.join(', ')||(can('content')?'không có. Chọn thêm quyền của mục cần sửa.':'không có. Thiếu content, chỉ xem các mục được cấp.')),
    'Vẫn cần xác nhận · '+(can('content')&&can('schedule')?
      'chế độ gửi Telegram và tóm tắt theo kỳ, đích, lịch phát riêng.':'không thể bật trả lời Telegram.')+
      ' Không cấp vai trò Telegram, quyền máy chủ hoặc tăng ngân sách.'
  ].join('\n');
}

async function permissionsFor(read,log,old){
  presets.forEach(([name,extra],index)=>log((index+1)+'  '+name+' · '+[...basePermissions,...extra].join(', ')));
  log('4–6 có thể mở gửi Telegram và tóm tắt theo kỳ. Chỉ mẫu 6 thêm AI. 7  Tùy chỉnh');
  if(old)log('Hiện có · '+old.permissions.join(', '));
  const pick=await read('Chọn mẫu quyền',v=>/^[1-7]$/.test(v)&&v,old?'keep':null,'giữ nguyên');
  if(pick==='keep')return old.permissions;
  if(pick!=='7')return [...basePermissions,...presets[Number(pick)-1][1]];
  const names=['Nội dung','Hồ sơ','Nguồn','Lịch','AI'];
  log(names.map((label,i)=>(i+1)+' '+label).join(' · '));
  const chosen=await read('Chọn các số cách nhau bằng dấu phẩy, 0 để chỉ theo dõi',v=>
    v==='0'?[]:/^[1-5](?:,\s*[1-5])*$/.test(v)&&[...new Set(v.split(',').map(i=>optionalPermissions[Number(i)-1]))]);
  return [...basePermissions,...chosen];
}

const problems={
  group:['Chưa thấy nhóm','Quản trị Telegram được duyệt','Gửi /start@TenBot ở nhóm rồi kiểm bản xem trước.'],
  role:['Thiếu vai trò quản trị','Chủ nhóm','Kiểm lại vai trò hiện hành. /start không cấp lại quyền đã thu hồi.'],
  topic:['Khác chủ đề','Quản trị Telegram','Kiểm lịch trước khi xác nhận /settings target here đúng nơi, rồi đối chiếu lại liên kết.'],
  worker:['Worker không phản hồi','Người vận hành','Kiểm định danh, D1 và webhook rồi kiểm lại lệnh mới.'],
  grant:['Thiếu liên kết','Người vận hành','Đối chiếu URL quản trị, khóa hai phía và danh sách quyền hiện có, kiểm lại nhóm.'],
  email:['Email chưa xác minh','Admin website','Xác minh email tài khoản rồi mở lại cổng.'],
  mailer:['Không có dịch vụ gửi mã','Người vận hành','Kiểm mailer website trước khi thử lại OTP.']
};

export function operatorGuidance(log){
  log('Tra cứu theo dấu hiệu · chưa kiểm dịch vụ thật · '+new Date().toISOString());
  for(const [code,[reason,owner,next]] of Object.entries(problems))log(code+' · '+reason+'? '+owner+' → '+next);
}

// Các lựa chọn ở đây chỉ tạo phiếu. Không dùng ID nhập tay để xác thực người vận hành.
export async function grantProposal({telegram,origin,grants,read,log,options}){
  const chats=telegram.CONFIRMED_CHATS.split(',');
  const members=telegram.TRUSTED_ADMINS.split(',');
  const actors=[...new Set(grants.map(g=>g.actor))];
  const entries=chats.map(chat=>({chat}));
  for(const item of suggestedGroups(telegram,options?.events??[]))entries.push(item);
  log('Đối chiếu @'+telegram.BOT_USERNAME+' · Worker '+origin+'. Chỉ dùng phiếu đầy đủ của đúng bot đã được duyệt.');
  entries.forEach(({chat,member,topic},i)=>{
    const source=member?'lệnh đã xác minh · quản trị '+mask(member)+' · chủ đề '+(topic||'chung'):'phiếu Telegram';
    const labels=[...new Set(grants.filter(g=>g.chat===chat).map(g=>g.label))];
    log((i+1)+'  '+(labels.join(' / ')||'Nhóm')+' '+mask(chat)+' · '+source);
  });
  const choice=await read('Chọn số nhóm, nhập ID âm để thêm hoặc g để tìm qua Telegram. Dùng + trước số thứ tự để thêm tài khoản khác',async v=>{
    if(v==='g'&&options)return discoverGroup(telegram,read,options);
    if(validId(v,group))return {chat:v};
    if(!/^\+?[1-9]\d*$/.test(v)||!entries[Number(v)-1])return null;
    return {...entries[Number(v)-1],other:v.startsWith('+')};
  },entries.length===1?entries[0]:null,'1');
  const {chat}=choice;
  let actor;
  if(!choice.other&&actors.length===1)actor=actors[0];
  else if(!choice.other&&actors.length){
    actors.forEach((a,i)=>log((i+1)+'  Admin '+mask(a)+' · '+grants.filter(g=>g.actor===a).map(g=>g.label).join(', ')));
    const selection=await read('Chọn số Admin, m để thêm tài khoản',v=>v==='m'?{}:/^[1-9]\d*$/.test(v)&&actors[Number(v)-1]&&{actor:actors[Number(v)-1]});
    actor=selection.actor;
  }
  if(!actor)actor=await read('Mã tài khoản từ hồ sơ Admin website đã xác minh',v=>safeText(v)&&validActor(v)&&v);
  const index=grants.findIndex(g=>g.chat===chat&&g.actor===actor);
  const old=grants[index];
  const label=await read('Tên nhóm hiển thị',v=>v.trim()&&v.length<=120&&safeText(v)&&v,old?.label);
  let member=choice.member;
  if(!member&&members.length===1&&(!old||old.member===members[0]))member=members[0];
  if(!member){
    if(old&&!members.includes(old.member))members.push(old.member);
    members.forEach((m,i)=>log((i+1)+'  Quản trị Telegram '+mask(m)+(m===old?.member?' · liên kết cũ, cần kiểm lại vai trò':'')));
    member=await read('Chọn số quản trị đã xác minh hoặc nhập +ID của quản trị hiện có',v=>
      v.startsWith('+')&&validId(v.slice(1))?v.slice(1):/^[1-9]\d*$/.test(v)&&members[Number(v)-1]);
  }
  const topic=choice.topic??Number(await read('Chủ đề đã xác nhận, 0 cho kênh chung',v=>
    /^(0|[1-9]\d*)$/.test(v)&&Number.isSafeInteger(Number(v))&&v,String(old?.topic??0)));
  const permissions=await permissionsFor(read,log,old);
  const grant={actor,id:old?.id??randomUUID(),label,chat,member,topic:topic||null,permissions};
  const next=grants.slice();
  if(old)next[index]=grant;
  else next.push(grant);
  if(!parseGrants(JSON.stringify(next)))throw Error('Phiếu liên kết không hợp lệ hoặc quá lớn. Kiểm danh sách trước khi thêm.');
  log((old?'Sửa':'Thêm')+' · @'+telegram.BOT_USERNAME+' · '+origin+' · '+label+' '+mask(chat)+
    ' · chủ đề '+(topic||'chung')+' · Admin '+mask(actor)+' · quản trị Telegram '+mask(member));
  log('Quyền · '+permissions.join(', '));
  log(summarizeAccess(permissions));
  if(old)log('Quyền thêm · '+(permissions.filter(p=>!old.permissions.includes(p)).join(', ')||'không')+
    ' · bỏ '+(old.permissions.filter(p=>!permissions.includes(p)).join(', ')||'không'));
  return {grants:next,chat,addChat:!chats.includes(chat)};
}
