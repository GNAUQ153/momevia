import { all, button, denied, first, json, once, reply, stmt } from './store.mjs';
import { clipText } from './text.mjs';
import { profileFields } from './settings-fields.mjs';

export const defaults = {
  sources: ['rss', 'calendar', 'manual'], channels: ['tiktok', 'reels', 'threads'],
  language: 'vi', region: 'VN', timezone: 'Asia/Ho_Chi_Minh', quiet: '22:00-07:00',
  scanMinutes: 60, dedupHours: 72, limit: 5, lookbackHours: 72, allowStale: true, empty: 'short',
  keywords: [], hashtags: [], industry: '', competitors: [], audience: '', goal: '', tone: '',
  resources: '', exclude: [], holidays: [], campaign: '',
  brand: 'Thiệp, quà tặng tương tác, lời mời, chia sẻ link hoặc QR', templates: [],
  seconds: null, people: null, face: null, budgetVnd: null, deadline: '',
  weights: { product: 30, audience: 20, timing: 15, goal: 15, feasibility: 10, novelty: 10 },
  alertPercent: 80, alertsPerDay: 2, ai: 'off', aiModel: '', aiBudgetMicros: 0,
  aiCalls: 0, freeOnly: true, approval: 'review', catchupMinutes: 30, mergeWeekly: false,
  trendSummary: 'off',
};
const choices = {
  sources: ['rss','calendar','manual','threads','tiktok','instagram','facebook','youtube','mastodon'],
  channels: ['tiktok','reels','threads','instagram','carousel','facebook','shorts','design','development'],
  trendSummary: ['off','daily','weekly','both'],
  ai: ['off','mock','workers'], approval: ['review','auto'], empty: ['silent','short','seasonal'],
};
const limits = {
  scanMinutes: 525600, dedupHours: 8760, limit: 20, lookbackHours: 8760,
  seconds: 86400, people: 10000, budgetVnd: 1e12, alertPercent: 100,
  alertsPerDay: 1000, aiBudgetMicros: 1e9, aiCalls: 1000000, catchupMinutes: 10080,
};
// Giải thích ngay tại trường đang xem, kể cả khi chưa cấu hình nguồn, lịch hoặc AI.
const help = {
  trendSummary:'Ghép tóm tắt Google Trends vào lịch đã bật. off tắt, daily theo ngày, weekly theo tuần, both cả hai. Không bật quét hoặc gửi.',
  sources:'Chỉ quét nguồn đã chọn và đủ quyền. [] tắt quét nguồn, vẫn thêm ghi chú bằng /analyze.',
  channels:'Kênh đầu tiên là mặc định cho một bản. Chọn kênh khác sau dấu | hoặc dùng Đổi kênh. [] giữ nháp chung. Chọn nhiều kênh không tự tăng số lượt AI hay phát tin.',
  language:'Mã ngôn ngữ mong muốn. Mẫu hiện viết tiếng Việt, chưa có dịch tự động. Có thể sửa từng câu trong /ideas.',
  region:'Mã vùng hai chữ cho RSS và bộ kết nối hỗ trợ. Không suy ra vị trí người viết từ ngôn ngữ.',
  timezone:'Múi giờ IANA cho lịch, giờ im lặng và ngày hết hạn chiến dịch. Kỳ AI dùng UTC.',
  quiet:'Khoảng giờ địa phương cấm phát theo lịch. Có thể qua nửa đêm. Hai đầu phải khác nhau. Nhập "" để tắt.',
  scanMinutes:'Khoảng cách giữa hai lượt quét nền, tính theo phút. Đặt 0 để tắt quét nền. Vẫn dùng /trends refresh.',
  dedupHours:'Số giờ tránh lặp nguồn trong bản tin tự động. Đặt 0 để tắt. Vẫn chọn tay được.',
  limit:'Số ý tưởng tối đa mỗi bản tin. Đặt 0 vẫn có thể nhận thông báo trạng thái theo chính sách empty.',
  lookbackHours:'Số giờ xét độ mới theo ngày đăng, thiếu thì dùng mốc thu đầu. Đặt 0 chỉ coi mốc hiện tại là mới.',
  allowStale:'true giữ dữ liệu cũ có nhãn khi xem, false loại khỏi danh sách chung. AI chỉ dùng RSS còn mới.',
  empty:'silent chỉ im lặng với bản tin tự động. short báo ngắn. seasonal có giả định mùa vụ.',
  keywords:'Từ khóa đã được duyệt cho Threads và YouTube. Không lọc toàn bộ RSS. [] bỏ danh sách.',
  hashtags:'Hashtag để tra cứu Instagram khi đủ quyền và hạn mức. [] bỏ danh sách.',
  industry:'Ngành để định hướng ý tưởng khi có căn cứ. Không tự thu thập thêm dữ liệu ngành.',
  competitors:'Tên cần tìm trong kho nội bộ qua /competitors. [] bỏ danh sách. Không tự theo dõi ngoài mạng.',
  audience:'Đối tượng của bản viết và căn cứ chấm phù hợp. Có thể ghi đè riêng theo chiến dịch hoặc yêu cầu.',
  goal:'Mục tiêu của bản viết và căn cứ chấm phù hợp. Bỏ trống nếu chưa chốt.',
  tone:'Giọng văn gợi ý. Mẫu hỗ trợ một số cách diễn đạt, có thể chỉnh câu mở và CTA trong /ideas.',
  resources:'Nguồn lực sản xuất dùng khi lên kịch bản. Mở từng ý tưởng để xem đầy đủ.',
  exclude:'Từ hoặc chủ đề loại khỏi danh sách chung. [] tắt lọc. Khôi phục bằng /settings undo exclude rồi áp dụng.',
  holidays:'Danh sách ngày và tên dịp. remindDays là số ngày nhắc trước, 0 là đúng ngày, [] tắt nhắc dịp đó.',
  campaign:'Tên chiến dịch trong /campaign. Yêu cầu riêng được ưu tiên, chiến dịch hết hạn dùng lại nhóm. Nhập "" để bỏ chọn.',
  brand:'Hồ sơ để so từ khóa sản phẩm. Không chuyển hồ sơ thô sang AI.',
  templates:'Danh mục mẫu gợi ý theo chủ đề. Khi không khớp, chọn tay hoặc bỏ qua.',
  seconds:'Số giây video. 0 giữ nháp, null là chưa chốt.',
  people:'Số người có thể tham gia. 0 cho nội dung không người, null là chưa biết.',
  face:'false yêu cầu không lộ mặt. true cho phép, null là chưa chốt.',
  budgetVnd:'Ngân sách sản xuất tính bằng đồng. 0 là không chi, null là chưa chốt. Không cấp quyền chi AI.',
  deadline:'Hạn sản xuất YYYY-MM-DD. Nhập "" khi chưa có hạn riêng.',
  weights:'Trọng số sản phẩm, đối tượng, thời điểm, mục tiêu, khả thi và tính mới. Từng mục 0–100. Bỏ qua mục thiếu căn cứ. Tổng 0 hiện Chưa đánh giá, vẫn sửa được.',
  alertPercent:'Ngưỡng cảnh báo theo phần trăm lượt hoặc tiền AI của nhóm. Đặt 0 để tắt cảnh báo.',
  alertsPerDay:'Số cảnh báo tối đa đính kèm kết quả AI trong ngày UTC. Đặt 0 để tắt thông báo chủ động.',
  ai:'off dùng mẫu. mock thử tại máy với aiCalls dương. workers cần quyền, binding, model, giá và trần được duyệt. Chỉ dùng tín hiệu RSS còn mới.',
  aiModel:'Tên model Workers AI được hạ tầng duyệt. Bỏ trống khi chưa chọn. Không nhập khóa qua chat.',
  aiBudgetMicros:'Trần AI nhóm tính theo micro USD mỗi tháng UTC. 0 chặn lượt tính phí. Không liên quan ngân sách quay video.',
  aiCalls:'Trần lượt AI theo nhóm và tháng UTC. 0 ngăn lượt mới. Dùng mẫu khi hết lượt.',
  freeOnly:'true chặn suy luận có thể phát sinh phí. false vẫn phải đủ quyền và trần riêng.',
  approval:'review chờ duyệt cả kỳ. auto cho phép tự phát khi đích và lịch đã bật. Không tự bật lịch.',
  catchupMinutes:'Số phút cho phép bắt đầu bù kỳ trễ. 0 chỉ cho bắt đầu trong phút dự kiến.',
  mergeWeekly:'true gộp kỳ ngày và tuần trùng giờ. false giữ riêng. Kỳ một lần luôn độc lập.',
};
const publicFields = new Set([
  ...profileFields,'keywords','hashtags','exclude','holidays','campaign','limit',
]);
const quickFields = new Set([...profileFields,'exclude']);
const profileEditorRoles = new Set(['member','editor']);
export const canEditProfile = c => c.role==='admin' || !c.priv && profileEditorRoles.has(c.role);
const canEditField = (c,field) => c.role==='admin' || canEditProfile(c) && profileFields.includes(field);
const profileFieldList = json(profileFields);
const time = '(?:[01]\\d|2[0-3]):[0-5]\\d';
const realDate = value => typeof value === 'string' && /^\d{4}-\d\d-\d\d$/.test(value)
  && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().startsWith(value);
const short = s => typeof s === 'string' && s.trim().length > 0 && s.length <= 160;
const within = (n, max) => Number.isSafeInteger(n) && n >= 0 && n <= max;
const secret = v => /(?:\d{6,}:[a-z0-9_-]{20,}|(?:access[_-]?token|api[_-]?key|password|secret|bot[_-]?token)\s*[:=]|Bearer\s+\S+|sk-[\w-]{18,})/i.test(v);

export { secret };

function issue(field, v) {
  if (!Object.hasOwn(defaults,field)) return 'Xem danh sách trường bằng /settings fields.';
  if (v === null && defaults[field] === null) return '';
  if (Object.hasOwn(limits,field)) return within(v,limits[field]) ? '' : `Nhập số nguyên từ 0 đến ${limits[field]}.`;
  if (typeof defaults[field] === 'boolean' || field === 'face') return typeof v === 'boolean' ? '' : 'Nhập true hoặc false.';
  if (field === 'weights') {
    const keys = Object.keys(defaults.weights);
    return v && typeof v === 'object' && Object.keys(v).length === keys.length && keys.every(k=>within(v[k],100))
      ? '' : `Nhập đủ sáu trọng số từ 0 đến 100 theo mẫu ${json(defaults.weights)}.`;
  }
  if (Array.isArray(defaults[field])) {
    if (!Array.isArray(v) || v.length > 100) return 'Nhập danh sách tối đa 100 mục, dùng [] để xóa.';
    if (field === 'holidays') return v.every(x=>realDate(x?.date) && short(x.title)
      && (x.remindDays===undefined || Array.isArray(x.remindDays)
        && x.remindDays.every(n=>Number.isSafeInteger(n) && n>=0)))
      ? '' : 'Ví dụ [{"date":"2027-01-01","title":"Năm mới"}].';
    if (!v.every(short)) return 'Mỗi mục cần 1–160 ký tự.';
    if (choices[field] && v.some(x=>!choices[field].includes(x))) return `Chọn trong ${choices[field].join(', ')}.`;
    return '';
  }
  if (typeof v !== 'string' || v.length > 3000) return 'Nhập văn bản tối đa 3.000 ký tự.';
  if (choices[field] && !choices[field].includes(v)) return `Chọn ${choices[field].join(' hoặc ')}.`;
  if (field === 'region' && !/^[A-Z]{2}$/.test(v)) return 'Nhập mã vùng 2 chữ cái như VN.';
  if (field === 'language') {
    try { Intl.getCanonicalLocales(v); } catch { return 'Nhập mã ngôn ngữ như vi hoặc en-US.'; }
  }
  if (field === 'timezone') {
    try {
      if (/^[+-]/.test(v)) throw Error();
      new Intl.DateTimeFormat('vi',{timeZone:v});
    } catch { return 'Nhập múi giờ IANA, ví dụ Asia/Ho_Chi_Minh.'; }
  }
  if (field === 'deadline' && v && !realDate(v)) return 'Nhập ngày có thật dạng YYYY-MM-DD.';
  if (field === 'quiet' && v && !new RegExp(`^${time}-${time}$`).test(v)) return 'Nhập HH:mm-HH:mm, dùng "" để tắt.';
  if (field === 'quiet' && v && v.slice(0,5)===v.slice(6)) return 'Hai đầu giờ im lặng phải khác nhau. Nhập HH:mm-HH:mm, dùng "" để tắt.';
  if (field === 'aiModel' && v && !/^@cf\/[\w.-]+\/[\w.-]+$/.test(v)) return 'Nhập tên model @cf/nhà-cung-cấp/model, không nhập khóa.';
  return '';
}

export function validField(field,value) {
  return !issue(field,value) && !secret(json(value)) && json(value).length <= 4096;
}

// Chiến dịch và yêu cầu một lần chỉ được thay đổi nội dung, không cấp thêm quyền.
export function resolveSettings(group = {}, campaign = {}, onceOnly = {}) {
  const out = structuredClone({...defaults, ...group});
  for (const layer of [campaign,onceOnly]) {
    for (const [field,value] of Object.entries(layer ?? {})) {
      if (publicFields.has(field) && validField(field,value)) out[field] = structuredClone(value);
    }
  }
  return out;
}

const headerRows=Symbol('settingsHeader');
const currentRows = (db,g) => all(db,`SELECT v.* FROM settings_versions v
  JOIN (SELECT field,MAX(rev) rev FROM settings_versions WHERE g=? GROUP BY field) x
  ON v.field=x.field AND v.rev=x.rev WHERE v.g=?`,g,g);
export async function getSettings(db,g) {
  const stored=await currentRows(db,g);
  const rows = stored.filter(r=>Object.hasOwn(defaults,r.field));
  const values = resolveSettings(Object.fromEntries(rows.map(r=>[r.field,JSON.parse(r.value)])));
  // Metadata dùng trong tác vụ hiện tại. Không thêm trường vào JSON hoặc yêu cầu riêng.
  return Object.defineProperties(values,{
    versions:{value:Object.fromEntries(stored.map(r=>[r.field,r.rev]))},
    connectionRecord:{value:stored.find(r=>r.field==='connectionModes')??null},
    [headerRows]:{value:rows.map(({field,rev,value,at})=>({field,rev,value,at}))}
  });
}

function parse(field, raw) {
  const input = raw.trim();
  if (input.startsWith('"') || input.startsWith('[') || input.startsWith('{') ||
    typeof defaults[field] !== 'string' && /^(?:true|false|null|-?\d+)$/.test(input)) {
    try { return JSON.parse(input); } catch { return input; }
  }
  if (Array.isArray(defaults[field]) && input) {
    const items = input.split(',').map(x=>x.trim());
    const normalized=items.map(x=>choices[field] ? x.toLowerCase() : x);
    return [...new Set(normalized.map(x=>field!=='channels'?x:x==='ig'?'instagram':x==='fb'?'facebook':x))];
  }
  if (field === 'region') return input.toUpperCase();
  return input;
}

const clip = s => s.length > 240 ? clipText(s,236)+'…' : s;
const active = (rows,f) => rows[f] ?? {rev:0,value:json(defaults[f])};
const label = row => row.rev ? `nhóm v${row.rev} · ${new Date(row.at).toISOString()}` : 'gợi ý';
const back = button('Quay lại','/settings');
const diff = button('Nháp của tôi','/settings diff');
const stale = () => reply('Lựa chọn đã cũ hoặc đã xử lý. Mở lại để xem bản mới. Nháp khác vẫn còn.',[[diff,back]]);
const fieldAccess = field => `EXISTS (SELECT 1 FROM members m WHERE m.g=? AND m.user=? AND
  (m.role='admin' OR (? AND m.role IN ('member','editor') AND ${field} IN (SELECT value FROM json_each(?)))))`;
const accessParams = (c,...field) => [c.g,c.user,Number(!c.priv),...field,profileFieldList];
const visibleDrafts = 'FROM settings_drafts d WHERE d.g=? AND d.user=? AND '+fieldAccess('d.field');
const draftParams = c => [c.g,c.user,...accessParams(c)];
const draftAt = `COALESCE((SELECT token FROM settings_drafts WHERE g=? AND user=? AND field=?),'')=?`;
const revAt = `COALESCE((SELECT MAX(rev) FROM settings_versions WHERE g=? AND field=?),0)=?`;
const token = () => crypto.randomUUID().replaceAll('-','').slice(0,16);
const reusedFields = new Set(['sources','channels','keywords','hashtags']);

function applyWrites(c,{field,base,value,token:id}) {
  const {db,g,user,now,key} = c;
  return [stmt(db,`INSERT INTO settings_versions (g,field,rev,value,user,at,action)
    SELECT ?,?,?,?,?,?,? WHERE ${fieldAccess('?')} AND ${draftAt} AND ${revAt}`,
    g,field,base+1,value,user,now,key,...accessParams(c,field),g,user,field,id,g,field,base),
    stmt(db,`DELETE FROM settings_drafts WHERE g=? AND user=? AND field=? AND token=?
      AND ${fieldAccess('?')} AND EXISTS(SELECT 1 FROM settings_versions WHERE g=? AND field=? AND action=?)`,
    g,user,field,id,...accessParams(c,field),g,field,key)];
}

async function save(c, field, value, base, prev, checkBase=false, applyNow=false) {
  const {db,g,user,now} = c;
  if (secret(json(value))) return reply('Không nhận khóa qua chat. Hãy thay khóa đã lộ và cấu hình trong hạ tầng.',[[back]]);
  if (json(value).length > 4096) return reply('Mục quá dài, hãy rút gọn dưới 4.096 ký tự. Nháp cũ còn nguyên.',[[diff]]);
  const id = token();
  const problem = issue(field,value);
  const draft = {field,base,value:json(value),token:id};
  const writes = [stmt(db,`INSERT INTO settings_drafts (g,user,field,base,value,token,at)
    SELECT ?,?,?,?,?,?,? WHERE ${fieldAccess('?')} AND ${draftAt}${checkBase?' AND '+revAt:''}
    ON CONFLICT(g,user,field) DO UPDATE SET base=excluded.base,value=excluded.value,
      token=excluded.token,at=excluded.at`,
    g,user,field,base,draft.value,id,now,...accessParams(c,field),g,user,field,prev,...(checkBase?[g,field,base]:[]))];
  if (applyNow && !problem) writes.push(...applyWrites(c,draft));
  const ok = await once(c,writes,'settings.draft');
  if (applyNow && !problem && await first(db,'SELECT 1 FROM settings_versions WHERE g=? AND field=? AND action=? AND user=?',g,field,c.key,user))
    return reply(`Đã áp dụng ${field} = ${clip(draft.value)} cho nhóm.`,[[diff,back]]);
  if (!ok || !await first(db,'SELECT 1 FROM settings_drafts WHERE g=? AND user=? AND field=? AND token=?',g,user,field,id)) return stale();
  if (applyNow && !problem) {
    const live = await first(db,'SELECT * FROM settings_versions WHERE g=? AND field=? ORDER BY rev DESC LIMIT 1',g,field);
    const buttons = [];
    return reply('Đã lưu nháp '+field+'. '+explain(draft,live??active({},field),buttons),[...buttons,[diff,back]]);
  }
  const text = `Đã lưu nháp ${field} = ${clip(json(value))}. ${problem ? problem+' Mục khác vẫn áp dụng được.' : 'Chưa thay đổi cấu hình nhóm.'}`;
  return reply(text,[
    ...(problem ? [] : [[button('Áp dụng mục này',`/settings apply ${field} ${id}`)]]),
    [diff,button('Hủy mục này',`/settings cancel ${field} ${id}`)],
  ]);
}

async function cancelDraft(c,{field,token},rev) {
  const {db,g,user}=c;
  const ok=await once(c,[stmt(db,`DELETE FROM settings_drafts WHERE g=? AND user=? AND field=? AND token=?
    AND ${fieldAccess('?')} AND ${revAt}`,g,user,field,token,...accessParams(c,field),g,field,rev)],'settings.cancel',true);
  if(!ok||await first(db,'SELECT 1 FROM settings_drafts WHERE g=? AND user=? AND field=?',g,user,field))return stale();
  return reply(`Đã hủy riêng nháp ${field}. Cấu hình nhóm giữ nguyên.`,[[diff,back]]);
}

async function saveSelection(c,field,value,live,draft,applyNow=false,toggle=false) {
  if ((reusedFields.has(field) || live.user?.startsWith('web:')) && validField(field,value)) {
    const serialized=json(value);
    // Lệnh set đầu tiên vẫn có thể lưu lựa chọn tường minh, đặc biệt keywords/hashtags = [].
    const sameLive=(live.rev>0||toggle) && serialized===json(JSON.parse(live.value));
    const sameDraft=draft && serialized===json(JSON.parse(draft.value));
    if (sameLive || sameDraft) {
      if (toggle && sameLive && draft && !sameDraft) return cancelDraft(c,draft,live.rev);
      if (sameDraft && applyNow && !sameLive) return apply(c,[draft],{[field]:live});
      const {db,g,user}=c;
      const state=await first(db,`SELECT ${fieldAccess('?')} AS allowed, ${draftAt} AND ${revAt} AS unchanged`,
        ...accessParams(c,field),g,user,field,draft?.token??'',g,field,live.rev);
      if (!state.allowed) return denied();
      if (!state.unchanged) return stale();
      if (sameLive) return reply(`${field} đã là lựa chọn của nhóm. ${draft?'Nháp của bạn vẫn còn.':'Không cần áp dụng lại.'}`,[[diff,back]]);
      const buttons=[];
      return reply('Giá trị này đã có trong nháp của bạn.\n'+explain(draft,live,buttons),[...buttons,[diff,back]]);
    }
  }
  return save(c,field,value,draft?.base??live.rev,draft?.token??'',false,applyNow);
}

function explain(row, live, buttons) {
  const {field,base,value,token:id} = row;
  const problem = issue(field,JSON.parse(value));
  const clash = base !== live.rev;
  if (clash && buttons.length < 8) {
    const action = `/settings choose ${field} `;
    const tail = ` ${id} ${live.rev}`;
    buttons.push([button(`Giữ nhóm · ${field}`,action+'current'+tail),button('Giữ nháp',action+'mine'+tail)]);
  } else if (!problem && buttons.length < 8) {
    buttons.push([button(`Áp dụng ${field}`,`/settings apply ${field} ${id}`)]);
  }
  return `${field} (${label(live)}) ${clip(live.value)} → ${clip(value)}${clash ? `\nXung đột. Chọn bản nhóm, giữ nháp hoặc nhập /settings replace ${field} ${live.rev} giá_trị_mới rồi áp dụng riêng.` : ''}${problem?' '+problem:''}`;
}

async function apply(c, candidates, rows) {
  const {db,g,user,key} = c;
  const commands = [], attempted = [], deferred = [], notes = [], buttons = [];
  const unchanged=[];
  for (const row of candidates) {
    const {field,base,value} = row;
    if (!canEditField(c,field)) continue;
    const live = active(rows,field);
    if (base !== live.rev || issue(field,JSON.parse(value))) {
      notes.push(explain(row,live,buttons));
      continue;
    }
    if (attempted.length+unchanged.length>=12) { deferred.push(field); continue; }
    if(live.rev>0&&(reusedFields.has(field)||live.user?.startsWith('web:'))&&json(JSON.parse(live.value))===json(JSON.parse(value))){
      unchanged.push(field);
      commands.push(stmt(db,`DELETE FROM settings_drafts WHERE g=? AND user=? AND field=? AND token=?
        AND base=? AND ${fieldAccess('?')} AND ${revAt}`,
      g,user,field,row.token,base,...accessParams(c,field),g,field,live.rev));
      continue;
    }
    attempted.push(field);
    commands.push(...applyWrites(c,row));
  }
  if (commands.length) {
    if (!await once(c,commands,'settings.apply')) return stale();
    const saved = await all(db,'SELECT field,value FROM settings_versions WHERE g=? AND action=? AND user=? ORDER BY field',g,key,user);
    if (saved.length) notes.unshift('Đã áp dụng '+saved.map(r=>r.field).join(', ')+' cho nhóm.');
    if(unchanged.length){
      const outstanding=await all(db,'SELECT d.field '+visibleDrafts,...draftParams(c));
      const same=unchanged.filter(f=>!outstanding.some(r=>r.field===f));
      if(same.length)notes.push('Nhóm đã dùng '+same.join(', ')+'. Không tạo phiên bản trùng.');
      if(same.length<unchanged.length)notes.push('Nháp hoặc phiên bản nhóm đã đổi. Kiểm tra nháp còn lại.');
    }
    const clashes=attempted.filter(field=>!saved.some(r=>r.field===field));
    if (clashes.length) notes.push('Có thay đổi đồng thời hoặc quyền đã đổi ở '+clashes.join(', ')+'. Mở nháp và kiểm tra lại.');
    const selected=JSON.parse(saved.find(r=>r.field==='campaign')?.value??'null');
    if(selected&&!await first(db,'SELECT 1 FROM campaigns WHERE g=? AND name=? LIMIT 1',g,selected))
      notes.push('Chưa có chiến dịch '+selected+'. Bot dùng hồ sơ nhóm cho đến khi chiến dịch có hiệu lực.');
  }
  if (deferred.length) notes.push('Mỗi lần tối đa 12 mục. Chưa áp dụng '+deferred.join(', ')+'.');
  const remaining=await first(db,'SELECT COUNT(*) n '+visibleDrafts,...draftParams(c));
  notes.push(remaining.n?'Còn '+remaining.n+' mục trong nháp của bạn.':'Đã xử lý hết nháp của bạn.');
  return reply(notes.join('\n'),[...buttons,[diff,back]]);
}

export async function settingsCommand(c,arg='',display=null) {
  const {db,g,role} = c;
  const [op, field, arg2, id, rev] = arg.trim().split(/\s+/);
  const admin = role==='admin';
  const editProfile = canEditProfile(c);
  const view = ['','fields','show','source','channel'].includes(op);
  if (!editProfile && (!view || arg2)) return denied();
  // Chỉ dùng lại dữ liệu để hiển thị trang đầu, không dùng cho thao tác ghi.
  const shown=!op?display?.[headerRows]:null;
  const rows = Object.fromEntries((shown??await currentRows(db,g)).map(row=>[row.field,row]));
  const cur = f => active(rows,f);
  const text = f => `${f} = ${clip(cur(f).value)} (${label(cur(f))})`;
  const editHelp = 'Hồ sơ và kênh dùng chung cho cả nhóm. Dùng /settings save tên giá_trị để áp dụng, hoặc /settings set tên giá_trị để lưu nháp của bạn.';
  if (!op) {
    const fields = !admin && editProfile ? ['channels','language','industry','audience','goal','tone']
      : ['sources','channels','timezone','scanMinutes','quiet','limit','ai','approval'];
    return reply(['Cấu hình nhóm', ...fields.map(text),
      c.statusText ?? 'Xem tình trạng nguồn và lịch tại /status và /calendar.',
      editProfile ? editHelp : 'Liên hệ quản trị để sửa. Bạn vẫn có thể xem và tạo ý tưởng.'].join('\n'),
      [[button('Nguồn','/settings source'),button('Kênh','/settings channel')],
        [button(!admin && editProfile?'Trường hồ sơ':'Mọi trường','/settings fields'),button('Lịch','/calendar'),button('Trạng thái','/status')],
        ...(editProfile?[[diff,button('Thiết lập nhanh','/setup')]]:[]),
        ...(admin?[[button('Kết nối mạng xã hội','/setup social')]]:[])]);
  }
  if (op==='fields') {
    const fields = !admin && editProfile ? profileFields : Object.keys(defaults);
    return reply([...fields.map(text),'Xem đầy đủ bằng /settings show tên.',editProfile?editHelp:''].filter(Boolean).join('\n'),[[back]]);
  }
  if (op==='show' && Object.hasOwn(defaults,field)) return reply(`${field} (${label(cur(field))})\n${cur(field).value}\n${help[field]}`,[[back]]);
  const list = await all(db,'SELECT d.* '+visibleDrafts+' ORDER BY d.field',...draftParams(c));
  const drafts = Object.fromEntries(list.map(d=>[d.field,d]));
  if (op==='source' || op==='channel' || op==='channel-save') {
    const f = op==='source' ? 'sources' : 'channels';
    const applyNow=op==='channel-save';
    const canChange=canEditField(c,f);
    if (!canChange && (field || applyNow)) return denied();
    const d = drafts[f];
    const values = JSON.parse(d?.value ?? cur(f).value);
    if (!Array.isArray(values)) return reply(`Sửa nháp bằng /settings set ${f} [] hoặc /settings cancel ${f}. Cấu hình nhóm vẫn dùng được.`,[[back]]);
    const stamp = d?.token ?? 'v'+cur(f).rev;
    if (!field && !applyNow) return reply(`${text(f)}\n${d?'Nháp '+clip(d.value):'Chưa có nháp.'}\n`+
      (f==='sources'?'Chọn nguồn chưa cấp quyền vẫn có thể nhập thủ công. Xem /status để kiểm tra quyền.':
        'Chọn thay đổi để lưu dở, hoặc áp dụng ngay cho nhóm. Nếu đã có nháp, áp dụng ngay dùng cả danh sách kênh trong nháp của bạn.'),
      [...(canChange ? choices[f].map(name=>{
        const action=values.includes(name)?'off':'on';
        return [button(`${action==='off'?'✓ Bỏ':'Thêm'} ${name}`,`/settings ${op} ${name} ${action} ${stamp}`),
          ...(f==='channels'?[button(`${action==='off'?'Bỏ':'Thêm'} ${name} và áp dụng`,
            `/settings channel-save ${name} ${action} ${stamp}`)]:[])];
      }) : []),
        ...(f==='sources'&&admin?[[button('Kết nối mạng xã hội','/setup social')]]:[]),[back]]);
    if ((applyNow || c.callback || id) && id!==stamp) return stale();
    if (!choices[f].includes(field) || !['on','off'].includes(arg2)) return reply(`Dùng /settings ${applyNow?'channel':op} để chọn mục.`,[[back]]);
    const enabled=arg2==='on';
    const next=enabled===values.includes(field)?values:
      [...new Set(enabled?[...values,field]:values.filter(name=>name!==field))];
    return saveSelection(c,f,next,cur(f),d,applyNow,true);
  }
  if (op==='diff' || op==='apply') {
    if (field && !canEditField(c,field)) return denied();
    const selected = field ? list.filter(d=>d.field===field) : list;
    if (!selected.length || arg2 && arg2!==selected[0].token ||
        op==='apply' && c.callback && (!field || !arg2)) return stale();
    if (op==='apply') return apply(c,selected,rows);
    const buttons = [];
    return reply(selected.map(d=>explain(d,cur(d.field),buttons)).join('\n')+'\n/settings apply áp dụng các mục hợp lệ cho nhóm. Mục còn vướng vẫn lưu trong nháp.',[...buttons,[back]]);
  }
  const f = Object.hasOwn(defaults,op) ? op : field;
  if (!Object.hasOwn(defaults,f)) return reply('Trường chưa hỗ trợ. Xem /settings fields. Không nhập khóa qua chat.',[[back]]);
  if (!canEditField(c,f)) return denied();
  const d = drafts[f], live = cur(f);
  if (op==='save') {
    if (!quickFields.has(f)) return reply('Mục này áp dụng riêng. Dùng /settings set '+f+' giá_trị rồi xem /settings diff '+f+'.',[[diff,back]]);
    const raw=arg.trim().replace(/^\S+\s+\S+\s*/, '');
    return saveSelection(c,f,parse(f,raw),live,d,true);
  }
  if (op==='replace') {
    // Người dùng chỉ định đúng phiên bản vừa thấy, kể cả khi có người sửa trong lúc lưu.
    if (!d || arg2!==String(live.rev) || !id || c.callback) return stale();
    const raw = arg.trim().replace(/^\S+\s+\S+\s+\S+\s+/,'');
    return save(c,f,parse(f,raw),live.rev,d.token,true);
  }
  if (op==='cancel' || op==='choose') {
    if (!d || (op==='cancel' && (c.callback || arg2) && arg2!==d.token) ||
      (op==='choose' && (((c.callback || id) && id!==d.token) || ((c.callback || rev) && rev!==String(live.rev))))) return stale();
    if (op==='choose' && arg2==='mine') return save(c,f,JSON.parse(d.value),live.rev,d.token,true);
    if (op==='choose' && arg2!=='current') return reply('Dùng /settings diff để chọn giá trị.',[[diff]]);
    return cancelDraft(c,d,live.rev);
  }
  if (op==='history') {
    const hist = await all(db,'SELECT * FROM settings_versions WHERE g=? AND field=? ORDER BY rev DESC LIMIT 10',g,f);
    return reply([`${f} · /settings restore ${f} số_phiên_bản`,...hist.map(r=>label(r)+' '+clip(r.value))].join('\n'),[[back]]);
  }
  if (op==='undo' || op==='restore') {
    if (d) return reply('Bạn còn nháp ở mục này. Hãy áp dụng hoặc hủy riêng mục trước khi khôi phục.',[[diff]]);
    const version = op==='undo' ? live.rev-1 : Number(arg2);
    const prior = version===0 ? {value:json(defaults[f])} : within(version,live.rev) && await first(db,
      'SELECT value FROM settings_versions WHERE g=? AND field=? AND rev=?',g,f,version);
    if (!prior) return reply(`Không tìm thấy phiên bản. Xem /settings history ${f}.`,[[back]]);
    return save(c,f,JSON.parse(prior.value),live.rev,'');
  }
  if (op!=='set' && op!==f) return reply('Dùng /settings set tên giá_trị hoặc /settings diff.',[[back]]);
  const raw = arg.trim().replace(op==='set' ? /^\S+\s+\S+\s*/ : /^\S+\s*/, '');
  return saveSelection(c,f,parse(f,raw),live,d);
}
