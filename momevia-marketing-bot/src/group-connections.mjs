import {config} from './config.mjs';
import {first} from './store.mjs';
import {groupAccess,rawEnvironment} from './connection-guard.mjs';
import {socialOptions} from './source-access.mjs';

export const readConnections=(db,g)=>first(db,`SELECT rev,value FROM settings_versions
  WHERE g=? AND field='connectionModes' ORDER BY rev DESC LIMIT 1`,g);

export async function bindingKey(g,key,identity){
  const bytes=new TextEncoder().encode(JSON.stringify([g,key,identity]));
  const digest=await crypto.subtle.digest('SHA-256',bytes);
  return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
}

// Một cấu hình cũ hạn chế quyền luôn thắng lựa chọn mở rộng trên giao diện.
// Khi thiếu giá trị, chỉ một quyết định đã lưu cho đúng nhóm mới được cấp quyền.
export const permits=flag=>flag==null||flag==='authorized';
export const realTarget=(env,g)=>{
  const k=config(env),[bot,chat]=g.split(':');
  return k.identity&&k.bot===bot&&!!env.BOT_TOKEN&&env.CONFIRMED_BOT===bot&&k.confirmedChats.includes(chat);
};

export function identityFor(env,key,social){
  if(key==='telegramMode')return [env.BOT_ID,env.CONFIRMED_BOT];
  if(key==='aiMode')return [env.AI_APPROVED_MODEL];
  if(key==='rssMode')return [env.RSS_ENDPOINT??'https://trends.google.com/trending/rss'];
  return social?.find(item=>item.key===key)?.binding;
}

export async function groupEnvironment(environment,g,record){
  const raw=rawEnvironment(environment);
  const row=record===undefined?await readConnections(raw.BOT_DB,g):record;
  const stored=JSON.parse(row?.value??'{}'),levels=Object.create(null);
  const keys=Object.keys(stored);
  const social=keys.some(k=>!['telegramMode','rssMode','aiMode'].includes(k))?socialOptions(raw,g):[];
  await Promise.all(keys.map(async key=>{
    const {level,binding}=stored[key],identity=identityFor(raw,key,social);
    const match=identity!=null&&binding===await bindingKey(g,key,identity);
    levels[key]=match?level:key==='telegramMode'?'preview':'off';
  }));
  if(raw.SOURCE_NETWORK!=='authorized'&&raw.DELIVERY!=='mock'){
    for(const item of social)if(item.key.startsWith('facebookMode'))levels[item.key]??='off';
  }
  const env=Object.create(raw);
  const fixed=(key,value)=>Object.defineProperty(env,key,{value});
  fixed(groupAccess,{raw,g,rev:row?.rev??0,levels,identities:Object.fromEntries(social.map(s=>[s.key,s.binding]))});
  if(raw.DELIVERY!=='mock'){
    if(levels.telegramMode)Object.defineProperty(env,'DELIVERY',{get:()=>levels.telegramMode==='authorized'&&
      permits(raw.DELIVERY)&&realTarget(raw,g)?'authorized':'preview'});
    if(levels.rssMode)Object.defineProperty(env,'SOURCE_NETWORK',{get:()=>levels.rssMode==='read'&&
      permits(raw.SOURCE_NETWORK)?'authorized':'off'});
    if(levels.aiMode){
      const get=()=>levels.aiMode==='workers'&&permits(raw.AI_ACCESS)&&permits(raw.AI_RSS_ACCESS)?'authorized':'off';
      Object.defineProperties(env,{AI_ACCESS:{get},AI_RSS_ACCESS:{get}});
    }else if(raw.AI_RSS_ACCESS==null&&levels.rssMode){
      // Việc cho phép đọc nguồn không cấp quyền chuyển dữ liệu sang AI.
      fixed('AI_RSS_ACCESS',raw.SOURCE_NETWORK??'off');
    }
  }
  return env;
}
