import {matchesDatabase,capabilities} from './config.mjs';
import {receive} from './telegram.mjs';
export {diagnose} from './diagnostics.mjs';
export {registration,config} from './config.mjs';
import {consume} from './inbox.mjs';
import {canEditProfile,getSettings,settingsCommand} from './settings.mjs';
import {reply,button,all} from './store.mjs';
import {clearPrompt} from './idea-context.mjs';
import {libraryCommand} from './library.mjs';
import {ideas,resumePrompt} from './ideas.mjs';
import {bulletin,browse} from './bulletin.mjs';
import {status,scan,socialSetup} from './sources/index.mjs';
import {deliveryStatus,deliveryCommand,drain,enqueue,sync,tick} from './delivery.mjs';
import {scheduleImpact} from './schedule.mjs';
import {failedUpdates,scheduleHint} from './recovery.mjs';
import {aiStatus} from './ai.mjs';
import {campaign,competitors,effective,tasks} from './team.mjs';
import {maintenance,counters} from './maintenance.mjs';
import {marketingAdminPath,receiveMarketingAdmin} from './administration-http.mjs';
import {stats,appendTrendSummary} from './stats.mjs';
import {compose} from './compose.mjs';
import {decideTicket} from './administration-handoff.mjs';

async function setup(c,arg){
  const admin=c.role==='admin';
  const editProfile=canEditProfile(c);
  const back=button('Thiết lập','/setup');
  const browse=button('Xem kho nguồn','/browse');
  const social=button('Nguồn xã hội','/setup social');
  const source=button('Nguồn bản tin','/setup sources');
  const selected=name=>c.s.sources.includes(name);
  const mock=c.env.DELIVERY==='mock';
  const network=!mock&&c.env.SOURCE_NETWORK==='authorized';
  if(arg==='social'){
    const page=await socialSetup(c);
    page.buttons.push([back]);
    return page;
  }
  if(arg==='sources'){
    const rss=selected('rss'),calendar=selected('calendar'),manual=selected('manual');
    const actions=[];
    if(rss&&(mock||network))actions.push(button(mock?'Thử RSS mô phỏng':'Quét Google Trends','/setup check rss'));
    if(calendar&&c.s.holidays.length)actions.push(button('Cập nhật dịp','/setup check calendar'));
    const lines=[
      'Nguồn dùng cho bản tin',
      'Ghi chú · '+(manual?'có trong kho chung.':'ẩn khỏi bản tin. Bạn vẫn thêm được ghi chú.'),
      'Lịch dịp · '+(!calendar?'đang tắt.':c.s.holidays.length?c.s.holidays.length+' dịp đã nhập.':'chưa nhập ngày. Xem /settings show holidays.'),
      'Google Trends · '+(!rss?'đang tắt.':mock?'dữ liệu mô phỏng.':network?'quét sẽ gọi nguồn thật cho vùng '+c.s.region+'.':'chưa được cấp quyền đọc mạng.'),
      'Quét riêng cập nhật kho, không tạo ý tưởng hay bật lịch. Nguồn xã hội chỉ xem riêng.',
      'Kho rỗng · '+({silent:'bỏ qua bản tin tự động.',short:'báo ngắn theo lịch.',seasonal:'chỉ thêm giả định mùa vụ.'})[c.s.empty]
    ];
    return reply(lines.join('\n'),[
      ...(actions.length?[actions]:[]),[browse,social],
      ...(admin?[[button('Chọn nguồn','/settings source'),button('Khi kho rỗng','/settings show empty')]]:[]),
      [back]
    ]);
  }
  if(arg==='check rss'||arg==='check calendar'){
    const name=arg.slice(6);
    if(!selected(name))return reply('Nguồn đã tắt. Mở lại danh sách nguồn.',[[source]]);
    if(name==='rss'&&!mock&&!network)return reply('Chưa mở quyền đọc Google Trends. Vẫn có thể thêm ghi chú.',[[source]]);
    if(name==='calendar'&&!c.s.holidays.length)return reply('Chưa nhập ngày cho lịch dịp.',[[source]]);
    const report=await scan(c,{only:name});
    return reply(report,[[browse,source],[button('Thêm ghi chú','/analyze')]]);
  }
  if(arg==='roles'&&admin){
    const roles=await all(c.db,'SELECT role,count(*) n FROM members WHERE g=? GROUP BY role',c.g);
    const counts=Object.fromEntries(roles.map(row=>[row.role,row.n]));
    return reply([
      'Quyền trong nhóm · '+(counts.admin??0)+' quản trị, '+(counts.editor??0)+' biên tập, '+(counts.member??0)+' thành viên.',
      'Thành viên và biên tập viên thiết lập hồ sơ và kênh dùng chung cho nhóm. Thành viên sửa bản của mình. Biên tập viên có thể sửa và duyệt trong nhóm. Quản trị quản lý quyền, nguồn và lịch.',
      'Quản trị cấp quyền bằng /settings role ID member, editor hoặc admin. Dùng remove để thu hồi tại đây.',
      'Sau khi thu hồi, /start không cấp lại quyền trong nhóm này. Để cấp lại, dùng /settings role ID kèm vai trò mới.'
    ].join('\n'),[[back]]);
  }
  const actions=[
    [button('Tạo nháp theo hồ sơ','/today draft'),button('Thêm ghi chú','/analyze')],
    [button('Kênh soạn','/settings channel'),button('Hồ sơ nhóm','/settings')],
    [source,social],[button('Thống kê xu hướng','/stats')],
    [button('Lịch','/calendar'),button('Trạng thái','/status')],
    ...(editProfile?[[button('Nháp của tôi','/settings diff'),...(admin?[button('Quyền trong nhóm','/setup roles')]:[])]]:[])
  ];
  const k=capabilities(c.env,c.g.split(':')[1]);
  return reply([
    'Thiết lập · Momevia',
    'Bạn có thể viết ngay. Kênh soạn đầu tiên là '+(c.s.channels[0]??'nháp chung')+'. Không cần tài khoản mạng xã hội để soạn bài.',
    'Telegram · '+k.delivery,
    'Nguồn · '+(mock?'mô phỏng.':network?'đã mở mạng, kiểm từng nguồn trước khi dùng.':'mạng đang tắt, vẫn dùng ghi chú và lịch dịp.'),
    'AI · '+(c.s.ai==='off'?'đang tắt, dùng mẫu nội bộ.':c.s.ai==='mock'?'mô phỏng.':'chỉ hỗ trợ chọn cách viết cho RSS mới. Xem /status để kiểm quyền.'),
    'Chỉ cần chọn đích nếu muốn thử gửi hoặc bật lịch.',
    admin?'Bạn quản lý hồ sơ, nguồn và lịch của nhóm.':editProfile?
      'Hồ sơ và kênh bạn áp dụng sẽ dùng chung cho cả nhóm. Nháp thiết lập chỉ dành cho người tạo.':
      'Liên hệ quản trị khi cần thay đổi thiết lập nhóm.'
  ].join('\n'),actions);
}

export async function command(c){
  const prev=await resumePrompt(c);
  const result=await route(c);
  if(result&&c.trendGuard)result.trendGuard=c.trendGuard;
  if(prev)await clearPrompt(c,prev.action);
  return result;
}
async function route(c){
  const [name,...args]=c.text.split(/\s+/);
  const arg=args.join(' ');
  if(name==='/confirm'||name==='/reject')return decideTicket(c,name,arg);
  if(name==='/recover')return failedUpdates(c,arg);
  if(name==='/retention')return maintenance(c,arg);
  if(name==='/tasks')return tasks(c,arg);
  if(name==='/ideas'){
    if(/^(open|deep|history|compare|observations)(?:\s|$)/u.test(arg))return ideas(c,arg);
    const library=await libraryCommand(c,arg);
    if(library)return library;
  }
  if(name==='/settings'&&arg){
    const result=await settingsCommand(c,arg);
    if(c.role==='admin'&&/^(?:set\s+|undo\s+|replace\s+|restore\s+)?(?:timezone|approval|catchupMinutes|mergeWeekly|quiet)\b|^diff\b/.test(arg)){
      const impact=await scheduleImpact(c.db,c.g,true);
      if(impact)result.text+='\n'+impact+' Nếu thay đổi múi giờ, giờ im lặng, duyệt, bù lịch hoặc gộp kỳ, phần chưa gửi sẽ bị hủy.';
    }
    if(c.role==='admin'&&/^apply\b/.test(arg))await sync(c);
    return result;
  }
  c.s=await getSettings(c.db,c.g);
  if(name==='/status'||c.text==='/settings'){
    const sections=await Promise.all([status(c,{diagnostic:name==='/status'&&arg==='details'}),deliveryStatus(c),aiStatus(c)]);
    c.statusText+='\n'+sections.join('\n');
  }
  if(name==='/settings')return settingsCommand(c,arg,c.s);
  if(['/calendar','/pause','/resume','/delivery'].includes(name))return deliveryCommand(c);
  if(name==='/status')return reply(c.statusText+'\n'+await counters(c),[
    [button('Thiết lập','/setup'),button('Xem kho nguồn','/browse')],
    [button('Kiểm tra bộ lọc','/status details'),button('Nguồn xã hội','/setup social')],
    ...(c.role==='admin'?[[button('Tin chờ và duyệt','/delivery'),button('Lệnh lỗi','/recover')]]:[])
  ]);
  if(name==='/campaign')return campaign(c,arg);
  if(name==='/competitors')return competitors(c,arg);
  c.s=await effective(c);
  if(name==='/stats')return stats(c,arg,compose);
  if(name==='/compose')return compose(c,arg);
  if(name==='/setup')return setup(c,arg);
  if(name==='/browse')return browse(c,arg);
  if(name==='/ideas')return ideas(c,arg);
  if(['/today','/weekly','/trends','/trend','/search','/analyze','/content'].includes(name))
    return bulletin(c,name.slice(1),arg);
  if(!name.startsWith('/'))return scheduleHint(c,c.text)??bulletin(c,'analyze',c.text);
  return reply('Hãy mở /help để chọn lệnh hoặc trả lời kèm mô tả.');
}
export async function pump(env,scheduled=false){
  if(!await matchesDatabase(env))return;
  // Đếm lượt D1, giữ nguyên giao dịch và kiểm quyền.
  let trips=0;
  const db=env.BOT_DB,start=performance.now();
  const bounded=(value,fallback,max)=>Number.isSafeInteger(+value)&&+value>0?Math.min(+value,max):fallback;
  const maxTrips=bounded(env.PUMP_D1_TRIPS,320,900);
  const maxMs=bounded(env.PUMP_TIME_MS,12000,24000);
  const raw=new WeakMap();
  function counted(stmt){
    const proxy={bind:(...args)=>counted(stmt.bind(...args))};
    for(const op of ['first','run','all','raw'])proxy[op]=(...args)=>{trips++;return stmt[op](...args)};
    raw.set(proxy,stmt);
    return proxy;
  }
  const ctx=Object.create(env);
  Object.defineProperty(ctx,'BOT_DB',{value:{
    prepare:q=>counted(db.prepare(q)),
    batch:list=>{trips++;return db.batch(list.map(v=>raw.get(v)??v))}
  }});
  const build=async(c,kind)=>{
    c.s=await effective(c);
    const result=await bulletin(c,kind,'',true);
    return appendTrendSummary(c,kind,result);
  };
  const recovery={},turn={};
  // Không cắt ngang việc đã nhận. Kiểm ngân sách trước mỗi lệnh tiếp theo.
  const canStart=()=>trips<maxTrips&&performance.now()-start<maxMs;
  let updates=true,calendar=scheduled,output=true;
  do{
    const received=updates?await consume(ctx,command,enqueue,3,turn,canStart):0;
    const due=calendar?await tick(ctx,build,2):0;
    const sent=output||received||due?await drain(ctx,6,recovery):0;
    updates=received===3;
    calendar=due===2;
    output=sent===6;
    // Không chờ hạn mức trong Worker. Cron sẽ nhận tiếp nếu hết ngân sách.
  }while((updates||calendar||output)&&canStart());
}
export default {
  fetch(request,env,ctx){
    if(new URL(request.url).pathname===marketingAdminPath)return receiveMarketingAdmin(request,env);
    return receive(request,env,ctx,pump);
  },
  scheduled(_event,env,ctx){ctx.waitUntil(pump(env,true))}
};
