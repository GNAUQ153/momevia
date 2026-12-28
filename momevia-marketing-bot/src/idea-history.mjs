import {all,button as b,reply} from './store.mjs';
import {confidenceText,validStamp} from './confidence.mjs';

const stamp=t=>validStamp(t)?new Date(t).toISOString().slice(0,16)+' UTC':'chưa rõ mốc';
const clip=(s,n=140)=>Array.from(String(s??'').replace(/\s+/gu,' ').trim()).slice(0,n).join('');
const shown=v=>v==null||v===''?'chưa có':clip(v);
const open=(id,rev)=>b('Mở bản '+rev,'/ideas open '+id+' '+rev);
const pair=(id,x,y)=>b('So '+x+' → '+y,'/ideas compare '+id+' '+x+' '+y);
const points=fit=>!fit?'thiếu căn cứ':!Number.isFinite(fit.value)?'chưa đánh giá':
  fit.value+'/100'+(Number.isFinite(fit.coverage)?', bao phủ '+fit.coverage+'%':', chưa lưu độ bao phủ');
const body=d=>d.copy??d.generated;
const labels={
  state:'Trạng thái',channel:'Kênh',subject:'Chủ đề',hook:'Mở đầu',cta:'CTA',audience:'Đối tượng',
  goal:'Mục tiêu',tone:'Giọng',deadline:'Hạn',seconds:'Thời lượng (giây)',people:'Số người',
  face:'Lộ mặt',budgetVnd:'Ngân sách (đồng)',campaign:'Chiến dịch',note:'Kết quả'
};
function changes(a,b){
  const entries=[];
  const diff=(label,x,y)=>{
    if(x!==y)entries.push([label,x,y]);
  };
  for(const [field,label] of Object.entries(labels)){
    const present=v=>typeof v==='boolean'?(v?'có':'không'):v;
    diff(label,present(a[field]),present(b[field]));
  }
  diff('Nội dung',body(a),body(b));
  if(a.source!==b.source)entries.push(['Nguồn',a.subject,b.subject]);
  const x=a.assessment,y=b.assessment;
  diff('Phù hợp',points(x),points(y));
  diff('Mức căn cứ',confidenceText(x?.confidence,false),confidenceText(y?.confidence,false));
  if(y?.basis&&x?.basis!==y.basis)entries.push(['Lần chấm',stamp(x?.at),stamp(y.at)]);
  return entries;
}
export function compareVersions(a,bRow){
  if(!a||!bRow||a.g!==bRow.g||a.id!==bRow.id)return reply('Không có đủ hai bản trong nhóm để so sánh. Mở lại Lịch sử.');
  const entries=changes(a.d,bRow.d);
  if(a.basis?.metric!==bRow.basis?.metric||a.basis?.unit!==bRow.basis?.unit)
    entries.push(['Chỉ số khi chấm',measure(a.basis),measure(bRow.basis)]);
  const lines=entries.map(([label,from,to])=>{
    if(shown(from)===shown(to))return label+' · khác nhau, mở từng bản để xem đầy đủ.';
    return label+' · '+shown(from)+' → '+shown(to);
  });
  return reply(['So sánh bản '+a.rev+' → '+bRow.rev,
    ...(lines.length?lines:['Không đổi các trường nội dung, trạng thái và kết quả chấm đã lưu.']),
    'Đoạn dài được rút gọn. Mở từng bản để xem nguyên văn.'].join('\n'),[
    [open(a.id,a.rev),open(a.id,bRow.rev)],[b('Lịch sử','/ideas history '+a.id+' '+bRow.rev)]
  ]);
}

export async function history(c,row,field){
  const id=row.id,ref=id+' '+row.rev;
  const ceiling=Number.isSafeInteger(+field)&&+field>0?Math.min(+field,row.rev):row.rev;
  const entries=await all(c.db,'SELECT rev,at,body FROM revisions WHERE g=? AND id=? AND rev<=? ORDER BY rev DESC LIMIT 11',c.g,id,ceiling);
  const versions=entries.map(v=>({...v,d:JSON.parse(v.body)}));
  const lines=[],buttons=[];
  for(const [i,r] of versions.slice(0,10).entries()){
    const prev=versions[i+1];
    const changed=prev?changes(prev.d,r.d).map(x=>x[0]).join(', '):'';
    const reason=prev?changed||'Lưu lại':r.rev===1?'Khởi tạo':'Không còn bản trước để so';
    lines.push('Bản '+r.rev+' · '+stamp(r.at)+' · '+clip(reason,110)+'\n'+
      shown(r.d.state)+' · '+shown(r.d.channel)+' · '+clip(r.d.cta,82));
    buttons.push([b('Xem bản '+r.rev,'/ideas open '+id+' '+r.rev),
      ...(prev?[pair(id,prev.rev,r.rev)]:[]),
      ...(r.rev===row.rev?[]:[b('Khôi phục bản '+r.rev,'/ideas restore '+ref+' '+r.rev)])]);
  }
  if(versions.length>10)buttons.push([b('Bản cũ hơn','/ideas history '+ref+' '+versions[10].rev)]);
  if(ceiling<row.rev)buttons.push([b('Mới nhất','/ideas history '+ref)]);
  return reply(lines.join('\n\n')||'Chưa có bản nào để đối chiếu.',buttons);
}
const measure=e=>e?.metric!=null?[e.metric,e.unit||'chưa rõ đơn vị',e.region||'chưa rõ vùng'].join(' · '):'chưa có chỉ số';
export async function observations(c,row,edge){
  const {g,db}=c;
  const ref=row.id+' '+row.rev,source=row.d.source;
  if(!Number.isSafeInteger(source)||source<1)return reply('Bản này chưa lưu mã nguồn. Vẫn có thể mở nội dung đã lưu.',[[open(row.id,row.rev)]]);
  if(edge!=null&&(!Number.isSafeInteger(+edge)||+edge<1))return reply('Mốc trang không hợp lệ. Mở lại Xem nguồn.');
  let rows;
  try{
    rows=await all(db,`WITH origin AS (
      SELECT id,g,metric_at observed,metric,unit,region,scope LIKE '%MÔ PHỎNG%' simulated
      FROM evidence WHERE g=? AND id=? AND source='rss'
    )
    SELECT 0 seq,observed,metric,unit,region,simulated FROM origin
    UNION ALL SELECT * FROM (
      SELECT h.seq,h.observed,h.metric,h.unit,h.region,h.simulated FROM origin e
      JOIN rss_observations h ON h.g=e.g AND h.source_id=e.id AND h.simulated=e.simulated
      WHERE h.seq<? ORDER BY h.seq DESC LIMIT 9
    )`,g,source,edge==null?Number.MAX_SAFE_INTEGER:+edge);
  }catch(error){
    if(!/no such table: (?:main\.)?rss_observations\b/i.test(error.message))throw error;
    return reply('Kho chưa có lịch sử chỉ số. Có thể xem nguồn hiện tại hoặc nâng cấp kho để theo dõi các mốc sau.',
      [[open(row.id,row.rev),b('Xem nguồn','/ideas source '+ref)]]);
  }
  const [live,...past]=rows;
  if(!live)return reply('Không có chuỗi quan sát RSS cho nguồn này. Nội dung bản đã lưu vẫn được giữ.',[[open(row.id,row.rev)]]);
  const lines=[(live.simulated?'MÔ PHỎNG · ':'')+'Mốc ghi nhận RSS · '+clip(row.d.subject,100),
    'Khi chấm bản '+row.rev+' · '+measure(row.basis),
    'Gần nhất · '+stamp(live.observed)+' · '+measure(live),
    ...past.slice(0,8).map(v=>stamp(v.observed)+' · '+measure(v)),
    'Chỉ lưu mốc đổi số hoặc đơn vị. Dữ liệu trước nâng cấp có thể thiếu. Không suy ra tăng trưởng từ số gần đúng.'];
  const nav=[open(row.id,row.rev)];
  if(past.length>8)nav.push(b('Mốc cũ hơn','/ideas observations '+ref+' '+past[7].seq));
  if(edge)nav.push(b('Gần nhất','/ideas observations '+ref));
  return reply(lines.join('\n'),[nav]);
}
