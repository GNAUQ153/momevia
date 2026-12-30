import {channels} from './content.mjs';
import {validField} from './settings.mjs';

const labels={seconds:'Thời lượng',people:'Số người',budgetVnd:'Ngân sách sản xuất',
  channels:'Kênh đầu ra',audience:'Đối tượng',tone:'Giọng văn'};
const amounts=/(?<![\p{L}\p{N}_])(\d+(?:[.,]\d+)*(?:[ \u00a0]\d{3}(?!\d))*)\s*(giây|s|người|(?:triệu|nghìn|ngàn|k|tr)(?:\s*(?:đồng|vnd|đ|₫))?|đồng|đ|₫|vnd)(?![\p{L}\p{N}_])/giu;
const channelPattern=new RegExp('(?<![\\p{L}\\p{N}_])('+channels.join('|')+'|ig|fb)(?![\\p{L}\\p{N}_])','giu');
export function outputName(value){
  const name=String(value??'').toLowerCase();
  return name==='ig'?'instagram':name==='fb'?'facebook':name;
}

// Tính số đồng bằng chữ số thập phân, không làm tròn phần lẻ.
function money(raw,unit){
  const scale=/^(?:tr|triệu)/iu.test(unit)?6:/^(?:k|nghìn|ngàn)/iu.test(unit)?3:0;
  if(/^\d+$/.test(raw))return Number(raw)*10**scale;
  if(!scale&&/^\d{1,3}([., \u00a0])\d{3}(?:\1\d{3})*$/.test(raw))
    return Number(raw.replace(/\D/g,''));
  const decimal=raw.match(/^(\d+)[.,](\d+)$/);
  if(!decimal||decimal[2].length>scale||decimal[2].length===3)return null;
  return Number(decimal[1]+decimal[2].padEnd(scale,'0'));
}

function outputs(text){
  const found=[];
  let source=false,last=0;
  for(const match of text.matchAll(channelPattern)){
    const before=text.slice(last,match.index),after=text.slice(match.index+match[0].length);
    last=match.index+match[0].length;
    const explicit=/(?:đầu ra|đăng|xuất|viết|làm video|chuyển|đổi|dựng|lên|sang|cho|→|->)\s*(?:trên|kênh|là|sang)?\s*[:=]?\s*$/iu.test(before);
    if(explicit||/[;|]/.test(before))source=false;
    if(/(?:nguồn|đầu vào|tham khảo|lấy từ|dữ liệu từ|từ)\s*(?:là|trên|kênh)?\s*[:=]?\s*$/iu.test(before))source=true;
    if(/^\s*(?:(?:làm|là)\s+)?(?:nguồn|đầu vào)(?!\p{L})/iu.test(after))continue;
    if(/^\s*(?:(?:làm|là)\s+)?(?:đầu ra|kênh đăng)(?!\p{L})/iu.test(after))source=false;
    if(source||/(?:không|bỏ|trừ)\s*(?:dùng|chọn|đăng)?\s*$/iu.test(before))continue;
    const name=outputName(match[0]);
    // "IG Reels" và "Instagram carousel" là một định dạng, không phải hai bài.
    if(!before.trim()&&['reels','carousel'].includes(name)&&found.at(-1)==='instagram')found.pop();
    else if(!before.trim()&&name==='instagram'&&['reels','carousel'].includes(found.at(-1)))continue;
    found.push(name);
  }
  return [...new Set(found)];
}

export function parseBrief(input){
  const values={},warnings=[];
  const warn=field=>warnings.push(labels[field]+' chưa rõ hoặc ngoài phạm vi. Giữ thiết lập hiện hành, có thể nhập lại riêng mục này.');
  const text=String(input??'').normalize('NFC').replace(/https?:\/\/[^\s|]+/giu,' ');
  const candidates=new Map();
  function add(field,value){
    if(!candidates.has(field))candidates.set(field,new Set());
    candidates.get(field).add(value);
  }
  // Tách trường chữ trước khi nhận diện kênh, không biến tên trong đối tượng thành kênh đăng.
  const rest=text.replace(/(?:^|[\s,;|])(đối tượng|giọng(?: văn)?)\s*(?:[:=]\s*|\s+)([^,;|\n]+?)(?=$|[,;|\n]|\s+(?:giọng|đối tượng)(?:\s+|[:=]))/giu,
    (_,label,value)=>{
      add(label.toLowerCase()==='đối tượng'?'audience':'tone',value.trim());
      return ' ';
    });
  for(const match of rest.matchAll(amounts)){
    const [,raw,unit]=match;
    const field=/^(giây|s)$/iu.test(unit)?'seconds':/^người$/iu.test(unit)?'people':'budgetVnd';
    const prefix=rest.slice(0,match.index);
    const after=rest.slice(match.index+match[0].length);
    if(field==='budgetVnd'&&!/(?:đồng|đ|vnd|₫)$/iu.test(unit)&&
      /^\s*(?:lượt|người|view|like|share|follower|bình luận|sản phẩm|khách|bài|tài khoản|USD|token)/iu.test(after))continue;
    const uncertain=/(?:[-+−–—/≈~<>]|âm|từ|khoảng|tối đa|tối thiểu|ít nhất|hơn|dưới|trên|\d+\s*(?:đến|tới|hoặc|hay|và|,))\s*$/iu.test(prefix)||
      /(?:\d[.,]+|\.|\d\s+)$/u.test(prefix);
    if(field==='budgetVnd'&&/(?:^|[^\p{L}])AI\s*[:=]?\s*$/iu.test(prefix)){
      warnings.push('Không dùng chỉ dẫn chi AI làm ngân sách sản xuất.');
      continue;
    }
    add(field,uncertain?null:field==='budgetVnd'?money(raw,unit):/^\d+$/.test(raw)?Number(raw):null);
  }
  for(const [field,set] of candidates){
    const [value]=set;
    if(set.size===1&&value!==null&&value!==''&&validField(field,value))values[field]=value;
    else warn(field);
  }
  if(/không\s+lộ\s+mặt/iu.test(rest))values.face=false;
  const list=outputs(rest);
  if(list.length>1&&/(?:\bhoặc\b|\bhay\b|\/)/iu.test(rest))warn('channels');
  else if(list.length){
    values.channels=list;
    if(list.length>1)warnings.push('Đã giữ thứ tự kênh. Dùng '+list[0]+' cho bản này, có thể đổi kênh sau.');
  }
  return {values,warnings};
}
