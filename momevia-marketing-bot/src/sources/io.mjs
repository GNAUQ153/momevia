import { publicURL } from '../config.mjs';
import { clipText } from '../text.mjs';

export class SourceError extends Error {
  constructor(state,message,waitSeconds=0,retryAt=null) {
    super(message);
    this.state=state;
    this.waitSeconds=waitSeconds;
    this.retryAt=retryAt;
  }
}
export const sourceNow=c=>c.env.CLOCK?.()??(c.env.DELIVERY==='mock'?c.now:Date.now());
export function retryTime(c,error){
  return error.retryAt??(error.waitSeconds?sourceNow(c)+Math.ceil(error.waitSeconds*1000):null);
}
export const waiting=message=>new SourceError('waiting',message);
const denied=status=>Object.assign(waiting('Kiểm tra quyền và cấp lại kết nối.'),
  {issue:status===401?'unauthorized':'forbidden'});
export const invalid=message=>new SourceError('error',message);

export const compact=value=>typeof value==='string'
  ? clipText(value.replace(/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g,' ').replace(/\s+/gu,' ').trim(),512) : '';
export const fold=value=>compact(value).toLowerCase().normalize('NFD')
  .replace(/\p{M}/gu,'').replaceAll('đ','d').replace(/[^\p{N}\p{L}]+/gu,' ').trim();

// Chỉ lưu để tham khảo. Không có đường tải URL người dùng hoặc URL trong kết quả.
const articleParams=new Set(['v','p','id','story_fbid','fbid','q','geo','post','post_id','article',
  'article_id','video_id','item_id','status_id','slug','story','story_id','video','item','status',
  'thread','thread_id','news_id','entry','entry_id','clip','clip_id','photo_id','object_id',
  'product_id','page_id','permalink','modal_id','shortcode']);
export function reference(raw) {
  try {
    const url=new URL(raw);
    if (raw.length>1500 || !publicURL(url.origin) || url.username || url.password ||
        /(?:[?&](?:access[_-]?token|key|secret|sig|authorization|password|token|auth|code)=)|(?:\d{6,}:[\w-]{20,})/i.test(raw))
      return null;
    // Giữ mã tuyến ứng dụng công khai, bỏ neo trang và chuỗi truy vấn trong phần sau #.
    if(!/^#(?:!)?\/[\w._~/-]+$/u.test(url.hash))url.hash='';
    for (const key of [...url.searchParams.keys()]) {
      const name=key.toLowerCase().replaceAll('-','_');
      if(/^(?:access_?token|key|secret|sig|authorization|password|token|auth|code|api_?key)$/.test(name))return null;
      if(!articleParams.has(name)&&!articleParams.has(name.replace(/([a-z])id$/,'$1_id')))
        url.searchParams.delete(key);
    }
    url.searchParams.sort();
    return url.href;
  } catch {return null}
}

export function parseDate(raw) {
  if (typeof raw!=='string'||!raw.trim()) return null;
  const time=Date.parse(raw);
  return Number.isFinite(time)?time:null;
}

// Bộ kết nối tự dựng URL. Không gửi lại thông tin xác thực qua liên kết phân trang.
const maxBytes=256*1024;
export async function read(url,hosts,{xml=false,request=globalThis.fetch,headers={},clock=Date.now}={}) {
  if (!hosts.includes(url.hostname) || url.protocol!=='https:' || url.port || url.username || url.password)
    throw waiting('Kiểm tra địa chỉ API được phê duyệt.');
  const abort=new AbortController();
  const timer=setTimeout(()=>abort.abort(),5000);
  try {
    const response=await request(url.href,{signal:abort.signal,redirect:'manual',headers});
    if (response.redirected || (response.status>=300 && response.status<400))
      throw invalid('Bị chuyển hướng. Kiểm tra địa chỉ nguồn.');
    if (response.status===429) {
      // Số giây tính từ lúc nhận phản hồi. Ngày HTTP đã là mốc tuyệt đối.
      const received=clock();
      const retry=response.headers.get('retry-after')?.trim();
      const until=/^\d+$/.test(retry??'')?received+Number(retry)*1000:
        retry?.endsWith('GMT')?parseDate(retry):null;
      const at=Number.isSafeInteger(until)&&Number.isFinite(new Date(until).getTime())
        ?Math.max(received,until):received+900000;
      throw new SourceError('quota','Đợi hết hạn mức rồi quét lại.',(at-received)/1000,at);
    }
    if([502,503,504].includes(response.status))
      throw new SourceError('busy','Dịch vụ đang bận. Dùng kho cũ hoặc thử lại sau.',60);
    const type=response.headers.get('content-type')?.split(';')[0].trim().toLowerCase()??'';
    const apiError=!xml && type==='application/json' && [400,401,403].includes(response.status);
    if (!apiError && [401,403].includes(response.status)) throw denied(response.status);
    if (!response.ok&&!apiError) throw invalid('Nguồn tạm lỗi. Thử quét lại sau.');
    if (!(xml?/^(application|text)\/(rss\+)?xml$/:/^application\/([\w.-]+\+)?json$/).test(type))
      throw invalid('Sai loại dữ liệu. Kiểm tra nguồn.');
    if (Number(response.headers.get('content-length'))>maxBytes || !response.body)
      throw invalid('Phản hồi rỗng hoặc quá lớn. Thu hẹp truy vấn.');
    const reader=response.body.getReader(), decoder=new TextDecoder('utf-8',{fatal:true});
    let data='',bytes=0;
    for (;;) {
      const {value,done}=await reader.read();
      if (done) break;
      if ((bytes+=value.length)>maxBytes) {
        await reader.cancel();
        throw invalid('Phản hồi quá lớn. Thu hẹp truy vấn.');
      }
      data+=decoder.decode(value,{stream:true});
    }
    data+=decoder.decode();
    if(apiError) {
      let error;
      try {error=JSON.parse(data)?.error} catch {}
      if(['quotaExceeded','dailyLimitExceeded','rateLimitExceeded'].includes(error?.errors?.[0]?.reason)||
          [4,17,32,613].includes(error?.code))
        throw new SourceError('quota','Kiểm tra hạn mức API rồi thử lại.',900);
      if([401,403].includes(response.status)||[10,190,200].includes(error?.code))
        throw denied(error?.code===190?401:response.status);
      throw invalid('Kiểm tra tham số và phiên bản API.');
    }
    return xml?data:JSON.parse(data);
  } finally {
    clearTimeout(timer);
    abort.abort();
  }
}
