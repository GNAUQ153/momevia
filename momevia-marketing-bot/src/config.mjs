// Lựa chọn khả năng qua cấu hình do người vận hành kiểm soát.
export function publicURL(value,webhook=false) {
  try {
    if(typeof value!=='string'||!/^https:\/\//i.test(value)||/[\s\\?#]|\/\.{1,2}(?:\/|$)|%2e/i.test(value))return null;
    const u=new URL(value);
    const h=u.hostname;
    if (u.protocol!=='https:' || u.username || u.password || u.search || u.hash ||
      !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(h) ||
      /(?:^|\.)(localhost|local|internal|lan|home|corp|onion|invalid|nip\.io|sslip\.io|localtest\.me|lvh\.me|localtest\.cloud|home\.arpa)$/.test(h) ||
      !/^[a-zA-Z0-9/_~.-]+$/.test(u.pathname) || u.pathname.includes('//') ||
      (webhook ? !['','80','88','8443'].includes(u.port)||u.pathname==='/' : !!u.port)) return null;
    return u.href;
  } catch{return null}
}
const ids=(value,pattern)=>typeof value==='string'?value.split(',').map(s=>s.trim()).filter(s=>pattern.test(s)):[];
export function config(env) {
  const bot=String(env.BOT_ID??'');
  const secret=typeof env.BOT_SECRET==='string'?env.BOT_SECRET:'';
  const hook=publicURL(env.BOT_WEBHOOK_URL,true);
  // Có thể nhập một URL duy nhất. Nếu khai báo cả hai thì vẫn buộc khớp.
  const path=env.BOT_ROUTE??(hook?new URL(hook).pathname:null);
  const route=typeof path==='string' && /^\/[a-zA-Z0-9_/-]+$/.test(path)&&!path.includes('//') ? path : null;
  const webhook=hook&&new URL(hook).pathname===route?hook:null;
  const token=typeof env.BOT_TOKEN==='string'?env.BOT_TOKEN:'';
  const identity=/^[1-9]\d{0,15}$/.test(bot) && /^[\w-]{16,256}$/.test(secret??'') &&
    (!env.BOT_TOKEN || (/^\d+:[\w-]{30,100}$/.test(token)&&token.split(':')[0]===bot));
  const live=env.DELIVERY==='authorized' && !!token && identity && env.CONFIRMED_BOT===bot;
  const username=typeof env.BOT_USERNAME==='string'?env.BOT_USERNAME.trim().replace(/^@/,'').toLowerCase():'';
  return {bot,username,secret,identity,route,webhook,live,site:publicURL(env.MOMEVIA_PUBLIC_ORIGIN),
    confirmedChats:ids(env.CONFIRMED_CHATS,/^-?[1-9]\d{0,15}$/),
    privateMembers:ids(env.PRIVATE_MEMBERS,/^[1-9]\d{0,15}$/),
    admins:ids(env.TRUSTED_ADMINS,/^[1-9]\d{0,15}$/),
    mode:live?'authorized':env.DELIVERY==='mock'?'mock':'preview'};
}
export function privateRole(k,user){
  return k.admins.includes(user)?'admin':k.privateMembers.includes(user)?'member':null;
}
export function registration(env) {
  const {webhook,identity,secret}=config(env);
  if(!webhook || !identity) return null;
  return {url:webhook,secret_token:secret,allowed_updates:['message','callback_query'],drop_pending_updates:false};
}
export async function matchesDatabase(env){
  if(typeof env.BOT_DB?.prepare!=='function')return false;
  if(!env.BOT_DB_TAG)return true;
  try{
    return !!await env.BOT_DB.prepare('SELECT 1 FROM database_identity WHERE singleton=1 AND tag=?').bind(env.BOT_DB_TAG).first();
  }catch{return false}
}
export function capabilities(env,chat){
  const k=config(env);
  const confirmed=chat==null?k.confirmedChats.length>0:k.confirmedChats.includes(String(chat));
  const issues=[];
  if(!/^[1-9]\d{0,15}$/.test(k.bot))issues.push('BOT_ID');
  if(!/^[\w-]{16,256}$/.test(k.secret))issues.push('BOT_SECRET');
  if(env.BOT_TOKEN&&!k.identity&&!issues.length)issues.push('BOT_TOKEN và ID bot');
  return {
    identity:k.identity?'Danh tính hợp lệ về định dạng.':'Kiểm '+issues.join(', ')+'.',
    username:/^\w+$/.test(k.username)?'Có tên nhận lệnh đích danh.':'Kiểm BOT_USERNAME để nhận lệnh có @ trong nhóm.',
    webhook:!k.route?'Chưa có đường nhận hợp lệ. Kiểm BOT_WEBHOOK_URL hoặc BOT_ROUTE.':!k.webhook?
      'Kiểm URL HTTPS và đường nhận, hai đường phải khớp.':registration(env)?'URL webhook khớp tuyến cấu hình (chưa kiểm DNS).':'Đăng ký bị chặn. Kiểm HTTPS, BOT_ROUTE và danh tính. Vẫn xem trước được.',
    site:k.site?'Có liên kết website.':'Ẩn nút website. Có thể đặt MOMEVIA_PUBLIC_ORIGIN.',
    delivery:'Chế độ '+k.mode+'. '+(env.DELIVERY==='authorized'&&!k.live?'Kiểm token và CONFIRMED_BOT.':
      k.live&&!confirmed?'Chưa xác nhận nhóm nhận. Kiểm CONFIRMED_CHATS.':k.live?'Đã cho phép đích trong cấu hình. Chưa kiểm Telegram.':
      k.mode==='mock'?'Chỉ hộp nhận giả.':'Chỉ ghi bản xem trước.'),
    sources:env.DELIVERY==='mock'?'Nguồn HTTP giả.':env.SOURCE_NETWORK==='authorized'?
      'Kiểm quyền từng nguồn bằng /status.':'HTTP nguồn đang tắt. Vẫn dùng lịch và nhập tay.',
    aiAccess:env.DELIVERY!=='mock'&&env.AI_ACCESS==='authorized'?
      'AI đã mở ở hạ tầng, kiểm riêng quyền dùng RSS, hạn mức và lựa chọn nhóm.':'AI thật đang tắt ở hạ tầng.',
    admin:k.admins.length?'Đã cấu hình quản trị khởi tạo.':'Chưa có TRUSTED_ADMINS để khởi tạo nhóm.'
  };
}
export function health(env,chat){
  return Object.values(capabilities(env,chat)).join('\n');
}
