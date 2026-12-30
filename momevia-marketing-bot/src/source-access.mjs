import {config,publicURL} from './config.mjs';
import {groupAccess,rawEnvironment,socialNetwork} from './connection-guard.mjs';
import {waiting} from './sources/io.mjs';
import {normalizeQuery,providerHost,providerIssue} from './sources/providers.mjs';
import {secret} from './settings.mjs';

const modes=['off','manual','auto','stats'];
const flags=['approved','read','storage','telegram','free','auto','aggregate','archiveGrant','derivedMetrics'];
const technical={threads:['purpose','scopes'],instagram:['graphVersion','scopes'],
  facebook:['graphVersion','scopes'],tiktok:['scopes'],youtube:[],mastodon:[]};
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const own=(v,k)=>object(v)&&Object.hasOwn(v,k)?v[k]:undefined;
const legacy=profile=>flags.some(k=>Object.hasOwn(profile,k));
const selected=(profile,key)=>Object.hasOwn(profile,key)?profile[key]===true:!legacy(profile);
const modeKey=(name,index)=>name+'Mode'+(name==='facebook'?index:'');
export const useApprovedQueries=provider=>selected(provider,'useApprovedQueries');

function profiles(env,g){
  if(env[groupAccess]&&env[groupAccess].g!==g)throw waiting('Quyền kết nối không khớp nhóm.');
  const mock=env.DELIVERY==='mock',field=mock?'SOCIAL_FIXTURES':'BOT_SOCIAL';
  if(env[field]==null||env[field]==='')throw waiting('Thiếu '+field+'. Nhờ quản trị hạ tầng thiết lập.');
  let grants;
  try{grants=mock?env[field]:JSON.parse(env[field])}catch{throw waiting(field+' sai định dạng JSON.')}
  if(!object(grants))throw waiting(field+' phải là đối tượng cấu hình.');
  const group=own(grants,g);
  if(!object(group))throw waiting('Chưa có hồ sơ riêng theo bot và nhóm trong '+field+'.');
  return {group,defaults:own(grants,'defaults')};
}

export function sourceProfile(env,g,name){
  const {group,defaults}=profiles(env,g);
  const provider=own(group,name);
  if(!object(provider))throw waiting('Chưa có hồ sơ nguồn riêng của nhóm trong '+(env.DELIVERY==='mock'?'SOCIAL_FIXTURES':'BOT_SOCIAL')+'.');
  return {provider,shared:own(defaults,name)};
}

// Hồ sơ cũ có giới hạn riêng cho từng nguồn và từng Page. Mức của giao diện
// chỉ có thể hạ quyền đã cấp. Hỗ trợ hồ sơ đọc cũ chưa có cờ read riêng.
function ceiling(name,p){
  if(!legacy(p))return 'stats';
  const manual=p.approved===true&&(p.read===true||!Object.hasOwn(p,'read'))&&
    p.storage===true&&p.telegram===true&&p.free===true&&(name!=='youtube'||p.archiveGrant===true);
  const auto=manual&&p.auto===true;
  const stats=auto&&p.read===true&&p.aggregate===true&&(name!=='youtube'||p.derivedMetrics===true);
  return stats?'stats':name==='mastodon'?'off':auto?'auto':manual?'manual':'off';
}

function selection(env,name,profile,index){
  const key=modeKey(name,index),max=ceiling(name,profile);
  const options=name==='mastodon'&&max==='stats'?['off','stats']:modes.slice(0,modes.indexOf(max)+1);
  const request=own(env[groupAccess]?.levels,key);
  // Một Page đã chọn chỉ cấp quyền mạng cho đúng Page đó, kể cả khi danh sách
  // được bổ sung trong lúc đang xử lý. Hồ sơ cũ vẫn cần quyền mạng cũ của nó.
  const prior=env.DELIVERY==='mock'||rawEnvironment(env).SOURCE_NETWORK==='authorized';
  const value=request===undefined?(prior&&legacy(profile)?max:'off'):options.includes(request)?request:'off';
  return {key,options,value,max};
}

function merge(name,direct,shared){
  const keys=selected(direct,'useDefaults')&&object(shared)?
    technical[name].filter(k=>!Object.hasOwn(direct,k)&&Object.hasOwn(shared,k)):[];
  return {grant:{...Object.fromEntries(keys.map(k=>[k,shared[k]])),...direct},inherited:keys.length>0};
}

export function sourceGrant(env,name,direct,shared,index=1){
  if(!object(direct))throw waiting('Mục Page cần một hồ sơ riêng của nhóm.');
  const {grant,inherited}=merge(name,direct,shared);
  const choice=selection(env,name,direct,index);
  const {value,key}=choice,access=env[groupAccess];
  const identity=own(access?.identities,key);
  if(value!=='off'&&(!legacy(direct)||identity!=null)){
    if(technicalIssue(name,grant))throw waiting('Kiểm tra thông số kỹ thuật và giới hạn của kết nối.');
    if(identity!=null&&identity!==binding(env,access.g,name,direct,grant,choice))
      throw waiting('Kết nối đã thay đổi. Xác nhận lại quyền cho đúng nguồn.');
  }
  const manual=value!=='off',auto=value==='auto'||value==='stats',stats=value==='stats';
  const effective={...grant,approved:manual,read:manual,storage:manual,telegram:manual,free:manual,auto,aggregate:stats};
  if(name==='youtube')Object.assign(effective,{archiveGrant:manual,derivedMetrics:stats});
  return {grant:effective,inherited};
}

export function mastodonRoot(server){
  const root=publicURL(server);
  return root&&new URL(root).pathname==='/'?root:null;
}

const nonempty=v=>typeof v==='string'&&v.trim().length>0&&!/[\r\n\0]/.test(v);
export function pageLabel(profile){
  const value=profile?.label;
  if(!nonempty(value))return;
  const label=value.trim().normalize('NFC');
  if(!/^[\p{L}][\p{L}\p{M} 0-9-]{0,39}$/u.test(label)||/\d{5}/.test(label)||secret(label)||
    [profile.account,profile.token].some(v=>nonempty(v)&&label.includes(v)))return;
  return label;
}

function technicalIssue(name,p){
  if(!p)return 'profile';
  if(name==='mastodon'){
    if(!mastodonRoot(p.server))return 'server';
    if(!Number.isSafeInteger(p.ttlMinutes)||p.ttlMinutes<1||p.ttlMinutes>1440)return 'ttl';
  }else{
    if(!nonempty(p.account))return 'account';
    if(p.token==null||p.token==='')return 'tokenMissing';
    if(!nonempty(p.token)||!(/^[\x21-\x7e]+$/).test(p.token)||p.account===p.token)return 'tokenFormat';
    if(p.ttlMinutes!=null&&(!Number.isSafeInteger(p.ttlMinutes)||p.ttlMinutes<=0))return 'ttl';
  }
  if(!Number.isSafeInteger(p.daily)||p.daily<1)return 'daily';
  if(['threads','instagram','youtube'].includes(name)&&(!Array.isArray(p.queries)||!p.queries.length||
      p.queries.length>100||!p.queries.every(v=>nonempty(v)&&v.length<=160&&normalizeQuery(v))))return 'queries';
  if((name==='tiktok'||name==='youtube'&&Object.hasOwn(p,'regions'))&&
      (!Array.isArray(p.regions)||!p.regions.length||!p.regions.every(v=>typeof v==='string'&&/^[A-Z]{2}$/.test(v))))return 'region';
  if(name!=='mastodon')return providerIssue(name,p);
}

function limitIssue(name,p){
  if(p.approved!==true||p.read===false)return 'access';
  if(p.storage!==true)return 'storage';
  if(p.telegram!==true)return 'forwarding';
  if(p.free!==true)return 'free';
  if(name==='youtube'&&p.archiveGrant!==true)return 'archive';
  if(p.auto!==true)return 'auto';
  if(p.read!==true)return 'access';
  if(p.aggregate!==true)return 'aggregate';
  if(name==='youtube'&&p.derivedMetrics!==true)return 'derived';
}

// Dùng chế độ gốc nhất quán cả khi đọc hồ sơ và sau khi áp dụng lựa chọn của nhóm.
// Chỉ lấy các trường định danh và phạm vi. Không đưa token hay cả hồ sơ vào đây.
function binding(env,g,name,direct,p,choice){
  const list=v=>Array.isArray(v)?v.filter(nonempty):null;
  const target=name==='mastodon'?[mastodonRoot(p.server)]:[providerHost(name),p.account,
    ...technical[name].map(k=>k==='scopes'?list(p.scopes):p[k]),list(p.queries),list(p.regions)];
  return JSON.stringify(['source-v1',g,config(rawEnvironment(env)).mode,choice.key,target,
    p.daily,p.ttlMinutes,legacy(direct),choice.max,selected(direct,'useDefaults'),useApprovedQueries(direct)]);
}

export function socialOptions(env,g){
  let group,defaults;
  try{({group,defaults}=profiles(env,g))}catch{}
  const options=[],mode=config(env).mode;
  function add(name,direct,index=1){
    const key=modeKey(name,index),head=['source-v1',g,mode,key];
    const p=object(direct)?merge(name,direct,own(defaults,name)).grant:null;
    const issue=technicalIssue(name,p);
    const label=name==='facebook'?pageLabel(p):undefined;
    if(issue){
      options.push({key,value:'off',options:['off'],reason:'missing',issue,pageLabel:label,binding:JSON.stringify([...head,'missing'])});
      return;
    }
    const choice=selection(env,name,direct,index);
    const active=mode==='mock'||socialNetwork(env,name);
    options.push({key,value:active?choice.value:'off',options:choice.options,binding:binding(env,g,name,direct,p,choice),
      pageLabel:label,...(choice.max==='stats'?{}:{reason:'locked',issue:limitIssue(name,p)})});
  }
  for(const name of Object.keys(technical)){
    const provider=own(group,name);
    if(name!=='facebook'){add(name,provider);continue}
    const pages=own(provider,'pages');
    if(!Array.isArray(pages)||!pages.length)add(name,null);
    else for(let i=0;i<pages.length;i++)add(name,pages[i],i+1);
  }
  return options;
}
