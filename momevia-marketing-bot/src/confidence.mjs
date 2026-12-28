// Chỉ lưu nhận xét từ dữ liệu đã được phép dùng. Không sao chép tiêu đề,
// URL, nội dung ghi chú, cấu hình quyền hay kết quả AI vào phần nhận xét.
export const validStamp=value=>Number.isSafeInteger(value)&&Number.isFinite(new Date(value).getTime());
const count=value=>Number.isSafeInteger(value)&&value>=0;
const placeholders=new Set(['Liên kết đội gửi · cần bổ sung mô tả',
  'Cần bổ sung mô tả hoặc liên kết HTTPS công khai']);

export function hasDescription(item){
  const title=typeof item?.title==='string'?item.title.trim():'';
  return !!title&&item.kind!=='hypothesis'&&item.kind!=='social'&&
    !/^https?:\/\/\S+$/i.test(title)&&!(item.kind==='manual'&&placeholders.has(title));
}

// Ngày tổ chức thuộc lịch nhóm, không phải ngày đăng bài.
export function publishedAge(item,now){
  const {published,collected}=item;
  if(item.kind==='season'||item.source==='calendar'||!validStamp(now)||!validStamp(published)||
    item.future||published>now||validStamp(collected)&&published>collected)return null;
  return (now-published)/3600000;
}

function origin(item){
  if(!item||item.kind==='hypothesis'||item.kind==='social'||(!item.kind&&!item.source&&!item.id&&!item.url))return 'none';
  if(item.source==='manual'||item.kind==='manual')return 'manual';
  if(item.source==='calendar'||item.kind==='season')return 'calendar';
  return item.source==='rss'?'rss':'other';
}

function eventDay(item){
  const date=item.eventDate;
  if(typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||
    !new Date(date).toISOString().startsWith(date))return 'unknown';
  const days=item.daysUntil;
  if(!Number.isInteger(days))return 'scheduled';
  return days===0?'today':days>0?'upcoming':'past';
}

export function confidence(item,s,now){
  const kind=origin(item),manual=kind==='manual',calendar=kind==='calendar';
  const simulated=item?.simulated===true||/MÔ PHỎNG/iu.test(item?.scope??'');
  const refs=Array.isArray(item?.provenance)?item.provenance:[];
  const references=kind==='none'?0:Math.max(1,refs.length,count(item.total)?item.total:0);
  // Số định danh mô tả phạm vi đã thấy, không phải số bên xác nhận.
  const distinct=manual?(count(item.linkCount)?item.linkCount:
    new Set([item,...refs].map(r=>r?.url).filter(Boolean)).size):kind==='rss'&&!simulated&&item.providerCount!==0?1:0;
  const reasons=[];
  const result={version:1,kind,level:'limited',freshness:'unknown',references,distinct,simulated,reasons,
    next:'Đối chiếu thêm với nguồn gốc trước khi dùng.'};
  if(kind==='none'||!hasDescription(item)){
    result.level='none';
    reasons.push(kind==='none'?'Không có bằng chứng dùng để phân tích.':
      item.url?'Liên kết chưa có mô tả nội dung.':'Chưa có mô tả nội dung.');
    result.next='Bổ sung mô tả hoặc chọn một nguồn được phép dùng.';
    return result;
  }
  if(kind==='other')reasons.push('Chưa xác định loại nguồn và cách thu thập.');
  if(simulated)reasons.push('Dữ liệu mô phỏng chỉ dùng để thử.');
  if(manual){
    reasons.push('Mô tả của đội chưa được kiểm chứng. Bot không đọc đường dẫn.');
    result.next='Kiểm tra bài gốc, bổ sung ngày đăng và phạm vi.';
  }else if(calendar){
    reasons.push('Dịp do nhóm nhập, không đo mức quan tâm.');
    result.next='Xác nhận ngày tổ chức và múi giờ với người phụ trách.';
  }else if(kind==='rss'){
    reasons.push('RSS phản ánh tìm kiếm, không đo lượt chia sẻ hay tăng trưởng.');
    result.next='Kiểm tra ngày, vùng và đối chiếu với nguồn khác.';
  }
  if(references>1){
    reasons.push(references+' tham chiếu'+(manual?' · '+distinct+' liên kết khác nhau':
      kind==='rss'?' từ cùng một kênh RSS':'')+'. Chưa xác nhận các nguồn độc lập.');
    if(item.countsComplete===false)reasons.push('Số đếm chỉ trong phạm vi đã xét.');
  }
  const issues=[];
  const age=publishedAge(item,now);
  if(calendar){
    result.freshness=eventDay(item);
    if(result.freshness==='unknown')reasons.push('Thiếu ngày tổ chức hợp lệ.');
  }else if(item.published==null){
    reasons.push('Thiếu ngày đăng. Không lấy thời điểm thu thay ngày đăng.');
  }else if(!validStamp(item.published))issues.push('Ngày đăng không hợp lệ.');
  else if(item.future||item.published>now)issues.push('Ngày đăng ở tương lai.');
  else if(validStamp(item.collected)&&item.published>item.collected)issues.push('Ngày đăng sau thời điểm thu.');
  if(!validStamp(item.collected))reasons.push('Không rõ thời điểm thu.');
  else if(item.collected>now)issues.push('Thời điểm thu ở tương lai.');
  if(item.lastSeen!=null&&(!validStamp(item.lastSeen)||item.lastSeen>now))
    issues.push('Thời điểm quan sát cuối không hợp lệ hoặc ở tương lai.');
  else if(validStamp(item.lastSeen)&&validStamp(item.collected)&&item.lastSeen<item.collected)
    issues.push('Lần thấy cuối trước lần thu đầu.');
  if(validStamp(item.metricAt)&&(item.metricAt>now||validStamp(item.lastSeen)&&item.metricAt>item.lastSeen||
    validStamp(item.collected)&&item.metricAt<item.collected))
    issues.push('Mốc chỉ số nằm ngoài khoảng quan sát.');
  if(kind==='rss'){
    if(!item.region)reasons.push('Không rõ vùng truy vấn.');
    else if(s.region&&item.region!==s.region)issues.push('Vùng truy vấn khác vùng được chọn.');
    if(item.metric==null)reasons.push('Chưa có chỉ số.');
    else if(!item.unit||!validStamp(item.metricAt))reasons.push('Chỉ số thiếu đơn vị hoặc mốc quan sát.');
  }
  if(!calendar){
    if(item.stale||age!=null&&age>(s.lookbackHours??72))result.freshness='stale';
    else if(age!=null)result.freshness='recent';
  }
  if(issues.length){
    result.level='conflict';
    reasons.unshift(...issues);
    if(age==null&&!calendar)result.freshness='unknown';
    result.next='Kiểm tra lại mốc thời gian và phạm vi tại nguồn gốc.';
  }else if(kind==='rss'&&distinct>0&&item.region&&validStamp(item.collected)&&result.freshness==='recent'){
    result.level='reference';
  }
  if(simulated)result.next='Thay bằng nguồn đã xác minh trước khi dùng thực tế.';
  return result;
}

const levelText={none:'chưa có căn cứ',conflict:'cần đối chiếu',limited:'căn cứ hạn chế',reference:'có tham chiếu, chưa đối chứng'};
const freshnessText={unknown:'chưa rõ độ mới',stale:'nguồn cũ',recent:'trong khoảng xem',
  scheduled:'có ngày tổ chức',today:'đúng ngày',upcoming:'sắp tới',past:'đã qua'};
export function confidenceText(info,deep){
  if(!info||!Object.hasOwn(levelText,info.level))return 'Căn cứ lúc chấm · bản cũ chưa lưu nhận xét.';
  const label=info.kind==='manual'?'đội gửi, chưa xác minh':info.kind==='calendar'?'lịch nhóm':'';
  const summary=['Căn cứ lúc chấm',info.simulated?'mô phỏng':'',label,levelText[info.level],
    freshnessText[info.freshness]].filter(Boolean).join(' · ');
  if(!deep)return summary;
  return [summary,...(Array.isArray(info.reasons)?info.reasons:[]),info.next?'Đề nghị · '+info.next:''].filter(Boolean).join('\n');
}
