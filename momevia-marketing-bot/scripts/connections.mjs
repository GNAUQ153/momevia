import {socialDefaults} from '../src/sources/providers.mjs';
import {randomBytes, randomUUID} from 'node:crypto';
import {lstatSync, mkdirSync, readFileSync, renameSync, writeFileSync, unlinkSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {isDeepStrictEqual} from 'node:util';
import {publicURL} from '../src/config.mjs';
import {botDetails,discoverGroup,group,identifyBot,inspectWebhook,mask,safeText,validId,webhook,yes} from './setup-telegram.mjs';
import {basePermissions, optionalPermissions, marketingAdminPath, parseGrants, identity, validActor} from '../src/admin-grants.mjs';
import {grantProposal,operatorGuidance} from './setup-grants.mjs';

export function socialTemplate(){
  const grant={daily:0,account:'',token:''};
  return {
    defaults:socialDefaults(),
    '<bot_id>:<chat_id>':{
      threads:{...grant,queries:[]},
      instagram:{...grant,queries:[]},
      facebook:{pages:[{...grant}]},
      tiktok:{...grant,regions:[]},
      youtube:{...grant,queries:[]},
      mastodon:{server:'',daily:0,ttlMinutes:0}
    }
  };
}

const local = fileURLToPath(new URL('../.local', import.meta.url));
const split = text => [...new Set(text.split(',').map(value => value.trim()))];
const ids = (text, pattern) => {
  const values = split(text);
  return values.every(id => pattern.test(id) && Number.isSafeInteger(Number(id))) ? values.join(',') : null;
};

function profile(bot, admins, chats, webhook) {
  return {...bot, TRUSTED_ADMINS:admins, CONFIRMED_CHATS:chats, CONFIRMED_BOT:bot.BOT_ID,
    BOT_WEBHOOK_URL:webhook};
}

function existingProfile(data) {
  if (!data) return null;
  const bot = botDetails({id:Number(data.BOT_ID), username:data.BOT_USERNAME, is_bot:true});
  const admins = ids(String(data.TRUSTED_ADMINS),identity);
  const chats = ids(String(data.CONFIRMED_CHATS),group);
  if (!bot || !admins || !chats || !webhook(data.BOT_WEBHOOK_URL)) return null;
  const previous = profile(bot, admins, chats, data.BOT_WEBHOOK_URL);
  const legacy={...previous,DELIVERY:'preview',SOURCE_NETWORK:'off',AI_ACCESS:'off',AI_RSS_ACCESS:'off'};
  return isDeepStrictEqual(data,previous)||isDeepStrictEqual(data,legacy)?previous:null;
}

function workerOrigin(value) {
  if (!/^https:\/\/[^/?#\\\s]+\/?$/i.test(value)) return null;
  try {
    const url = new URL(value);
    if (url.username || url.password || !publicURL('https://'+url.hostname)) return null;
    return url.origin;
  } catch { return null; }
}

function adminSettings(origin, grants, key) {
  return {
    site:{MARKETING_ADMIN_URL:origin + marketingAdminPath, MARKETING_ADMIN_KEY:key},
    worker:{MARKETING_ADMIN_KEY:key, MARKETING_ADMIN_GRANTS:JSON.stringify(grants)}
  };
}

function existingAdmin(data) {
  const key = data?.site?.MARKETING_ADMIN_KEY;
  const url = data?.site?.MARKETING_ADMIN_URL;
  const grants = parseGrants(data?.worker?.MARKETING_ADMIN_GRANTS);
  if (!grants || typeof url !== 'string' || !url.endsWith(marketingAdminPath) ||
      typeof key !== 'string' || !/^[A-Za-z0-9_-]{43,256}$/.test(key)) return null;
  const origin = workerOrigin(url.slice(0,-marketingAdminPath.length));
  if (!origin || data.worker.MARKETING_ADMIN_KEY !== key) return null;
  if(grants.some(row=>!validId(row.chat,group)||!validId(row.member)||!safeText(row.actor)||!safeText(row.label)||
    row.label.includes(key)||row.actor.includes(key)))return null;
  return {origin, grants, key, binding:data.binding};
}

async function telegramProfile(read, previous, log, options) {
  const bot = await read('JSON getMe của bot'+(options?' hoặc t để kiểm qua Telegram':''), async text=>{
    if(options&&text==='t')return identifyBot(options);
    try{return botDetails(JSON.parse(text))}catch{return null}
  }, previous && {
    BOT_ID:previous.BOT_ID, BOT_USERNAME:previous.BOT_USERNAME
  }, previous?.BOT_USERNAME);
  if (bot.BOT_ID !== previous?.BOT_ID) previous = null;
  const admins = await read('ID quản trị Telegram, cách nhau bằng dấu phẩy', text => ids(text,identity), previous?.TRUSTED_ADMINS,previous&&split(previous.TRUSTED_ADMINS).map(mask));
  const chats = await read('ID nhóm có dấu âm, cách nhau bằng dấu phẩy'+(options?' hoặc g để tìm qua Telegram':''),async text=>{
    if(text!=='g'||!options)return ids(text,group);
    const found=await discoverGroup({...bot,TRUSTED_ADMINS:admins},read,options);
    return found&&split([previous?.CONFIRMED_CHATS,found.chat].filter(Boolean).join(',')).join(',');
  },previous?.CONFIRMED_CHATS,previous&&split(previous.CONFIRMED_CHATS).map(mask));
  const url = await read('URL HTTPS đầy đủ của webhook, gồm đường nhận',webhook,previous?.BOT_WEBHOOK_URL,
    previous&&new URL(previous.BOT_WEBHOOK_URL).origin+'/…');
  log('Bot @'+bot.BOT_USERNAME+' · nhóm '+split(chats).map(mask)+' · quản trị '+split(admins).map(mask)+' · '+new URL(url).origin);
  return profile(bot,admins,chats,url);
}

async function marketingProfile(read, previous, log, telegram) {
  const suggested=telegram&&new URL(telegram.BOT_WEBHOOK_URL).origin;
  const origin = await read('URL gốc HTTPS của Worker', workerOrigin, previous?.origin??suggested);
  const sameWorker = previous?.origin === origin;
  if(sameWorker&&previous.binding!=null&&telegram&&previous.binding!==telegram.BOT_ID)
    throw Error('Khác bot trên cùng Worker. Kiểm lại hai phiếu, không dùng lại khóa hay danh sách quyền.');
  const grants = sameWorker ? [...previous.grants] : [];
  const actor = await read('user.id của Admin Momevia', value => safeText(value)&&validActor(value) && value);
  const compatible=origin===suggested&&(!previous||sameWorker&&previous.binding===telegram.BOT_ID);
  const single=compatible&&!telegram.CONFIRMED_CHATS.includes(',')?telegram.CONFIRMED_CHATS:null;
  const chat = await read('ID nhóm Telegram có dấu âm', value => validId(value,group) && value,single,single&&mask(single));
  const index = grants.findIndex(row => row.actor === actor && row.chat === chat);
  const old = grants[index];
  const id = await read('Bí danh riêng cho nhóm của tài khoản này (chữ, số, - hoặc _)', value =>
    /^[A-Za-z0-9_-]{1,128}$/.test(value) && !grants.some(row => row !== old && row.actor === actor && row.id === value) && value, old?.id);
  const label = await read('Tên nhóm hiển thị', value => value.length <= 120 && safeText(value) && value, old?.label);
  const hint=old?.member??(single===chat&&!telegram.TRUSTED_ADMINS.includes(',')?telegram.TRUSTED_ADMINS:null);
  const member = await read('ID quản trị Telegram của nhóm', value => validId(value) && value,hint,hint&&mask(hint));
  const topic = await read('ID chủ đề, nhập 0 cho kênh chung', value =>
    /^(0|[1-9]\d*)$/.test(value) && Number.isSafeInteger(Number(value)) && value, String(old?.topic ?? 0));
  const extra = await read('Quyền bổ sung ('+optionalPermissions.join(', ')+'), nhập - để chỉ xem tổng quan', text => {
    if (text === '-') return [];
    const values = split(text);
    return values.every(name => optionalPermissions.includes(name)) && values;
  }, old?.permissions.filter(p => optionalPermissions.includes(p)) ?? []);
  const grant = {actor, id, label, chat, member, topic: Number(topic) || null, permissions:[...basePermissions,...extra]};
  if (old) grants[index] = grant;
  else grants.push(grant);
  if (!parseGrants(JSON.stringify(grants))) throw Error('Danh sách cấp quyền không hợp lệ hoặc quá lớn. Tệp cũ vẫn giữ nguyên.');
  log(origin+' · '+(old?'Cập nhật':'Thêm')+' '+mask(actor)+' · '+label+' ('+mask(chat)+') · chủ đề '+(grant.topic ?? 'chung')+
    ' · quản trị '+mask(member)+' · '+grant.permissions.join(', '));
  log(sameWorker?'Giữ khóa và các quyền khác của Worker này.':'Tạo khóa riêng cho Worker này.');
  const data=adminSettings(origin, grants, sameWorker ? previous.key : randomBytes(32).toString('base64url'));
  if(sameWorker&&previous.binding)data.binding=previous.binding;
  else if(compatible)data.binding=telegram.BOT_ID;
  return data;
}

export function checkTelegram(options){
  const {directory=local,log}=options;
  const path=join(directory,'telegram.vars.json');
  const raw=inspect(directory,path);
  let saved;
  try{saved=existingProfile(JSON.parse(raw))}catch{}
  if(!saved)return log('Người vận hành chuẩn bị phiếu Telegram hợp lệ rồi kiểm lại.');
  return inspectWebhook(saved,{...options,unchanged:()=>inspect(directory,path)===raw});
}

export function describeProfiles(directory=local,log=console.log){
  for(const [name,parse] of [['telegram.vars.json',existingProfile],['marketing-admin.json',existingAdmin]]){
    const path=join(directory,name);
    try{
      const raw=inspect(directory,path);
      if(raw===null){log('Chưa có '+name+'. Người vận hành chuẩn bị phiếu đúng đích.');continue}
      const data=parse(JSON.parse(raw));
      if(!data)throw Error();
      const label=data.BOT_ID?'@'+data.BOT_USERNAME+' · '+split(data.CONFIRMED_CHATS).length+' nhóm':data.grants.length+' liên kết';
      log('Đã chuẩn bị trên máy · '+label+' · '+lstatSync(path).mtime.toISOString()+'. Chưa xác minh Worker.');
    }catch{log('Chưa đọc được '+name+'. Người vận hành kiểm cú pháp, cấu trúc và quyền tệp rồi thử lại.')}
  }
}

function inspect(directory, path) {
  const folder = lstatSync(directory,{throwIfNoEntry:false});
  if (folder && !folder.isDirectory()) throw Error('Thư mục .local không hợp lệ.');
  const entry = lstatSync(path,{throwIfNoEntry:false});
  if (!entry) return null;
  if (!entry.isFile() || entry.nlink !== 1 || (process.platform !== 'win32' && (entry.mode & 0o077)))
    throw Error('Kiểm tra tệp riêng trong .local và quyền đọc của chủ sở hữu.');
  return readFileSync(path,'utf8');
}

function save(directory, path, before, data) {
  mkdirSync(directory,{recursive:true,mode:0o700});
  if (inspect(directory,path) !== before) throw Error('Tệp vừa thay đổi. Chạy lại để dùng dữ liệu mới nhất.');
  const options = {flag:'wx',mode:0o600};
  const serialized = JSON.stringify(data,null,2)+'\n';
  if (before === null) return writeFileSync(path,serialized,options);
  const backup = path+'.'+randomUUID()+'.bak';
  const temp = backup+'.tmp';
  writeFileSync(temp,serialized,options);
  try {
    writeFileSync(backup,before,options);
    if(inspect(directory,path)!==before)throw Error('Tệp vừa thay đổi. Chạy lại để dùng dữ liệu mới nhất.');
    renameSync(temp,path);
  } catch (error) {
    unlinkSync(temp);
    throw error;
  }
}

export async function prepare(kind, ask, directory=local, log=console.log, options) {
  const sources=kind==='sources';
  const guided=kind==='connect';
  const admin = kind === 'admin'||guided;
  const name = sources?'social.template.json':admin?'marketing-admin.json':'telegram.vars.json';
  const path = join(directory,name);
  const prior = inspect(directory,path);
  let saved;
  if (prior !== null) {
    try { saved = JSON.parse(prior); } catch { /* Có thể nhập lại từ đầu. */ }
  }
  const previous = sources?null:admin ? existingAdmin(saved) : existingProfile(saved);
  if (!sources&&prior !== null && !previous) log('Không dùng được nội dung cũ. Bạn có thể nhập lại và giữ bản sao cũ.');
  const cancel = Symbol();
  async function read(label, parse, fallback, hint=fallback) {
    for (;;) {
      const input = await ask(label+(fallback != null?' ['+(String(hint)||'-')+']':'')+':');
      if (input === null) throw cancel;
      if (!input && fallback != null) return fallback;
      const value = input && await parse(input);
      if (value) return value;
      log('Giá trị chưa hợp lệ hoặc trùng. Nhập lại mục này.');
    }
  }
  try {
    log('Chỉ chuẩn bị tệp cục bộ. Không nhập token hay khóa. Nhấn Enter để dùng giá trị trong ngoặc.');
    const telegramPath=join(directory,'telegram.vars.json');
    const raw=admin||sources?inspect(directory,telegramPath):null;
    let telegram,original;
    try{original=JSON.parse(raw);telegram=existingProfile(original)}catch{}
    if((guided||sources)&&!telegram)return log('Bắt đầu ở mục 2, chuẩn bị phiếu Telegram rồi thử lại. Không thay đổi tệp.');
    if(sources){
      const {sourceProposal}=await import('./setup-sources.mjs');
      const next=await sourceProposal({telegram,saved:prior===null?{defaults:socialDefaults()}:saved,read,log});
      if(!next)return;
      if(isDeepStrictEqual(next,saved))return log('Mẫu nguồn không đổi.');
      if(!yes(await ask('Lưu mẫu không bí mật vào .local/social.template.json, giữ bản cũ nếu có? [y/N]')))throw cancel;
      if(inspect(directory,telegramPath)!==raw)throw Error('Phiếu Telegram vừa thay đổi. Chọn lại đúng nhóm.');
      save(directory,path,prior,next);
      return log('Đã chuẩn bị mẫu cục bộ. Người vận hành đối chiếu từng kết nối với kho Secrets. Kiểm lại trên web trước khi chọn mức sử dụng.');
    }
    let data,proposal;
    if(guided){
      const suggested=new URL(telegram.BOT_WEBHOOK_URL).origin;
      if(prior!==null&&!previous)return log('Cần phiếu Admin đầy đủ và hợp lệ của Worker dùng chung. Giữ nguyên tệp cũ.');
      if(previous&&(previous.binding&&previous.binding!==telegram.BOT_ID||previous.origin!==suggested)){
        return log('Khác bot hoặc Worker. Không dùng lại liên kết. Đối chiếu đúng hồ sơ. Với proxy, xác minh origin quản trị riêng qua npm run setup admin.');
      }
      if(previous&&!previous.binding&&!yes(await ask('Phiếu cũ chưa ghi bot. Xác nhận toàn bộ liên kết thuộc @'+telegram.BOT_USERNAME+' tại '+suggested+'? [y/N]')))throw cancel;
      if(!previous&&!yes(await ask('Bạn đã xác minh đây là liên kết đầu tiên của Worker, chưa có khóa và danh sách dùng chung? [y/N]')))throw cancel;
      const origin=previous?.origin??await read('Xác nhận origin quản trị HTTPS. Với proxy nhập origin riêng',workerOrigin,suggested);
      operatorGuidance(log);
      proposal=await grantProposal({telegram,origin,grants:previous?.grants??[],read,log,options});
      const settings=adminSettings(origin,proposal.grants,previous?.key??randomBytes(32).toString('base64url'));
      data={...saved,site:{...saved?.site,...settings.site},worker:{...saved?.worker,...settings.worker},binding:telegram.BOT_ID};
      log(previous?'Giữ khóa và các liên kết khác của Worker.':'Khóa mới chỉ dành cho lần liên kết đầu tiên.');
      if(proposal.addChat&&!yes(await ask('Bổ sung nhóm '+mask(proposal.chat)+' vào phiếu Telegram, giữ các nhóm khác? [y/N]')))throw cancel;
    }else data=admin?await marketingProfile(read,previous,log,telegram):await telegramProfile(read,previous,log,options);
    if (!isDeepStrictEqual(data,saved)) {
      if (prior !== null) log('Khi lưu, bản cũ được giữ trong .local dưới dạng .bak.');
      const confirm=guided?'Xác nhận đúng Admin, vai trò, nhóm, chủ đề, bot và Worker đã duyệt. ':'';
      if (!yes(await ask(confirm+'Lưu .local/'+name+'? [y/N]'))) throw cancel;
    }
    if(admin&&(inspect(directory,telegramPath)!==raw||inspect(directory,path)!==prior))throw Error('Tệp vừa thay đổi. Kiểm lại cả hai phiếu.');
    if(proposal?.addChat){
      save(directory,telegramPath,raw,{...original,CONFIRMED_CHATS:telegram.CONFIRMED_CHATS+','+proposal.chat});
      log('Đã bổ sung nhóm vào telegram.vars.json. Giữ nguyên mẫu nguồn và toàn bộ nhóm cũ.');
    }
    if (!isDeepStrictEqual(data,saved)) {
      save(directory,path,prior,data);
    }
    log('Đã chuẩn bị .local/'+name+'. Chưa thay đổi dịch vụ thật.');
    if(guided)log('Người vận hành đối chiếu và áp dụng riêng trên Worker và website. Sau OTP vào Thiết lập kết nối → Telegram. Chỉ thử lệnh mới khi đã được phép gửi.');
    if (!admin) {
      const sample = socialTemplate();
      for (const chat of split(data.CONFIRMED_CHATS)) sample[data.BOT_ID+':'+chat]=sample['<bot_id>:<chat_id>'];
      delete sample['<bot_id>:<chat_id>'];
      try {
        const file = join(directory,'social.template.json');
        if (!lstatSync(file,{throwIfNoEntry:false})) save(directory,file,null,sample);
        else log('Giữ nguyên social.template.json. Kiểm tra nhóm trước khi dùng mẫu cũ.');
      } catch { log('Chưa tạo được mẫu nguồn. Phiếu Telegram đã sẵn sàng.'); }
    }
  } catch (error) {
    if (error !== cancel) throw error;
    log('Đã dừng trước khi lưu.');
  }
}
