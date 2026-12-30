import {manual,scan,list,status,socialPreview} from './sources/index.mjs';
import {create,createMany,view,ask,summary} from './ideas.mjs';
import {score} from './content.mjs';
import {compact} from './sources/io.mjs';
import {confidence} from './confidence.mjs';
import {parseBrief} from './brief.mjs';
import {reply,button,all} from './store.mjs';
import {recentQuery} from './exposure.mjs';
import {resolveSettings} from './settings.mjs';
import {clipText} from './text.mjs';
import {evidenceGuard} from './trend-guard.mjs';

async function protectRSS(c,result,items){
  for(const item of items){
    if(item.source!=='rss')continue;
    const guard=await evidenceGuard(c,item);
    if(!guard)return reply('Nguồn đã thay đổi. Mở lại kho để xem dữ liệu hiện có.');
    if(!result.trendGuard||guard.until<result.trendGuard.until)result.trendGuard=guard;
  }
  return result;
}
import {compose,allChannels} from './compose.mjs';
import {socialChannel} from './compose-copy.mjs';

export function options(text){
  return parseBrief(text).values;
}
function empty(c,message,auto){
  if(auto&&c.s.empty==='silent')return null;
  const hint=c.s.empty==='seasonal'
    ?'Giả định mùa vụ · thử thiệp hẹn gặp cho dịp sắp tới, chưa có bằng chứng.'
    :'Có thể dùng mẫu biên tập theo hồ sơ nhóm hoặc bổ sung ghi chú của đội.';
  const actions=auto?[]:[[button('Tạo nháp theo hồ sơ','/today draft'),button('Thêm ghi chú','/analyze')]];
  return reply(message+'\n'+hint,actions);
}
async function editorialDraft(c){
  const campaign=clipText(compact(c.s.campaign),100);
  const audience=clipText(compact(c.s.audience),100);
  const title=campaign?'Thiệp số cho chiến dịch '+campaign:
    audience?'Gửi thiệp số tới '+audience:'Thiệp mời hẹn gặp';
  const row=await create({...c,skipAI:true},{title,kind:'hypothesis'},0,{state:'nháp'});
  return view(c,row,false,'Nháp biên tập theo hồ sơ nhóm. Chưa có căn cứ xu hướng.');
}
// Chỉ xem dữ liệu đã lưu. Tách khỏi các lệnh dựng gợi ý để không tạo bản nháp hay gọi AI.
export async function browse(c,query=''){
  const items=await list(c,{query,limit:10});
  const labels={rss:'Google Trends',calendar:'Lịch dịp',manual:'Đội gửi'};
  const lines=items.map((item,i)=>{
    const marks=[labels[item.source],item.simulated?'mô phỏng':'',item.stale?'dữ liệu cũ':''].filter(Boolean);
    return (i+1)+'. '+marks.join(' · ')+' — '+Array.from(item.title).slice(0,125).join('');
  });
  const actions=items.length&&c.s.limit?[[button('Tạo gợi ý hôm nay','/today')]]:[];
  actions.push([button('Tạo nháp theo hồ sơ','/today draft'),button('Thêm ghi chú','/analyze')],
    [button('Nguồn bản tin','/setup sources'),button('Trạng thái','/status')]);
  return protectRSS(c,reply([
    'Kho nguồn · chỉ xem, tối đa 10 mục',
    ...lines,
    !items.length?'Chưa có dữ liệu phù hợp. Kiểm tra nguồn, khoảng thời gian và bộ lọc trong /status details.':'',
    query?'Tạo gợi ý hôm nay dùng toàn bộ kho phù hợp, không giới hạn theo từ tìm.':'Tìm trong kho bằng /browse từ_khóa.',
    items.length&&c.s.limit?'Tạo gợi ý sẽ lưu ý tưởng và có thể dùng AI theo thiết lập.':''
  ].filter(Boolean).join('\n'),actions),items);
}

export async function bulletin(c,kind,arg='',auto=false){
  if(kind==='scan'){await scan(c);return null}
  if(!auto&&kind==='today'&&arg==='draft')return editorialDraft(c);
  if(['analyze','content'].includes(kind)){
    if(!arg)return ask(c,'/'+kind,kind==='content'?
      'Gửi chủ đề và yêu cầu, ví dụ Thiệp mời họp lớp | cả 4 kênh | 15 giây, không lộ mặt, 0 đồng. Một kênh mở bản xem trước.':
      'Gửi mô tả hoặc liên kết kèm điều muốn làm.');
    const [description,...prefs]=arg.split('|');
    const parsed=parseBrief(prefs.length?prefs.join(' | '):arg);
    if(kind==='content'&&prefs.length&&!parsed.values.channels){
      const destination=parseBrief(description).values.channels;
      if(destination)parsed.values.channels=destination;
    }
    c.onceOnly=parsed.values;
    c.s=resolveSettings(c.s,{},c.onceOnly);
    if(!description.trim())return reply('Hãy thêm một mô tả trước dấu |.');
    const item=await manual(c,description.trim());
    if(!item?.id)return reply('Chưa lưu được nguồn. Gửi ghi chú văn bản và bỏ thông tin riêng.');
    if(kind==='content'){
      const selected=parsed.values.channels??[];
      const allFour=/(?:cả|tất cả)\s*(?:4|bốn)\s*kênh|tất cả các kênh/iu.test(arg);
      const choose=allFour||/đa kênh|nhiều kênh|chọn kênh/iu.test(arg)||
        selected.length>1&&selected.every(socialChannel)||parsed.warnings.some(w=>w.startsWith('Kênh đầu ra'));
      if(choose)return compose(c,'',{item,selected:allFour?allChannels(selected):selected,
        warnings:parsed.warnings.filter(w=>!w.startsWith('Đã giữ thứ tự kênh'))});
    }
    const info=[...parsed.warnings,c.s.sources.includes('threads')?await status(c):''].filter(Boolean).join('\n');
    return view(c,await create(c,item),false,info,item);
  }
  const source=kind==='trend'?arg.toLowerCase():'';
  if(source){
    const preview=await socialPreview(c,source);
    if(preview!==null)return reply(preview);
  }
  if(kind==='trend'&&!source)return reply('Chọn một nguồn, ví dụ /trend threads. Có thể dùng /trends cho tất cả nguồn đã chọn.');
  if(kind==='search'&&!arg)return ask(c,'/search','Nhập từ khóa cần tìm trong kho bằng chứng.');
  const query=kind==='search'?arg:'';
  const report=arg==='refresh'&&kind==='trends'?await scan(c):await status(c);
  const items=await list(c,{source:source||undefined,query,limit:40,auto});
  if(!items.length)return empty(c,(source?'Bộ lọc '+source+'. ':'')+'Chưa có bằng chứng dùng được trong phạm vi này.\n'+report,auto);
  if(!c.s.limit)return empty(c,'Giới hạn đang là 0. Có thể lưu thủ công hoặc sửa /settings limit.',auto);
  const identity=item=>String(item.identityId??item.id);
  const recent=new Set();
  if(c.s.dedupHours>0){
    const used=recentQuery(c);
    const found=await all(c.db,`SELECT source_id FROM (${used.sql}) WHERE source_id IN (SELECT value FROM json_each(?))`,
      ...used.params,JSON.stringify(items.map(identity)));
    for(const row of found)recent.add(row.source_id);
  }
  const ranked=items.map(item=>{
    const seen=recent.has(identity(item));
    const fit=score(item,c.s,c.now,seen);
    const basis=confidence(item,c.s,c.now);
    const caution=['none','conflict'].includes(basis.level);
    return {item,seen,fit,basis,caution};
  }).sort((a,b)=>Number(b.item.daysUntil===0)-Number(a.item.daysUntil===0)||
    Number(a.caution)-Number(b.caution)||(b.fit.value??-1)-(a.fit.value??-1)||
    Number(b.basis.level==='reference')-Number(a.basis.level==='reference')||
    Number(a.basis.freshness==='stale')-Number(b.basis.freshness==='stale')||
    b.fit.coverage-a.fit.coverage);
  const lines=[],buttons=[],exposed=[];
  const entries=ranked
    .filter(({seen})=>!auto||!seen).slice(0,c.s.limit);
  const rows=await createMany(c,entries);
  for(const [i,{item}] of entries.entries()){
    const row=rows[i];
    lines.push(summary(c,row,item,entries.length>1?i+1:0));
    buttons.push([button('Mở và sửa · '+clipText(item.title,34),'/ideas open '+row.id+' '+row.rev)]);
    if(auto)exposed.push(identity(item));
  }
  if(!lines.length)return empty(c,'Các bằng chứng phù hợp đã có trong kỳ tránh lặp. Xem /trends để chọn thủ công.\n'+report,auto);
  const result=reply([kind==='weekly'?'BẢN TIN TUẦN':kind==='both'?'BẢN TIN NGÀY VÀ TUẦN':'GỢI Ý NỘI BỘ',
    new Date(c.now).toISOString(),report,
    ...(lines.length>1?['Mở từng ý để xem căn cứ, nguồn lực và lịch sử. Điểm phù hợp không dự báo mức lan truyền.']:[]),
    ...lines].join('\n\n'),buttons);
  let from=0;
  const offsets=lines.map(line=>{
    const start=result.text.indexOf(line,from);
    from=start+line.length;
    return start;
  });
  return protectRSS(c,auto?{...result,exposed,offsets}:result,entries.map(e=>e.item));
}
