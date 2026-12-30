import {mastodonRoot,sourceGrant,pageLabel} from '../src/source-access.mjs';
import {normalizeQuery,socialDefaults,validateProvider} from '../src/sources/providers.mjs';
import {mask,safeText} from './setup-telegram.mjs';

const names=['threads','instagram','facebook','tiktok','youtube','mastodon'];
const labels=['Threads','Instagram','Facebook Page','TikTok Discovery','YouTube','Mastodon'];
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const number=value=>/^(0|[1-9]\d*)$/.test(value)&&Number.isSafeInteger(Number(value));
const list=value=>[...new Set(value.split(',').map(v=>v.trim()))];
const legacyKeys=['approved','read','storage','telegram','free','auto','aggregate','archiveGrant','derivedMetrics'];
const legacy=profile=>legacyKeys.some(k=>Object.hasOwn(profile,k));
function containsSecret(value){
  const queue=[value];
  while(queue.length){
    const row=queue.pop();
    for(const [k,v] of Object.entries(row)){
      if(/token|secret|password|credential|(?:private|api)[_-]?key|authorization/i.test(k)&&v!=='')return true;
      if(typeof v==='string'&&!safeText(v))return true;
      if(v&&typeof v==='object')queue.push(v);
    }
  }
  return false;
}

async function choose(read,log,prompt,items,allowNew=false){
  items.forEach((label,i)=>log((i+1)+'  '+label));
  const selection=await read(prompt,v=>{
    if(allowNew&&v==='m')return {index:items.length};
    if(/^[1-9]\d*$/.test(v)&&Number(v)<=items.length)return {index:Number(v)-1};
  });
  return selection.index;
}

async function editProvider(name,direct,shared,read,log){
  const profile=name==='mastodon'?{...direct}:{token:'',...direct};
  const {grant}=sourceGrant({},name,direct,shared);
  const restricted=legacy(direct);
  if(restricted)log('Hồ sơ cũ · giữ nguyên mọi cờ quyền. Không đổi định danh, nâng hạn mức hoặc gia hạn ngoài phạm vi đã cấp.');
  async function field(key,label,parse,{optional=false,display}={}){
    const prior=grant[key];
    const hint=display??(Array.isArray(prior)?prior.length+' mục':prior==null||prior===''?'chưa đặt':String(prior));
    const selected=await read(label,v=>{
      if(!safeText(v))return null;
      const value=parse(v);
      if(value!==undefined)return {value};
    },optional||prior!=null&&prior!==''?{}:null,hint);
    if(Object.hasOwn(selected,'value'))profile[key]=selected.value;
  }
  if(name==='mastodon'){
    await field('server','Máy chủ HTTPS công khai đã duyệt, không thêm đường dẫn',v=>{
      const root=mastodonRoot(v);
      if(root&&(!restricted||!direct.server||root===mastodonRoot(direct.server)))return root;
    });
  }else{
    const numeric=['instagram','facebook','tiktok'].includes(name);
    const fixed=Boolean(direct.account)&&(restricted||name==='facebook');
    if(fixed)log('Giữ tài khoản '+mask(direct.account)+'. Với Page khác chọn thêm Page mới.');
    else await field('account',name==='youtube'?'Mã dự án hạn mức, không nhập khóa':'Mã tài khoản được duyệt',
      v=>(numeric?/^\d{1,30}$/:/^[\p{L}\p{N}._@-]{1,128}$/u).test(v)?v:undefined,
      {display:direct.account?mask(direct.account):'chưa đặt'});
    if(name==='facebook')await field('label','Nhãn Page không chứa mã tài khoản, tối đa 40 ký tự',v=>
      pageLabel({...profile,label:v}),{optional:true,display:pageLabel(profile)??'bỏ qua'});
    if(name==='threads')await field('purpose','Mục đích quản lý hiện diện doanh nghiệp đã duyệt · 1 có, - để trống',
      v=>v==='1'?'manage_business_presence':v==='-'?'':undefined);
    if(['instagram','facebook'].includes(name))await field('graphVersion','Phiên bản Graph đã duyệt, dạng vXX.X',
      v=>/^v\d{1,2}\.\d$/.test(v)?v:undefined);
    const required=socialDefaults()[name]?.scopes;
    if(required)await field('scopes','Phạm vi đã duyệt · 1 cho '+required.join(', ')+' hoặc - nếu chưa có',
      v=>v==='1'?required:v==='-'?[]:undefined,{display:Array.isArray(grant.scopes)?grant.scopes.join(', ')||'rỗng':'chưa đặt'});
    if(['threads','instagram','youtube'].includes(name))await field('queries',
      (name==='instagram'?'Hashtag':'Từ khóa')+' đã duyệt, cách nhau bằng dấu phẩy, - để trống',v=>{
        if(v==='-')return [];
        const items=list(v).map(normalizeQuery);
        if(items.length<=100&&items.every(q=>q&&q.length<=160))return [...new Set(items)];
      });
    if(name==='tiktok'||name==='youtube')await field('regions','Vùng đã duyệt, mỗi mã hai chữ, cách nhau bằng dấu phẩy, - để trống',v=>{
      if(v==='-')return [];
      const items=list(v.toUpperCase());
      if(items.every(r=>/^[A-Z]{2}$/.test(r)))return items;
    },{optional:name==='youtube'});
    if(name==='youtube')log('Chỉ chọn xem khi được lưu và chuyển kết quả. Thống kê cần thêm quyền tính chỉ số dẫn xuất.');
  }
  await field('daily','Hạn mức mỗi ngày, 0 để tắt',v=>
    number(v)&&(!restricted||Number(v)<=(direct.daily??0))?Number(v):undefined);
  await field('ttlMinutes','Thời hạn lưu (phút)',v=>
    number(v)&&Number(v)>0&&(name!=='mastodon'||Number(v)<=1440)&&
    (!restricted||direct.ttlMinutes==null||Number(v)<=direct.ttlMinutes)?Number(v):undefined,{optional:name!=='mastodon'});
  return profile;
}

export async function sourceProposal({telegram,saved,read,log}){
  if(!object(saved)||containsSecret(saved)){
    log('Mẫu sai cấu trúc hoặc có trường riêng. Giữ nguyên tệp. Người vận hành chuẩn bị mẫu không chứa khóa rồi thử lại.');
    return;
  }
  log('Chỉ tạo mẫu cục bộ. Không nhập token, không gọi nguồn. Enter giữ nguyên giá trị riêng hoặc kế thừa đúng hồ sơ.');
  const chats=telegram.CONFIRMED_CHATS.split(',');
  const chat=chats.length===1?chats[0]:chats[await choose(read,log,'Chọn nhóm',chats.map(v=>'Nhóm '+mask(v)))];
  const group=telegram.BOT_ID+':'+chat;
  const index=await choose(read,log,'Chọn một nguồn',labels);
  const name=names[index];
  const old=Object.hasOwn(saved,group)?saved[group]:{};
  const provider=object(old)&&Object.hasOwn(old,name)?old[name]:{};
  const shared=saved.defaults?.[name];
  const invalid=()=>log('Cấu trúc hồ sơ nguồn không hợp lệ. Giữ nguyên mẫu, kiểm lại đúng nhóm và Page.');
  if(!object(old)||!object(provider)||Object.hasOwn(saved,'defaults')&&!object(saved.defaults))return invalid();
  let selected=provider,pages,pageIndex;
  if(name==='facebook'){
    if(Object.hasOwn(provider,'pages')&&(!Array.isArray(provider.pages)||!provider.pages.every(object)))return invalid();
    pages=[...(provider.pages??[])];
    pageIndex=!pages.length||pages.length===1&&!pages[0].account?0:await choose(read,log,'Chọn Page hiện có, m thêm Page',
      pages.map(p=>(pageLabel(p)??'Page')+' · '+(p.account?mask(p.account):'chưa đặt')),true);
    selected=pages[pageIndex]??{};
    if(!pages[pageIndex]&&pages.some(legacy))
      log('Page mới không kế thừa quyền Page cũ. Đối chiếu phạm vi cho Page mới ở hạ tầng trước khi sử dụng.');
  }
  const profile=await editProvider(name,selected,shared,read,log);
  if(pages){
    if(pages.some((p,i)=>i!==pageIndex&&p.account===profile.account))return log('Page đã có trong nhóm. Chọn lại Page tương ứng.');
    pages[pageIndex]=profile;
  }
  const result={...saved,[group]:{...old,[name]:pages?{...provider,pages}:profile}};
  const {grant}=sourceGrant({},name,profile,shared);
  log('@'+telegram.BOT_USERNAME+' · nhóm '+mask(chat)+' · '+labels[index]+
    (pages?' '+(pageLabel(profile)??''):'')+' · '+(profile.account?mask(profile.account):'máy chủ đã nhập')+
    ' · '+(profile.daily??0)+' lượt/ngày · '+(profile.ttlMinutes??'thời hạn mặc định'));
  if(!grant.daily)log('Chưa có hạn mức. Nguồn vẫn tắt.');
  if(name!=='mastodon'){
    try{validateProvider(name,grant)}catch(error){log('Người vận hành · '+error.message)}
    if(grant.queries?.length===0||grant.regions?.length===0)log('Danh sách trống. Chưa cấp truy vấn hoặc vùng.');
    log('Chưa xác minh khóa và quyền. Quản trị hạ tầng đặt khóa tại kho Secrets. Không thay toàn bộ hồ sơ đang dùng bằng mẫu này.');
  }
  return result;
}
