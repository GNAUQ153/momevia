import {reply,button as b} from './store.mjs';
import {trendSchema} from './trend-store.mjs';
import {rssGuardFor,rssAllowed,validTrendGuard,expiredMessage} from './trend-guard.mjs';
import {deltaText,hour,percent,policy,rank,readReport,windows} from './trend-report.mjs';
import {scheduleTime} from './schedule.mjs';
import {rssItem} from './sources/rss.mjs';
import {clipText} from './text.mjs';
import {socialStats} from './sources/social.mjs';
import {mastodonReport} from './sources/mastodon.mjs';

const title={new:'Lần đầu thấy trong kỳ',freq:'Thường gặp',fit:'Phù hợp Momevia'};
const state={error:'lỗi HTTP hoặc dữ liệu',waiting:'chờ quyền',quota:'hết hạn mức',busy:'nguồn bận',ok:'hợp lệ'};
const periods=['now','1h','24h','7d'];
const upgrade='Chưa có kho lượt quét. Cần migration 0002_trend_statistics.sql. /browse vẫn dùng kho cũ.';
const fresh=b('Mở lại thống kê','/stats');
const times=(s,t)=>t==null?'thiếu ngày':scheduleTime(s,t);
const label=c=>(c.env.DELIVERY==='mock'?'MÔ PHỎNG · ':'')+'Google Trends RSS · '+c.s.region;
const reason=c=>!c.s.sources.includes('rss')?'Google Trends đã tắt trong nhóm.':
  !rssAllowed(c)?'Chưa được cấp quyền đọc mạng Google Trends.':'';
const nav=c=>[periods.map(p=>b(p==='now'?'Mới nhất':p,'/stats '+p)),
  [b('Trạng thái nguồn','/stats sources'),b('Trạng thái bot','/status')],
  [b('Mẫu xã hội','/stats social'),b('Mastodon','/stats mastodon')],
  ...(rssAllowed(c)?[[b(c.env.DELIVERY==='mock'?'Quét RSS mô phỏng':'Quét Google Trends','/setup check rss')]]:[])];

function summaryLines(c,r){
  const lines=[label(c)+' · '+(r.view==='now'?'lần đọc hợp lệ mới nhất':r.period),
    (r.view==='now'?'Đến ':'Chốt trước ')+times(c.s,r.end)];
  if(r.view!=='now'){
    const p=r.current;
    lines.push('Lịch · '+p.valid+'/'+p.expected+' mốc hợp lệ · độ phủ '+percent(p.ratio)+
      ' · '+r.hand+' lượt tay riêng.');
    if(r.view==='hand')lines.push('Đang xem mẫu tay. Không tính hiện diện hoặc so sánh.');
    else if(r.compare)lines.push('Kỳ trước · '+r.previous.valid+'/'+r.previous.expected+' mốc · độ phủ '+percent(r.previous.ratio)+'.');
    else lines.push('Chưa so sánh. '+r.reasons.map((v,i)=>v?(i?'Kỳ trước':'Kỳ này')+' · '+v+'.':'').filter(Boolean).join(' '));
  }
  if(r.errors.length)lines.push('Lượt chưa có số liệu · '+r.errors.length+' ('+
    [...new Set(r.errors.map(x=>state[x.state]??'thiếu dữ liệu'))].join(', ')+').');
  if(r.pending)lines.push('Kho còn '+r.pending+' mục chờ ghi. Không tính lại khi xả lô.');
  if(r.unplanned)lines.push(r.unplanned+' lượt ngoài đoạn lịch, chỉ xem tại /stats now.');
  if(r.last){
    lines.push('Thu gần nhất · '+times(c.s,r.last.collected)+' · '+r.last.received+' mã nguồn'+
      (r.last.slot==null?' · quét tay':' · quét lịch')+(r.end-r.last.collected>c.s.lookbackHours*hour?' · dữ liệu cũ':'')+'.');
  }else lines.push('Chưa có mẫu hợp lệ trong phạm vi theo dõi. Chọn Mới nhất hoặc quét RSS khi cần.');
  return lines;
}
function rowText(t){
  const measures=[t.presence!=null?'hiện diện '+percent(t.presence)+' ('+t.hits+' mốc)':'',
    t.isNew?'mới so với kỳ trước':'',t.delta!=null?deltaText(t.delta):'',
    'phù hợp '+(t.fit.value==null?'chưa chấm':t.fit.value+'/100'),t.stale?'dữ liệu cũ':''];
  return clipText(t.title,120)+' · '+measures.filter(Boolean).join(' · ');
}
function suggest(t){
  const why=t.fit.parts.find(p=>p.key==='product'&&p.value>=65);
  return why?'Gợi ý · Viết thiệp mời cá nhân hóa vì chủ đề '+why.basis+'. Hỏi người nhận muốn gặp lại ai.':
    'Gợi ý · Thử hỏi nhóm bạn về một kỷ niệm trước khi viết thiệp. Chủ đề còn thiếu căn cứ gắn trực tiếp với sản phẩm.';
}
function detail(c,t){
  const stamp=at=>times(c.s,at);
  const age=t.published==null?'thiếu ngày nguồn':t.published>t.last_seen?'ngày nguồn sau giờ thu':
    t.stale?'dữ liệu cũ':'trong khoảng '+c.s.lookbackHours+' giờ';
  return [rowText(t),'Trong tập đang xem · '+t.refs+' mã nguồn · '+t.urls+' URL · '+t.hosts+' tên miền liên quan, cùng một feed.',
    'Thấy lần đầu · '+stamp(t.first_seen),'Thấy lần cuối · '+stamp(t.last_seen),
    'Ngày nguồn · '+stamp(t.published)+' · '+age,'Thu mẫu đang xem · '+stamp(t.last_seen),
    'Ngưỡng Google · '+(t.metric??'thiếu')+'. Không cộng ngưỡng hoặc suy ra tăng trưởng tìm kiếm.',
    suggest(t)].join('\n');
}

async function sources(c,hasSchema){
  const lines=['Trạng thái nguồn · chỉ đọc',label(c)+' · '+(reason(c)||'đã chọn')];
  if(!hasSchema)lines.push(upgrade);
  else if(rssAllowed(c)){
    const r=await readReport(c,'24h');
    lines.push(...summaryLines(c,r).slice(2));
    c.trendGuard=rssGuardFor(c,r.until);
  }
  const social=await socialStats(c);
  lines.push(social.text);
  lines.push('Mastodon · '+(c.s.sources.includes('mastodon')?'xem theo máy chủ tại /stats mastodon.':'tắt.'));
  if(social.guard)c.trendGuard=c.trendGuard?{kind:'bundle',parts:[c.trendGuard,social.guard],
    mode:social.guard.mode,g:c.g,topic:c.topic,until:Math.min(c.trendGuard.until,social.guard.until)}:social.guard;
  return reply(lines.join('\n'),nav(c));
}

export async function stats(c,arg,compose){
  const schema=await trendSchema(c.db);
  if(arg==='sources')return sources(c,schema);
  if(arg==='social'||arg==='mastodon'){
    const page=arg==='social'?await socialStats(c):await mastodonReport(c);
    c.trendGuard=page.guard;
    return reply(page.text,nav(c));
  }
  if(!schema||reason(c))return reply(!schema?upgrade:reason(c),nav(c));
  const [period='24h',order='freq',code,which='auto',page='0',action,id,...extra]=arg?arg.split(' '):[];
  // Mốc chốt cố định trong nút. Với "now" bao gồm cả lần thu trong mili giây hiện tại.
  const end=code?parseInt(code,36):c.now+Number(period==='now');
  if(!periods.includes(period)||!Object.hasOwn(title,order)||!['auto','hand'].includes(which)||
      !/^\d{1,7}$/.test(page)||!Number.isSafeInteger(end)||end>c.now+Number(period==='now')||
      end<=c.now-policy.retention+2*(windows[period]??0)||code&&code!==end.toString(36)||extra.length||
      (action&&(!['open','compose'].includes(action)||!/^\d+$/.test(id))))
    return reply('Dùng /stats now, 1h, 24h, 7d hoặc sources. Mở lại nếu nút cũ đã hết hạn.',nav(c));
  const r=await readReport(c,period,end,which==='hand');
  const guard=rssGuardFor(c,c.s.allowStale?r.until:r.topics.reduce((min,t)=>Math.min(t.freshUntil,min),r.until));
  if(!await validTrendGuard(c,guard))return reply(expiredMessage,[[fresh]]);
  c.trendGuard=guard;
  const prefix='/stats '+period+' ',suffix=' '+end.toString(36)+' '+which;
  const base=prefix+order+suffix+' ',back=b('Về danh sách',base+page);
  const rows=rank(r,order),start=Number(page)*policy.page;
  const list=rows.slice(start,start+policy.page);
  const lines=summaryLines(c,r);
  if(action){
    const t=list.find(v=>v.id===Number(id));
    if(!t)return reply('Mẫu đã thay đổi hoặc không còn trong kỳ này.',[[fresh]]);
    if(action==='compose'){
      const mock=c.env.DELIVERY==='mock';
      const item={...rssItem(t.title,t.published,t.metric,c.s.region,mock),id:t.evidence_id,
        collected:t.last_seen,lastSeen:t.last_seen,stale:t.stale,simulated:mock};
      return compose(c,'',{item,guard});
    }
    return reply([...lines,detail(c,t)].join('\n'),[
      [b('Soạn nội dung',base+page+' compose '+t.id),back],...nav(c)]);
  }
  lines.push((order==='new'&&r.compare?'Mới so với kỳ trước':title[order])+' · '+rows.length+' chủ đề');
  const buttons=[];
  for(const [i,t] of list.entries()){
    const n=(start+i+1)+'. ';
    lines.push(n+rowText(t));
    buttons.push([b('Căn cứ '+n+clipText(t.title,30),base+page+' open '+t.id),
      b('Soạn nội dung '+(start+i+1),base+page+' compose '+t.id)]);
  }
  if(!list.length)lines.push(!rows.length&&order==='new'&&r.compare?'Không có chủ đề mới.':
    'Không có chủ đề phù hợp. Kiểm tra kỳ, nguồn, độ mới và bộ lọc.');
  const pages=[];
  if(start)pages.push(b('Trang trước',base+(+page-1)));
  if(start+list.length<rows.length)pages.push(b('Xem thêm',base+(+page+1)));
  if(pages.length)buttons.push(pages);
  buttons.push([b('Mới',prefix+'new'+suffix),b('Thường gặp',prefix+'freq'+suffix),b('Phù hợp',prefix+'fit'+suffix)]);
  if(period!=='now'&&r.hand&&r.current.valid)buttons.push([b(which==='hand'?'Theo lịch':'Xem quét tay',
    prefix+order+' '+end.toString(36)+(which==='hand'?' auto':' hand'))]);
  return reply(lines.join('\n'),[...buttons,...nav(c)]);
}

// Chỉ nối cuối bản tin sẵn có. Độ lệch ký tự của các ý tưởng không đổi.
export async function appendTrendSummary(c,kind,result){
  const setting=c.s.trendSummary;
  if(!result?.text||!rssAllowed(c)||!['daily','weekly','both'].includes(kind)||
    !['daily','weekly','both'].includes(setting)||kind!=='both'&&setting!=='both'&&kind!==setting)return result;
  try{
    if(!await trendSchema(c.db))return result;
    const pieces=[],limits=[];
    for(const type of ['daily','weekly']){
      if(kind!==type&&kind!=='both'||setting!==type&&setting!=='both')continue;
      const r=await readReport(c,type==='daily'?'24h':'7d');
      const t=rank(r,'fit').find(t=>!t.stale);
      if(!t||!r.last||r.end-r.last.collected>c.s.lookbackHours*hour)continue;
      pieces.push([...summaryLines(c,r),rowText(t),suggest(t)].join('\n'));
      limits.push(Math.min(r.until,t.freshUntil));
    }
    if(!pieces.length)return result;
    const until=Math.min(...limits,result.trendGuard?.until??Number.MAX_SAFE_INTEGER);
    return {...result,text:[result.text,...pieces].join('\n\n'),trendGuard:rssGuardFor(c,until,true),
      buttons:[...(result.buttons??[]),[b('Xem thống kê','/stats')]]};
  }catch{return result}
}
