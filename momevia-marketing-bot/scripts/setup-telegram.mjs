import {config,registration} from '../src/config.mjs';
import {identity,marketingAdminPath} from '../src/admin-grants.mjs';

export const yes=value=>/^(y|yes|có|co|đồng ý|dong y)$/iu.test(value);
export const mask=value=>{
  const text=String(value).replace(/[\p{Cc}\p{Cf}]/gu,'');
  return '…'+text.slice(Math.max(1,text.length-3));
};
export const safeText=value=>typeof value==='string'&&!/[\p{Cc}\p{Cf}]|\d+:[\w-]{20,}|(?:token|secret|api[_-]?key|password)\s*[:=]|bearer\s+\S+|sk-[\w-]{18,}/iu.test(value);
export const validId=(value,pattern=identity)=>typeof value==='string'&&pattern.test(value)&&Number.isSafeInteger(Number(value));
export const group=/^-[1-9]\d{0,15}$/;
export const webhook=value=>{
  const target=config({BOT_WEBHOOK_URL:value});
  return target.route===marketingAdminPath?null:target.webhook;
};

export function botDetails(value){
  if(!value||Object.hasOwn(value,'ok')&&value.ok!==true)return null;
  const bot=value.result??value;
  if(bot?.is_bot!==true||!Number.isSafeInteger(bot.id)||!identity.test(String(bot.id))||
    typeof bot.username!=='string'||!/^\w{1,32}$/.test(bot.username))return null;
  return {BOT_ID:String(bot.id),BOT_USERNAME:bot.username};
}

// Không nhận URL API từ người dùng. Không chuyển tiếp lỗi HTTP có thể chứa đường dẫn mang token.
async function telegram(request,token,method,body={}){
  try{
    const response=await request('https://api.telegram.org/bot'+token+'/'+method,{
      method:'POST',redirect:'error',signal:AbortSignal.timeout(8000),
      headers:{'Content-Type':'application/json'},body:JSON.stringify(body)
    });
    if(!response.ok||response.redirected)return null;
    const data=await response.json();
    return data?.ok===true?data.result:null;
  }catch{return null}
}

async function approvedConnection({ask,log,credentials=()=>process.env,request=globalThis.fetch},expected){
  if(!yes(await ask('Bạn có quyền kiểm bot'+(expected?' @'+expected.BOT_USERNAME:'')+'? Gửi BOT_TOKEN có sẵn tới api.telegram.org để đọc getMe? [y/N]')))return null;
  const token=credentials().BOT_TOKEN;
  if(typeof token!=='string'||!/^\d+:[\w-]{30,100}$/.test(token)||expected&&token.split(':')[0]!==expected.BOT_ID){
    log('Thiếu kết nối hoặc khóa không khớp bot. Người vận hành kiểm BOT_TOKEN trong kho được cấp rồi thử lại.');
    return null;
  }
  const bot=botDetails(await telegram(request,token,'getMe'));
  if(!bot||bot.BOT_ID!==token.split(':')[0]||expected&&bot.BOT_USERNAME.toLowerCase()!==expected.BOT_USERNAME.toLowerCase()){
    log('Không xác minh được getMe. Kiểm ID, loại bot và username trước khi tiếp tục.');
    return null;
  }
  log('Đã xác minh @'+bot.BOT_USERNAME+' · '+mask(bot.BOT_ID)+' · '+new Date().toISOString());
  return {bot,token};
}

export async function identifyBot(options,expected){
  return (await approvedConnection(options,expected))?.bot??null;
}

export async function discoverGroup(profile,read,options){
  const {ask,log,request=globalThis.fetch}=options;
  const connection=await approvedConnection(options,profile);
  if(!connection)return null;
  if(!yes(await ask('Chỉ dành cho bot mới. Xác nhận có quyền đọc, không có tiến trình nhận khác và đã duyệt tài khoản khởi tạo. Gửi khóa tới api.telegram.org kiểm getWebhookInfo rồi đọc một lần getUpdates khi chưa có webhook? [y/N]')))return null;
  const hook=await telegram(request,connection.token,'getWebhookInfo');
  if(hook?.url!==''){
    log('Đã có webhook hoặc chưa xác minh được. Không đọc update. Kiểm /start qua Worker hoặc dùng nhóm đã xác minh.');
    return null;
  }
  const updates=await telegram(request,connection.token,'getUpdates',{timeout:0});
  const choices=new Map();
  for(const update of Array.isArray(updates)?updates:[]){
    const m=update?.message;
    if(!Number.isSafeInteger(update?.update_id)||update.update_id<0||!m||m.sender_chat||m.forward_origin||
      m.from?.is_bot!==false||!Number.isSafeInteger(m.from.id)||!profile.TRUSTED_ADMINS.split(',').includes(String(m.from.id))||
      !['group','supergroup'].includes(m.chat?.type)||!Number.isSafeInteger(m.chat.id)||m.chat.id>=0||
      !Number.isSafeInteger(m.message_thread_id??0)||(m.message_thread_id??0)<0||
      typeof m.text!=='string'||m.text.trim().toLowerCase()!=='/start@'+connection.bot.BOT_USERNAME.toLowerCase())continue;
    const item={chat:String(m.chat.id),member:String(m.from.id),topic:m.message_thread_id??0};
    choices.set(JSON.stringify(item),item);
  }
  const rows=[...choices.values()];
  if(!rows.length){
    log('Chưa có gợi ý hợp lệ. Người được duyệt gửi /start@'+profile.BOT_USERNAME+' trong nhóm hoặc nhập tay sau khi đối chiếu.');
    return null;
  }
  log('Lệnh gửi đích danh qua Telegram chỉ gợi ý nhóm. Cần xác minh riêng quyền Admin và chủ đề trên Worker.');
  rows.forEach(({chat,member,topic},i)=>log((i+1)+'  Nhóm '+mask(chat)+' · người gửi '+mask(member)+' · chủ đề '+(topic||'chung')));
  return read('Xác nhận số nhóm đã đối chiếu',v=>/^[1-9]\d*$/.test(v)&&rows[Number(v)-1]);
}

export async function inspectWebhook(profile,options){
  const {ask,log,request=globalThis.fetch,credentials=()=>process.env,unchanged}=options;
  const expected=webhook(profile.BOT_WEBHOOK_URL);
  if(!expected)return 'unknown';
  const connection=await approvedConnection(options,profile);
  if(!connection)return 'unknown';
  if(!yes(await ask('Dùng kết nối vừa xác minh đọc getWebhookInfo tại api.telegram.org, đối chiếu với phiếu hiện tại? [y/N]')))return 'unknown';
  const {token}=connection;
  const check=async()=>{
    const info=await telegram(request,token,'getWebhookInfo');
    if(typeof info?.url!=='string')return 'unknown';
    return info.url===''?'empty':webhook(info.url)===expected?'match':'conflict';
  };
  const state=await check();
  const labels={empty:'Chưa có webhook.',match:'Webhook khớp đích. Kiểm riêng việc nhận lệnh.',
    conflict:'Webhook khác đích. Dừng và đối chiếu với chủ sở hữu.',unknown:'Chưa kiểm được webhook. Người vận hành kiểm kết nối rồi thử lại.'};
  log(labels[state]);
  if(state!=='empty'||!unchanged)return state;
  log('Đọc riêng .local/telegram.vars.json để đối chiếu toàn bộ đường nhận và xác nhận Worker, D1, quyền sở hữu, không có tiến trình nhận khác.');
  if(!yes(await ask('Đăng ký webhook của @'+profile.BOT_USERNAME+' tại '+new URL(expected).origin+' theo phiếu vừa kiểm? Gửi URL và BOT_SECRET cho Telegram, giữ tin chờ. [y/N]')))return state;
  const secret=credentials().BOT_SECRET;
  const body=registration({...profile,BOT_TOKEN:token,BOT_SECRET:secret});
  if(!body||body.url!==expected||!unchanged()||await check()!=='empty'||!unchanged()||
    credentials().BOT_TOKEN!==token||credentials().BOT_SECRET!==secret){
    log('Chưa đăng ký. Người vận hành kiểm khóa, phiên bản phiếu và đích hiện tại.');
    return 'unknown';
  }
  const ack=await telegram(request,token,'setWebhook',body);
  const after=await check();
  if(ack!==true||after!=='match'){
    log('Chưa rõ kết quả đăng ký. Đối chiếu lại với Telegram, không tự gửi lại.');
    return 'unknown';
  }
  log(labels.match);
  return 'registered';
}

// Chỉ dùng đầu ra của bộ đọc vận hành đã xác thực, không nhận update do người dùng dán.
export function suggestedGroups(profile,events){
  const entries=new Map();
  for(const event of events){
    if(event.bot!==profile.BOT_ID||event.webhook!==profile.BOT_WEBHOOK_URL||
      event.role!=='admin'||event.verified!==true||event.action!=='/start'||
      !profile.TRUSTED_ADMINS.split(',').includes(event.member)||!validId(event.chat,group)||
      !Number.isSafeInteger(event.topic??0)||(event.topic??0)<0)continue;
    const {chat,member,topic}=event;
    entries.set(JSON.stringify([chat,member,topic??0]),{chat,member,topic:topic??0});
  }
  return [...entries.values()];
}
