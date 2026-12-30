import { XMLParser, XMLValidator } from 'fast-xml-parser';
import { compact, fold, invalid, parseDate, read, reference, sourceNow, waiting } from './io.mjs';
import { secret } from '../settings.mjs';
import { config } from '../config.mjs';

const endpoint='https://trends.google.com/trending/rss';
const parser=new XMLParser({
  removeNSPrefix:true,ignoreAttributes:true,parseTagValue:false,
  ignoreDeclaration:true,ignorePiTags:true,maxNestedTags:30,
});

export const rssBytes=256*1024;

// Không lưu URL do bên ngoài cung cấp. Dựng lại cùng một tham chiếu khi xử lý lô chờ.
export function rssItem(title,published,metric,region,mock){
  title=title.normalize('NFC');
  const url=new URL('https://trends.google.com/trends/explore');
  url.searchParams.set('geo',region);
  url.searchParams.set('q',title);
  return {source:'rss',kind:'search',title,url:url.href,published,region,
    // Tìm không dấu, nhưng hai từ khác dấu là hai tín hiệu riêng.
    ref:JSON.stringify([region,title.toLowerCase(),published,'v2']),
    legacyRef:JSON.stringify([region,fold(title)||title,published]),
    scope:(mock?'MÔ PHỎNG · ':'')+'Google Trends · xu hướng tìm kiếm, không đo mức lan truyền',
    metric,unit:metric?'lượt tìm kiếm gần đúng':null};
}

// Chỉ chuẩn hóa trong bộ nhớ của lần đọc. Không theo liên kết, không giữ đường dẫn gốc.
function newsURL(raw){
  if(typeof raw!=='string'||raw.length>1500||!/^https:\/\/[^\s\\]+$/i.test(raw))return null;
  try{
    const decoded=decodeURIComponent(raw);
    if(secret(decoded)||/(?:[/?&#;])(?:[\w-]*[-_])?(?:token|key|secret|signature|sig|session(?:id)?|credential|auth|authorization|password|code|jwt)(?:[=/:]|$)/i.test(decoded))
      return null;
    return reference(raw);
  }catch{return null}
}

export function parseRSS(xml,region='VN',mock=false,links) {
  const error=invalid('RSS sai XML hoặc thiếu cấu trúc. Kiểm tra nguồn rồi quét lại.');
  if (typeof xml!=='string'||xml.length>rssBytes||new TextEncoder().encode(xml).byteLength>rssBytes||/<!\s*(DOCTYPE|ENTITY)/i.test(xml)) throw error;
  let channel;
  try {
    if (XMLValidator.validate(xml)!==true) throw error;
    channel=parser.parse(xml)?.rss?.channel;
  } catch {throw error}
  if (!channel || typeof channel!=='object'||Array.isArray(channel)) throw error;
  const items=[];
  // XML đã bị giới hạn kích thước. Chọn lô sau khi biết mã bài, không bỏ hẳn phần cuối.
  for (const raw of [].concat(channel.item??[])) {
    const title=compact(raw?.title);
    if (!title||secret(title)) continue;
    const published=parseDate(raw.pubDate??raw.date??raw.published??raw.updated);
    const traffic=compact(raw.approx_traffic);
    const metric=/^\d[\d,. ]*[KMGT]?\+?$/i.test(traffic)?traffic:null;
    const item=rssItem(title,published,metric,region,mock);
    items.push(item);
    if(links)for(const news of [].concat(raw.news_item??[])){
      const url=newsURL(news?.news_item_url);
      if(!url)continue;
      if(!links.has(item.ref))links.set(item.ref,new Set());
      links.get(item.ref).add(url);
    }
  }
  if (!items.length && channel.item!==undefined) throw error;
  return items;
}

const redirectCodes = new Set([301,302,303,307,308]);

function rssRedirect(current,response){
  const info='Google Trends trả HTTP '+response.status+'. ';
  const location=response.headers.get('Location');
  if(!redirectCodes.has(response.status)||!location)
    throw invalid(info+'Phản hồi không có đích RSS để tiếp tục.');
  let next;
  try { next=new URL(location,current); }
  catch { throw invalid(info+'Địa chỉ chuyển hướng RSS không hợp lệ.'); }
  if (next.hostname==='consent.google.com'||next.hostname==='accounts.google.com')
    throw invalid(info+'Nguồn yêu cầu xác nhận hoặc đăng nhập. Có thể nhập ghi chú bằng /analyze.');
  if ((next.origin===current.origin||next.origin==='https://www.google.com')&&/^\/sorry(?:\/|$)/.test(next.pathname))
    throw invalid(info+'Google hạn chế yêu cầu từ máy chủ. Dùng dữ liệu đã lưu hoặc /analyze.');
  const sameFeed=next.origin===current.origin&&
    (next.pathname===current.pathname||next.pathname===current.pathname+'/')&&
    !next.username&&!next.password&&!next.hash&&next.searchParams.size===1&&
    next.searchParams.get('geo')===current.searchParams.get('geo');
  if(!sameFeed||next.href===current.href)
    throw invalid(info+'Đích chuyển hướng không khớp feed RSS và vùng đã chọn.');
  return next.href;
}

function requestFeed(request,beforeRedirect){
  return async (href,options)=>{
    const response=await request(href,options);
    if(response.redirected||response.status<300||response.status>=400)return response;
    const next=rssRedirect(new URL(href),response);
    await response.body?.cancel();
    await beforeRedirect();
    options.signal.throwIfAborted();
    const result=await request(next,options);
    if(result.redirected||(result.status>=300&&result.status<400))
      throw invalid('Google Trends chuyển hướng lần nữa. Đã dừng lượt quét RSS.');
    return result;
  };
}

export async function rss(c,checkPermission=()=>{},links) {
  const {env,s}=c,{region}=s;
  const {DELIVERY, SOURCE_NETWORK, RSS_ENDPOINT}=env;
  const mode=config(env).mode;
  const checkConnection=()=>{
    if(c.env!==env||c.s.region!==region||env.DELIVERY!==DELIVERY||config(env).mode!==mode||
      env.SOURCE_NETWORK!==SOURCE_NETWORK||env.RSS_ENDPOINT!==RSS_ENDPOINT)
      throw waiting('Kết nối RSS đã thay đổi trong lúc chuyển hướng. Hãy quét lại.');
  };
  if(!/^[A-Z]{2}$/.test(region))throw waiting('Chọn mã vùng hai chữ in hoa, ví dụ VN.');
  if(env.DELIVERY==='mock') {
    if(typeof env.RSS_FIXTURE==='string')return parseRSS(env.RSS_FIXTURE,region,true,links);
    if(typeof env.SOURCE_FIXTURE!=='function')throw waiting('Thiếu RSS mô phỏng. Gắn RSS_FIXTURE hoặc nhập mô tả.');
  } else if(env.SOURCE_NETWORK!=='authorized') {
    throw waiting('Chưa cấp quyền đọc RSS. Có thể dùng /analyze với mô tả.');
  }
  if ((env.RSS_ENDPOINT??endpoint)!==endpoint) throw waiting('Đặt lại đúng địa chỉ RSS Google Trends.');
  const url=new URL(endpoint);
  url.searchParams.set('geo',region);
  const request=env.DELIVERY==='mock'?env.SOURCE_FIXTURE:globalThis.fetch;
  const beforeRedirect=async()=>{checkConnection();await checkPermission();checkConnection();};
  const xml=await read(url,['trends.google.com'],{xml:true,clock:()=>sourceNow(c),
    request:requestFeed(request,beforeRedirect)});
  checkConnection();
  return parseRSS(xml,region,DELIVERY==='mock',links);
}
