import { compact, invalid, parseDate, read, reference, SourceError, waiting } from './io.mjs';
import { clipText } from '../text.mjs';

const hosts={
  threads:'graph.threads.net',facebook:'graph.facebook.com',instagram:'graph.facebook.com',
  youtube:'www.googleapis.com',tiktok:'business-api.tiktok.com'
};
export const providerHost=name=>hosts[name];
const sites={threads:['threads.com','threads.net'],instagram:['instagram.com'],facebook:['facebook.com']};
const required={
  threads:['threads_basic','threads_keyword_search'],
  instagram:['instagram_basic','instagram_public_content_access'],
  facebook:['pages_read_engagement','pages_read_user_content'],tiktok:['discovery'],youtube:[]
};
// Dùng chung danh mục kỹ thuật cho mẫu cấu hình. Mẫu không tự xác nhận quyền.
export function socialDefaults(){
  return {
    threads:{purpose:'manage_business_presence',scopes:[...required.threads]},
    instagram:{graphVersion:'',scopes:[...required.instagram]},
    facebook:{graphVersion:'',scopes:[...required.facebook]},
    tiktok:{scopes:[...required.tiktok]}
  };
}

const malformed=()=>invalid('Dữ liệu API không đúng hợp đồng. Kiểm tra phiên bản và quyền đọc.');
const clean=value=>clipText(compact(value).replace(/(?:https?:\/\/|www\.)\S+/giu,'').replace(/@[\p{L}\p{N}_.]+/gu,'…').trim(),180);
const digits=value=>typeof value==='string' && /^\d{1,30}$/.test(value);
const cursor=value=>typeof value==='string' && /^[a-zA-Z0-9_+=/.-]{1,1024}$/.test(value)?value:null;
const array=data=>{if(!Array.isArray(data))throw malformed();return data};

function link(name,raw) {
  const url=reference(raw);
  if(!url)return null;
  const host=new URL(url).hostname;
  return sites[name].some(h=>host===h||host==='www.'+h)?url:null;
}

export function providerIssue(name,grant){
  if(name==='threads'&&grant.purpose!=='manage_business_presence')return 'purpose';
  if(!required[name].every(s=>Array.isArray(grant.scopes)&&grant.scopes.includes(s)))return 'scopes';
  if(['instagram','facebook'].includes(name)&&
    (typeof grant.graphVersion!=='string'||!/^v\d{1,2}\.\d$/.test(grant.graphVersion)))return 'version';
  if(['instagram','facebook','tiktok'].includes(name)&&!digits(grant.account))return 'account';
}

const issueText={
  purpose:'Chỉ xem Threads khi được duyệt để quản lý hiện diện doanh nghiệp (purpose).',
  scopes:'Thiếu phạm vi đọc đã duyệt (scopes). Kiểm tra quyền ứng dụng.',
  version:'Đặt phiên bản Graph API đã kiểm tra (graphVersion).',
  account:'Xác nhận mã tài khoản đúng nền tảng (account).',
};
export function validateProvider(name,grant) {
  const issue=providerIssue(name,grant);
  if(issue)throw waiting(issueText[issue]);
}

export function validate({name,grant,query,region}) {
  validateProvider(name,grant);
  if(['threads','youtube','instagram'].includes(name)&&
      (!query||!Array.isArray(grant.queries)||!grant.queries.some(value=>normalizeQuery(value)===query)))
    throw waiting('Từ khóa hoặc hashtag đã chọn chưa khớp danh sách queries được duyệt. Kiểm tra /settings.');
  if(['tiktok','youtube'].includes(name)&&!/^[A-Z]{2}$/.test(region))
    throw waiting('Kiểm tra mã vùng hai chữ in hoa (region).');
  if((name==='tiktok'||name==='youtube'&&Object.hasOwn(grant,'regions'))&&
      !(Array.isArray(grant.regions)&&grant.regions.includes(region)))
    throw waiting('Chưa xác minh vùng truy vấn (regions). Hãy nhập mô tả thủ công.');
  if(name==='youtube'&&grant.archiveGrant!==true)
    throw waiting('Thiếu quyền lưu và chuyển tiếp dài hạn (archiveGrant). Tự tìm trên YouTube bằng từ khóa của nhóm.');
}

export const normalizeQuery=value=>typeof value==='string'
  ?value.normalize('NFC').trim().replace(/^#/,'').trim():'';

export async function page(o) {
  const {name,grant,query,region,start,after,request,reserve}=o;
  const host=hosts[name];
  const headers=name==='tiktok'?{'Access-Token':grant.token}:name==='youtube'?
    {'X-Goog-Api-Key':grant.token}:{Authorization:'Bearer '+grant.token};
  const get=async(path,params)=>{
    const url=new URL('https://'+host+path);
    for(const [k,v] of Object.entries(params))if(v!=null)url.searchParams.set(k,v);
    await reserve();
    await o.check();
    const value=await read(url,[host],{headers,request,clock:o.clock});
    await o.check();
    if(!value||typeof value!=='object')throw malformed();
    if(value.error||value.code) {
      const code=value.error?.code??value.code;
      if([4,17,32,613,429,40100].includes(code))
        throw new SourceError('quota','Hạn mức API. Kiểm tra tài khoản sau thời gian nghỉ.',900);
      if([10,190,200,401,403].includes(code))throw Object.assign(waiting('Cấp lại quyền đúng tài khoản.'),
        {issue:code===401||code===190?'unauthorized':'forbidden'});
      throw malformed();
    }
    return value;
  };
  let payload,rows,scope,next=null,received;
  if(name==='tiktok') {
    payload=await get('/open_api/v1.3/discovery/trending_list/',{
      advertiser_id:grant.account,discovery_type:'HASHTAG',country_code:region,date_range:'7DAY'
    });
    if(payload.code!==0)throw malformed();
    const list=array(payload.data?.list);
    received=list.length;
    rows=list.filter(x=>digits(x?.hashtag_id)&&clean(x.hashtag_name)).map(x=>({
      id:x.hashtag_id,title:'#'+clean(x.hashtag_name),url:null,published:null
    }));
    scope='Discovery · vùng truy vấn '+region+' · 7 ngày, không phải số lượt xem tại địa phương';
  } else if(name==='youtube') {
    payload=await get('/youtube/v3/search',{part:'snippet',type:'video',q:query,order:'date',
      regionCode:region,publishedAfter:new Date(start).toISOString(),maxResults:5,pageToken:after});
    received=array(payload.items).length;
    rows=payload.items.filter(v=>/^[\w-]{11}$/.test(v?.id?.videoId??'')&&clean(v.snippet?.title))
      .map(v=>({id:v.id.videoId,title:clean(v.snippet.title),
        url:'https://www.youtube.com/watch?v='+v.id.videoId,published:parseDate(v.snippet.publishedAt)}));
    scope='Kết quả YouTube · góc nhìn người xem '+region+', chưa xác định vùng người đăng hoặc lượt xem';
    next=cursor(payload.nextPageToken);
  } else {
    const path='/'+grant.graphVersion+'/';
    if(name==='threads') {
      payload=await get('/keyword_search',{q:query,search_type:'RECENT',fields:'id,text,permalink,timestamp',
        since:Math.max(1688540400,Math.floor(start/1000)),limit:5,after});
      scope='Bài công khai theo từ khóa đã duyệt · chưa rõ vùng';
    } else if(name==='instagram') {
      const tag=await get(path+'ig_hashtag_search',{user_id:grant.account,q:query});
      const id=array(tag.data)[0]?.id;
      if(!tag.data.length)return {rows:[],next:null,scope:'Chưa tìm thấy hashtag'};
      if(!digits(id))throw malformed();
      payload=await get(path+id+'/recent_media',{user_id:grant.account,
        fields:'id,caption,permalink,timestamp',limit:5,after});
      scope='Bài theo hashtag đã duyệt · chưa rõ vùng';
    } else {
      payload=await get(path+grant.account+'/feed',{fields:'id,from{id},message,permalink_url,created_time',
        since:Math.floor(start/1000),limit:5,after});
      scope='Bài do Page đã cấp quyền đăng · chưa rõ vùng';
    }
    // Không bao giờ dùng URL hoặc token do liên kết paging.next cung cấp.
    next=payload.paging?.next?cursor(payload.paging.cursors?.after):null;
    // Bài của Page khác không thuộc phạm vi yêu cầu và không tính là dữ liệu lỗi.
    const matching=array(payload.data).filter(x=>name!=='facebook'||x?.from?.id===grant.account);
    const identifiable=matching.filter(x=>typeof x?.id==='string'&&/^[\w-]{1,80}$/.test(x.id));
    if(matching.length&&!identifiable.length)throw malformed();
    // Có mã hợp lệ nhưng không có liên kết công khai thì bỏ qua như khi xem tay.
    rows=identifiable
      .map(x=>({id:x.id,title:clean(x.text??x.caption??x.message),
        url:link(name,x.permalink??x.permalink_url),published:parseDate(x.timestamp??x.created_time)}))
      .filter(x=>x.url);
  }
  if(received&&!rows.length)throw malformed();
  if(next?.includes(grant.token))next=null;
  const unique=new Map();
  for(const item of rows) {
    if(item.published!=null&&item.published<start)continue;
    if(JSON.stringify(item).includes(grant.token))throw malformed();
    unique.set(item.url??item.id,item);
  }
  return {rows:[...unique.values()].slice(0,5),scope,next,stale:rows.length>0&&!unique.size};
}
