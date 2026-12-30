import { first, run } from './store.mjs';
import { defaults } from './settings.mjs';
import { applyChoices, script } from './content.mjs';
import {connectionGuard} from './connection-guard.mjs';

// Đơn vị micro USD cho 1 triệu token, làm tròn lên theo cả giá niêm yết
// và Neurons. Khi chưa có usage, giữ mức dự trù theo toàn cửa sổ model.
const prices = {
  '@cf/meta/llama-3.3-70b-instruct-fp8-fast': {context:24000, input:294000, output:2254000},
  '@cf/google/gemma-4-26b-a4b-it': {context:256000, input:101000, output:301000, chat:true},
};
const version = 'vi-3';
const maxTokens = 160;
const dayMs = 86400000;
const date = t=>new Date(t).toISOString().slice(0,10);
const period = t=>date(t).slice(0,7);
const usd = micro=>(micro/1000000).toFixed(6)+' USD';
const cost = (price,input,output)=>Math.ceil((input*price.input+output*price.output)/1e6);
const fallback = msg=>({ai:'Mẫu nội bộ · '+msg});
const valid = n=>Number.isSafeInteger(n) && n>0;
const integer = n=>typeof n==='number'?n:typeof n==='string'&&/^\d+$/.test(n)?Number(n):NaN;
const clock = c=>c.env.CLOCK?.() ?? (c.s.ai==='workers'?Date.now():c.now);

const options = {
  hook: {
    hen:'Lịch ai cũng kín, một tấm thiệp có giúp mình chốt ngày gặp không?',
    mung:'Bạn muốn người ấy đọc câu gì đầu tiên khi mở thiệp?',
    tang:'Nếu gửi được một bất ngờ qua đường link, bạn sẽ gửi gì?',
  },
  cta: {
    hen:'Chọn ngày hẹn rồi gửi lời mời cho hội bạn.',
    mung:'Viết lời chúc của bạn và gửi thiệp đến người thương.',
    tang:'Tạo một món quà tương tác và chia sẻ bằng link hoặc QR.',
  },
  copy: {
    hen:'Mở nhóm chat, nhìn những lần lỡ hẹn. Lần này, thử chọn ngày rồi gửi một tấm thiệp mời nhé.',
    mung:'Một lời chúc có thể rất ngắn. Hãy dành chút thời gian viết điều chỉ hai người hiểu.',
    tang:'Có những món quà không cần gói. Thử gửi một lời nhắn bất ngờ trong tấm thiệp của bạn.',
  },
};

// Chỉ gửi mã danh mục từ bảng cố định. Không gửi tiêu đề, URL, ghi chú,
// số liệu, ID, ngân sách hoặc hồ sơ nhóm ra khỏi Worker.
function classify(text) {
  const t=text.normalize('NFKC').toLowerCase();
  if (/sinh nhật|chúc|kỷ niệm|năm mới|tết|tốt nghiệp/u.test(t))return 'mung';
  if (/tặng|quà|bất ngờ|valentine/u.test(t))return 'tang';
  if (/tụ họp|đám cưới|họp lớp|gặp|hẹn|mời/u.test(t))return 'hen';
  return 'khac';
}
function payload(item,draft) {
  const channel=['tiktok','reels','threads','facebook','shorts','design','development'].includes(draft.channel)?draft.channel:'nhap';
  return {topic:classify(item.title), channel, alternative:!!(draft.variant%2)};
}
function request(price,input) {
  return {
    messages:[
      {role:'system',content:'Chọn cách diễn đạt tiếng Việt cho thiệp. Chỉ trả JSON gồm hook, cta, copy. Mỗi trường là một mã hen (mời gặp), mung (chúc mừng), tang (quà tặng). Mã khac cần chọn theo kênh. Dùng một chủ đích nhất quán cho cả ba trường. Nếu alternative đúng, chọn một góc khác vẫn đúng chủ đích. Không thêm dữ liệu.'},
      {role:'user',content:JSON.stringify(input)},
    ],
    stream:false, temperature:0.2, ...(price?.chat?{max_completion_tokens:maxTokens}:{max_tokens:maxTokens}),
  };
}
const providers = {
  mock: async (env,model,input)=>{
    if (typeof env.AI_FIXTURE==='function') return env.AI_FIXTURE(model,request(null,input));
    const pick=input.topic==='khac'?'hen':input.topic;
    return {response:{hook:pick,cta:pick,copy:pick}};
  },
  workers: (env,model,input)=>env.AI.run(model,request(prices[model],input)),
};
function parse(raw,channel) {
  let obj=raw?.response ?? raw?.choices?.[0]?.message?.content;
  if (typeof obj==='string') {
    if(obj.length>1024)return {};
    try { obj=JSON.parse(obj); } catch { return {}; }
  }
  if(!obj||typeof obj!=='object'||Array.isArray(obj))return {};
  const safe={};
  for(const field of Object.keys(options)) {
    // Giữ kịch bản đã tính thời lượng và các chỉ dẫn sản xuất của bản mẫu.
    if(field==='copy'&&!['threads','facebook'].includes(channel))continue;
    if(!Object.hasOwn(obj,field))continue;
    const id=obj[field];
    if (typeof id==='string'&&Object.hasOwn(options[field],id))safe[field]=id;
  }
  return safe;
}
function patch(choices, label) {
  const result={ai:label};
  for(const [field,id] of Object.entries(choices)){
    if (Object.hasOwn(options,field)&&typeof id==='string'&&Object.hasOwn(options[field],id))result[field]=options[field][id];
  }
  return result;
}

// Mã hợp lệ riêng lẻ vẫn có thể diễn đạt những chủ đích khác nhau.
// Khi chưa có cách chọn chắc chắn, giữ câu nội bộ cho phần chưa khớp.
function compose(draft,input,choices,label){
  const picked=patch(choices,label);
  const out=applyChoices(draft,picked);
  const topics=new Set(Object.values(choices));
  const mixed=topics.size>1;
  const expected=input.topic==='khac'?null:input.topic;
  let kept=false;
  for(const [field,id] of Object.entries(choices)){
    if(expected?expected!==id:!draft.focus||mixed){
      out[field]=field==='copy'?script(draft):draft[field];
      kept=true;
    }
  }
  if(kept)out.ai+=' · Giữ phần mẫu khi chưa khớp ý.';
  return out;
}

function capability(c,now) {
  const {env,s}=c;
  if(s.ai==='off')return {issue:'AI tắt. Có thể chọn mô phỏng trong /settings.'};
  if(!Object.hasOwn(providers,s.ai))return {issue:'Chọn off, mock hoặc workers trong /settings.'};
  if(s.ai==='mock')return {label:'AI mô phỏng',model:'mock-vi',reserve:0,accountCalls:10000,accountMicros:0};
  const model=s.aiModel, price=Object.hasOwn(prices,model)?prices[model]:null;
  if(!price || !/^\d{4}-\d\d-\d\d$/.test(env.AI_PRICES_UNTIL??'') ||
    !Number.isFinite(Date.parse(env.AI_PRICES_UNTIL)) || date(Date.parse(env.AI_PRICES_UNTIL))!==env.AI_PRICES_UNTIL ||
    date(now)>env.AI_PRICES_UNTIL) return {code:price?'aiPrice':'aiModel',issue:'Cần xác nhận lại giá và model Workers AI.'};
  if(s.freeOnly!==false)return {code:'aiFreeOnly',issue:'Chỉ dùng miễn phí. Có thể chọn AI mô phỏng.'};
  if(env.DELIVERY==='mock')return {code:'aiLocked',issue:'Hộp thử chỉ dùng mẫu hoặc AI mô phỏng.'};
  if(env.AI_ACCESS!=='authorized'||env.AI_APPROVED_MODEL!==model||typeof env.AI?.run!=='function')
    return {code:env.AI_ACCESS!=='authorized'?'aiLocked':env.AI_APPROVED_MODEL!==model?'aiModel':'aiBinding',
      issue:'Kiểm tra quyền AI trong Thiết lập kết nối, mô hình đã duyệt và binding AI.'};
  // Cho phép phê duyệt riêng việc dùng RSS đã lưu. Cấu hình cũ vẫn cần cả hai quyền.
  if((env.AI_RSS_ACCESS??env.SOURCE_NETWORK)!=='authorized')
    return {code:'aiRSS',issue:'Chưa cho phép dùng RSS đã lưu với AI. Kiểm tra Thiết lập kết nối.'};
  const accountCalls=integer(env.AI_ACCOUNT_CALLS),accountMicros=integer(env.AI_ACCOUNT_MICROS);
  if (!valid(accountCalls)||!valid(accountMicros)||!valid(s.aiBudgetMicros))
    return {code:!valid(s.aiBudgetMicros)?'aiBudget':'aiAccount',issue:'Chưa có hạn mức chi đã xác nhận. Xem /settings.'};
  return {label:'Workers AI',model,price,reserve:cost(price,price.context,maxTokens),accountCalls,accountMicros};
}
// Cùng bảng giá, trần dự trù và sổ sử dụng với reserve(). Đọc không đặt chỗ.
export async function aiReadiness({db,g,env,s,now}) {
  const cfg=capability({env,s},now);
  if(cfg.issue)return {issue:cfg.code??'aiLocked'};
  if(!s.sources.includes('rss'))return {issue:'aiRSS'};
  if(!valid(s.aiCalls))return {issue:'aiCalls'};
  const usage=await first(db,`SELECT count(*) calls,coalesce(sum(amount),0) amount,
    count(*) FILTER (WHERE g=?) localCalls,coalesce(sum(amount) FILTER (WHERE g=?),0) localAmount,
    EXISTS(SELECT 1 FROM ai_usage WHERE provider='workers' AND state IN ('busy','quota') AND expires>?) cooling,
    (SELECT count(*) FROM ai_usage WHERE provider='workers' AND created>?) recent
    FROM ai_usage WHERE provider='workers' AND period=? AND state<>'cancelled'`,g,g,now,now-60000,period(now));
  const accountAllowed=usage.calls<cfg.accountCalls && usage.amount+cfg.reserve<=cfg.accountMicros &&
    !usage.cooling && usage.recent<20;
  const issue=!accountAllowed?'aiAccount':usage.localCalls>=s.aiCalls?'aiCalls':
    usage.localAmount+cfg.reserve>s.aiBudgetMicros?'aiBudget':undefined;
  return {issue,accountAllowed};
}
export function aiCapability(env={},s=defaults,now=Date.now()) {
  const cfg=capability({env,s},now);
  if(cfg.issue)return cfg.issue;
  if(!s.sources?.includes('rss'))return 'Chưa chọn RSS trong /settings sources. Mẫu và ghi chú vẫn dùng được.';
  if(!valid(s.aiCalls))return 'Chưa cấp lượt mới. Kiểm tra /settings aiCalls. Vẫn dùng được mẫu.';
  if(cfg.reserve>Math.min(s.aiBudgetMicros,cfg.accountMicros))
    return 'Trần thấp hơn dự trù một lượt. Giữ mẫu và kiểm tra ngân sách AI.';
  return cfg.label+' · '+cfg.model+' · '+(s.ai==='mock'?'không gọi AI thật':'đủ cấu hình, chưa xác nhận quyền từ xa');
}
async function cacheKey(c,item,draft,model) {
  const {s}=c;
  // Tách dữ liệu ảnh hưởng nội dung khỏi ID dòng, tuổi thay đổi liên tục và số dư.
  const fields=['audience','goal','tone','industry','resources','seconds','people','face','budgetVnd','deadline'];
  const data=[version,model,c.g,s.campaign,c.campaignVersion,draft.campaign,draft.variant,draft.channel,s.language,s.region,
    s.brand,s.templates,fields.map(k=>[s[k],draft[k]]),draft.suggested,
    item.source,item.kind,item.title.normalize('NFC'),item.url,item.region,item.language,item.scope,
    item.published,item.published==null?item.collected:null,item.metric,item.unit,
    request(prices[model],payload(item,draft))];
  const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(data)));
  return Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('');
}

function permission(c,item,now) {
  if (c.s.ai==='mock')return {sql:'1',args:[]};
  const {g,user,s}=c;
  const args=[g,user,c.role??''];
  let sql='EXISTS (SELECT 1 FROM members WHERE g=? AND user=? AND role=?)';
  if(c.claim){
    sql+=" AND EXISTS (SELECT 1 FROM updates WHERE g=? AND user=? AND claim=? AND state='working' AND due>?)";
    args.push(g,user,c.claim,now);
  }else if(c.scheduleClaim&&c.role==='admin'){
    sql+=` AND EXISTS (SELECT 1 FROM schedules sc JOIN groups t ON sc.g=t.g AND sc.bot=t.bot
      WHERE sc.g=? AND sc.owner=? AND sc.claim=? AND sc.active=1 AND sc.paused_until<=? AND sc.lease>?
      AND (t.topic IS NULL OR (sc.target=t.target_version AND t.topic=?)))`;
    args.push(g,user,c.scheduleClaim,now,now,c.topic??null);
  }else return {sql:'0',args:[]};
  sql+=` AND EXISTS (SELECT 1 FROM evidence WHERE g=? AND id=? AND source='rss' AND kind='search'
    AND title=? AND scope NOT LIKE '%MÔ PHỎNG%' AND (region IS NULL OR region=?)
    AND COALESCE(published,collected)>=? AND collected<=?
    AND (published IS NULL OR published<=collected)
    AND published IS ? AND collected=? AND metric IS ? AND unit IS ?)`;
  args.push(g,item.id,item.title,s.region,now-s.lookbackHours*3600000,now,
    item.published??null,item.collected,item.metric??null,item.unit??null);
  for(const field of ['region','lookbackHours']){
    sql+=' AND COALESCE((SELECT value FROM settings_versions WHERE g=? AND field=? ORDER BY rev DESC LIMIT 1),?)=?';
    args.push(g,field,JSON.stringify(defaults[field]),JSON.stringify(s[field]));
  }
  sql+=` AND EXISTS(SELECT 1 FROM json_each(COALESCE(
    (SELECT value FROM settings_versions WHERE g=? AND field='sources' ORDER BY rev DESC LIMIT 1),?))
    WHERE value='rss')`;
  args.push(g,JSON.stringify(defaults.sources));
  // Bắt buộc quản trị đã áp dụng từng giới hạn trên D1, kể cả khi một bản
  // dựng nội dung cũ vẫn giữ cấu hình trong bộ nhớ.
  for(const field of ['ai','aiModel','aiBudgetMicros','aiCalls','freeOnly']){
    sql+=' AND (SELECT value FROM settings_versions WHERE g=? AND field=? ORDER BY rev DESC LIMIT 1)=?';
    args.push(g,field,JSON.stringify(s[field]));
  }
  const version=connectionGuard(c);
  return {sql:sql+' AND '+version.sql,args:[...args,...version.params]};
}

async function reserve(c,item,cfg,digest,now) {
  const {db,s,g,key}=c;
  const permit=permission(c,item,now);
  return first(db,`INSERT INTO ai_usage
    (g,provider,action,model,period,created,cache_key,reserve,amount,state,expires)
    SELECT ?,?,?,?,?,?,?,?,?,'held',?
    WHERE (SELECT COUNT(*)<? AND COALESCE(SUM(amount),0)+?<=?
      FROM ai_usage WHERE g=? AND provider=? AND period=? AND state<>'cancelled')
    AND (SELECT COUNT(*)<? AND COALESCE(SUM(amount),0)+?<=?
      FROM ai_usage WHERE provider=? AND period=? AND state<>'cancelled')
    AND (SELECT COUNT(*) FROM ai_usage WHERE provider=? AND created>?)<20
    AND NOT EXISTS (SELECT 1 FROM ai_usage WHERE provider=? AND state IN ('busy','quota') AND expires>?)
    AND NOT EXISTS (SELECT 1 FROM ai_usage WHERE g=? AND provider=? AND cache_key=? AND expires>?)
    AND ${permit.sql}
    ON CONFLICT DO NOTHING RETURNING action`,
    g,s.ai,key,cfg.model,period(now),now,digest,cfg.reserve,cfg.reserve,now+60000,
    s.aiCalls,cfg.reserve,s.ai==='mock'?0:s.aiBudgetMicros,g,s.ai,period(now),
    cfg.accountCalls,cfg.reserve,cfg.accountMicros,s.ai,period(now),s.ai,now-60000,
    s.ai,now,g,s.ai,digest,now,...permit.args);
}

async function stillAllowed(c,item,now,cfg,reserved=false) {
  if(c.s.ai==='mock')return cfg.model==='mock-vi';
  const permit=permission(c,item,clock(c));
  if(reserved){
    permit.sql+=" AND EXISTS (SELECT 1 FROM ai_usage WHERE g=? AND action=? AND provider=? AND model=? AND period=? AND state='held' AND amount=?)";
    permit.args.push(c.g,c.key,c.s.ai,cfg.model,period(now),cfg.reserve);
  }
  const lease=c.claim
    ? "SELECT due until_at FROM updates WHERE g=? AND claim=? AND state='working'"
    : 'SELECT lease until_at FROM schedules WHERE g=? AND claim=?';
  const row=await first(c.db,lease+' AND '+permit.sql,c.g,c.claim??c.scheduleClaim,...permit.args);
  const at=clock(c);
  const live=capability(c,at);
  // Khi trần thay đổi, giữ chỗ cũ không xác nhận được mức chi theo cấu hình mới.
  const sourceTime=item.published??item.collected;
  return row && row.until_at>at && sourceTime>=at-c.s.lookbackHours*3600000 && item.collected<=at
    && period(now)===period(at) && !live.issue && live.model===cfg.model
    && live.accountCalls===cfg.accountCalls && live.accountMicros===cfg.accountMicros;
}

function failure(e) {
  const code=Number(e?.code??e?.internalCode??String(e?.message).match(/\b(3036|3040|5016|5018|5035|3023|3041)\b/)?.[1]);
  const status=Number(e?.status??e?.httpCode);
  if(code===3036)return 'quota';
  if(code===3040||status===429)return 'busy';
  if(status===403||[5016,5018,5035,3023,3041].includes(code))return 'permission';
  return 'unknown';
}
const messages={
  cancelled:'Quyền hoặc thời hạn vừa thay đổi. Kiểm tra lại trước khi yêu cầu mới.',
  permission:'Chưa có quyền. Kiểm tra binding và model.',
  busy:'AI quá tải. Thử lại sau một phút.',
  quota:'Đã hết hạn mức ngày. Kiểm tra lại sau 00:00 UTC.',
  unknown:'Chưa rõ kết quả AI. Giữ dự trù để đối soát, không tự gọi lại.',
  discarded:'Quyền, nguồn hoặc thời hạn đã đổi trong lúc chờ. Giữ nội dung mẫu và đối soát lượt đã dùng.',
  invalid:'Không có lựa chọn hợp lệ. Kiểm tra lại model.',
};
async function invoke(c,cfg,input) {
  let timer;
  try {
    const response=await Promise.race([
      providers[c.s.ai](c.env,cfg.model,input),
      new Promise((_,reject)=>{
        const ms=c.s.ai==='mock'?c.env.AI_MOCK_TIMEOUT_MS??4000:4000;
        timer=setTimeout(()=>reject(Error('timeout')),ms);
      }),
    ]);
    const choices=parse(response,input.channel);
    return {choices,usage:response?.usage,state:Object.keys(choices).length?'ok':'invalid'};
  } catch(e){return {state:failure(e),usage:e?.usage}}
  finally {clearTimeout(timer)}
}

async function settle(c,item,cfg,output,now) {
  const {g,key,db,s}=c;
  const {choices,state,usage}=output;
  const input=usage?.prompt_tokens, generated=usage?.completion_tokens;
  const measured=!!cfg.price&&valid(input)&&Number.isSafeInteger(generated)&&generated>=0
    && input<=cfg.price.context&&generated<=maxTokens;
  const amount=measured ? cost(cfg.price,input,generated) : cfg.reserve;
  const expires=state==='quota'?Math.floor(now/dayMs+1)*dayMs:now+(state==='ok'?6*3600000:60000);
  // Câu ghi chốt cả trạng thái lẫn quyền dùng lựa chọn trên một ảnh DB.
  // Phản hồi đã nhận luôn được tính theo usage, kể cả khi chỉ còn quyền đối soát.
  const check=state==='ok'&&s.ai==='workers'?permission(c,item,now):{sql:'1',args:[]};
  const result=await first(db,`UPDATE ai_usage SET
    (state,choices,expires)=(SELECT CASE WHEN allowed THEN ? ELSE 'discarded' END,
      CASE WHEN allowed THEN ? ELSE NULL END,CASE WHEN allowed THEN ? ELSE ? END
      FROM (SELECT (${check.sql}) AS allowed)),
    amount=?,input_tokens=?,output_tokens=?
    WHERE g=? AND provider=? AND action=? AND state='held' RETURNING state`,
    state,choices&&state==='ok'?JSON.stringify(choices):null,expires,now+60000,...check.args,
    amount,measured?input:null,measured?generated:null,g,s.ai,key);
  if(!result)throw Error('Chưa ghi nhận đối soát.');
  return result.state;
}

async function totals(c,now,cfg) {
  const level=Number(c.env.AI_ACCOUNT_ALERT_PERCENT??80);
  const alert=c.s.ai==='workers'&&!cfg.issue&&Number.isInteger(level)&&level>0&&level<=100;
  return first(c.db,`SELECT COUNT(*) n,COALESCE(SUM(amount),0) spent,COALESCE(SUM(hits),0) hits,
    COALESCE(SUM(CASE WHEN input_tokens IS NULL THEN amount ELSE 0 END),0) held,
    COALESCE(SUM(input_tokens),0) tin,COALESCE(SUM(output_tokens),0) tout,
    CASE WHEN ? THEN (SELECT COUNT(*)>=? OR COALESCE(SUM(amount),0)>=?
      FROM ai_usage WHERE provider=? AND period=? AND state<>'cancelled') ELSE 0 END accountAlert
    FROM ai_usage WHERE g=? AND provider=? AND period=? AND state<>'cancelled'`,
    Number(alert),alert?cfg.accountCalls*level/100:0,alert?cfg.accountMicros*level/100:0,
    c.s.ai,period(now),c.g,c.s.ai,period(now));
}
function near(s,t) {
  return s.alertPercent>0 && (t.accountAlert || t.n*100>=s.alertPercent*s.aiCalls ||
    s.ai==='workers'&&t.spent*100>=s.alertPercent*s.aiBudgetMicros);
}
async function warning(c,now,cfg) {
  const {db,g,key,s}=c;
  if(!s.alertsPerDay||!s.alertPercent||!near(s,await totals(c,now,cfg)))return '';
  const result=await run(db,`UPDATE ai_usage SET warned=1 WHERE g=? AND provider=? AND action=? AND warned=0 AND
    (SELECT COUNT(*) FROM ai_usage WHERE g=? AND provider=? AND warned=1 AND created>=?)<?`,
    g,s.ai,key,g,s.ai,Math.floor(now/dayMs)*dayMs,s.alertsPerDay);
  return result.meta.changes?' · Đã tới ngưỡng cảnh báo, xem /status.':'';
}

export async function enhance(c,item,draft) {
  try {
    const {db,s,g}=c;
    const cfg=capability(c,clock(c));
    if(cfg.issue)return fallback(cfg.issue);
    if(item?.source!=='rss'||item.kind!=='search'||item.stale||!s.sources.includes('rss')||
      typeof item.title!=='string'||!item.title.trim()||item.title.length>300)
      return fallback('Chỉ hỗ trợ AI với tín hiệu RSS công khai còn mới. Có thể sửa tay.');
    const at=clock(c);
    const invalid=stamp=>stamp!=null&&(!Number.isSafeInteger(stamp)||!Number.isFinite(new Date(stamp).getTime())||stamp>at);
    if(item.future||invalid(item.published)||invalid(item.collected)||
      item.published!=null&&item.collected!=null&&item.published>item.collected)
      return fallback('Mốc nguồn chưa nhất quán. Giữ bản mẫu, kiểm tra ngày đăng và thời điểm thu trước khi dùng AI.');
    if(s.ai==='workers'){
      // Nguồn đọc từ kho đã có đủ bốn trường, kể cả khi giá trị là null.
      // Với lời gọi cũ thiếu trường, lấy mốc từ đúng bản ghi trước khi tính khóa.
      if(['published','collected','metric','unit'].some(k=>!Object.hasOwn(item,k))){
        const timing=await first(db,`SELECT published,collected,metric,unit FROM evidence
          WHERE g=? AND id=? AND source='rss' AND kind='search' AND title=?`,g,item.id,item.title);
        if(!timing)return fallback('Chưa đối chiếu được tín hiệu. Vẫn dùng được mẫu.');
        item={...item,...timing};
      }
      if(invalid(item.published)||invalid(item.collected)||item.published!=null&&item.published>item.collected)
        return fallback('Mốc lưu trên nguồn không nhất quán. Hãy kiểm tra lại.');
    }
    const digest=await cacheKey(c,item,draft,cfg.model);
    const lookup=clock(c),permit=permission(c,item,lookup);
    const hit=await first(db,`UPDATE ai_usage SET hits=hits+1
      WHERE g=? AND provider=? AND cache_key=? AND model=? AND state='ok' AND expires>? AND ${permit.sql}
      RETURNING choices,expires`,g,s.ai,digest,cfg.model,lookup,...permit.args);
    if(hit){
      if(hit.expires<=clock(c)||!await stillAllowed(c,item,lookup,cfg))return fallback(messages.cancelled);
      const choices=parse({response:hit.choices},draft.channel);
      if(!Object.keys(choices).length)return fallback(messages.invalid);
      return compose(draft,payload(item,draft),choices,cfg.label+' · dùng lại từ bộ nhớ đệm');
    }
    const now=clock(c);
    if(!valid(s.aiCalls)||!await reserve(c,item,cfg,digest,now))
      return fallback('Chưa giữ được hạn mức, tác vụ trùng hoặc thiếu quyền. Xem /status rồi thử lại.');
    if(!await stillAllowed(c,item,now,cfg,true)){
      await run(db,`UPDATE ai_usage SET state='cancelled',amount=0,expires=0
        WHERE g=? AND provider=? AND action=? AND state='held'`,g,s.ai,c.key);
      return fallback(messages.cancelled);
    }
    const input=payload(item,draft);
    const output=await invoke(c,cfg,input);
    if(output.state==='ok'&&s.ai==='workers'){
      // Đã nhận phản hồi. Tài khoản vẫn cần đối soát lượt đã dùng, kể cả
      // khi nguồn, quyền hay thời hạn xử lý đã đổi trong lúc chờ.
      let usable=false;
      try{usable=await stillAllowed(c,item,clock(c),cfg)}catch{ /* vẫn thử ghi nhận usage */ }
      if(!usable){
        output.state='discarded';
        delete output.choices;
      }
    }
    const state=await settle(c,item,cfg,output,clock(c));
    const note=await warning(c,now,cfg);
    return state==='ok'?compose(draft,input,output.choices,cfg.label+note):fallback(messages[state]+note);
  } catch {
    return fallback('Chưa xác nhận được với kho AI. Kiểm tra D1 và hạn mức trước khi thử lại.');
  }
}

export async function aiStatus(c) {
  try {
    const now=clock(c),cfg=capability(c,now);
    if(c.s.ai==='off')return 'AI tắt · mẫu nội bộ. Có thể chọn mô phỏng trong /settings.';
    const t=await totals(c,now,cfg);
    // reserve áp dụng thời gian chờ chung theo nhà cung cấp. Chỉ đọc hạn chung,
    // còn trạng thái đối soát và số liệu sử dụng vẫn thuộc riêng nhóm hiện tại.
    const {state,busyUntil,quotaUntil}=await first(c.db,`SELECT
      (SELECT state FROM ai_usage WHERE g=? AND provider=? ORDER BY created DESC,rowid DESC LIMIT 1) state,
      (SELECT MAX(expires) FROM ai_usage WHERE provider=? AND state='busy' AND expires>?) busyUntil,
      (SELECT MAX(expires) FROM ai_usage WHERE provider=? AND state='quota' AND expires>?) quotaUntil`,
      c.g,c.s.ai,c.s.ai,now,c.s.ai,now);
    const model=aiCapability(c.env,c.s,now);
    const local=state==='held'?'Còn lượt giữ chỗ. Đối chiếu trước khi thử lại.':
      state==='busy'||state==='quota'?'':messages[state]??'';
    const at=clock(c);
    const waiting=[busyUntil>at?'AI quá tải.':'',quotaUntil>at?'Đã hết hạn mức ngày.':''].filter(Boolean);
    if(waiting.length)waiting.push('Dùng mẫu hoặc thử lại từ '+new Date(Math.max(busyUntil,quotaUntil)).toISOString()+'.');
    const spend=c.s.ai==='mock'?'Mô phỏng, không phát sinh lệnh tính phí.':
      `Token ghi nhận ${t.tin} vào, ${t.tout} ra. Ước tính ${usd(t.spent-t.held)}, dự trù chưa đối soát ${usd(t.held)}, trần nhóm ${usd(c.s.aiBudgetMicros)}.`;
    return [model,`Kỳ ${period(now)} UTC · ${t.n}/${c.s.aiCalls} lượt · dùng cache ${t.hits} lần.`,spend,local,waiting.join(' '),
      !c.s.aiCalls||t.n>=c.s.aiCalls?'Đã hết lượt. Vẫn dùng được bản mẫu và sửa tay.':
        near(c.s,t)?(t.accountAlert?'Đã đến ngưỡng cảnh báo tài khoản.':'Đã đến ngưỡng cảnh báo nhóm.'):''].filter(Boolean).join('\n');
  } catch{return 'Không đọc được hạn mức AI. Kiểm tra D1. Vẫn dùng được mẫu.'}
}
