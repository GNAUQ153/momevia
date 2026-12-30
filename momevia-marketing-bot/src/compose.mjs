import {all,button as b,denied,first,json,once,reply,stmt} from './store.mjs';
import {config} from './config.mjs';
import {context,create,current,draft,ref} from './ideas.mjs';
import {capture,captured} from './basis.mjs';
import {profileKey} from './idea-context.mjs';
import {guard as sourceGuard} from './sources/social.mjs';
import {validTrendGuard,expiredMessage} from './trend-guard.mjs';
import {instagram,labels,socialChannel} from './compose-copy.mjs';

const lease=30*60_000;
const now=c=>c.env.CLOCK?.()??Date.now();
const key=token=>'compose-'+token;
const old=()=>reply('Lựa chọn đã thay đổi, hết 30 phút hoặc thuộc người khác. Mở lại /content, /stats hoặc bản gốc trong /ideas.');
const list=selected=>selected.map(name=>labels[name]).join(', ')||'chưa chọn';
const groupKey=c=>[c.g,c.user,c.role,c.topic,config(c.env).mode];
const owner=c=>({sql:'EXISTS(SELECT 1 FROM members WHERE g=? AND user=? AND role=?)',params:[c.g,c.user,c.role]});

export function allChannels(selected=[]){
  return ['threads',selected.find(instagram)??'instagram','facebook','tiktok'];
}

function selector(token,p){
  const {selected,revision,review,request:{values}}=p;
  const action=(label,op)=>b(label,`/compose ${token} ${revision} ${op}`);
  const toggle=name=>action((selected.includes(name)?'✓ ':'')+labels[name],name);
  const details=[p.item.title,
    'Kênh · '+list(selected),
    ...(p.warnings??[]),
    values.campaign?'Chiến dịch · '+values.campaign:'',
    'Đối tượng · '+(values.audience||'theo dịp')+' · Giọng '+(values.tone||'gần gũi'),
    values.goal?'Mục tiêu · '+values.goal:'',
    [values.seconds==null?'Video đề xuất 15 giây':values.seconds+' giây',
      values.people==null?'':values.people+' người',values.face===false?'không lộ mặt':'',
      values.budgetVnd==null?'':values.budgetVnd.toLocaleString('vi-VN')+' đồng',values.resources].filter(Boolean).join(' · '),
    p.item.source==='rss'?'Google Trends · '+p.item.region+(p.item.simulated?' · mô phỏng':''):
      p.item.source==='manual'?'Ghi chú nhóm · chưa xác minh':p.item.source==='calendar'?'Lịch của nhóm':'Giả thuyết biên tập',
    p.parent?'Giữ nguyên bản gốc v'+p.parent.rev+'. '+(p.hasCopy?(p.keep?'Dùng lại phần viết tay.':'Viết thân bài theo kênh mới.'):''):'',
    'Mẫu nội bộ · không gọi AI, không đăng bài, không đổi hồ sơ. Nút dành cho người mở, hiệu lực 30 phút.',
  ].filter(Boolean);
  if(review)return reply(['Xem lại yêu cầu',...details].join('\n'),[
    [action('Tạo '+selected.length+' nháp','go'),action('Chọn lại','back')]]);
  return reply(['Chọn kênh để soạn',...details].join('\n'),[
    [toggle('threads'),toggle('facebook'),toggle('tiktok')],
    [toggle('instagram')],[toggle('carousel'),toggle('reels')],
    [action('Cả 4 kênh','all'),action('Bỏ chọn hết','none')],
    ...(p.hasCopy?[[action(p.keep?'Viết thân bài mới':'Dùng lại phần viết tay','keep')]]:[]),
    ...(selected.length?[[action('Xem lại yêu cầu','review')]]:[]),
  ]);
}

// Dùng kho xem trước có sẵn, không ghi vào settings hay tạo ý tưởng khi
// đang chọn. Chỉ lưu các trường nội dung được phép, không lưu binding AI.
async function start(c,{item,guard,entry,selected=[],warnings=[]}){
  if(!item?.title||item.source==='rss'&&!guard||guard&&guard.kind!=='rss')return denied();
  if(!await validTrendGuard(c,guard))return reply(expiredMessage);
  if(guard)c.trendGuard=guard;
  const token=(await profileKey(groupKey(c),c.key)).slice(0,20);
  const basis=capture(item);
  const request=entry?.d.context?structuredClone(entry.d.context):context(c);
  const parent=entry?{id:entry.id,rev:entry.rev}:null;
  const p={owner:groupKey(c),request,guard,parent,warnings,
    item:basis.snapshot??basis.sample??{title:item.title,kind:'hypothesis'},
    hasCopy:!!(entry?.d.copy&&(entry.d.manual?.copy??true)),
    selected:selected.filter(socialChannel),revision:1};
  const auth=guard?sourceGuard(c,'rss'):owner(c);
  await once({...c,key:key(token)},[stmt(c.db,`INSERT INTO previews SELECT ?,?,?,? WHERE ${auth.sql}`,
    c.g,key(token),c.now,json(p),...auth.params)],'compose.select',true);
  const saved=await load(c,token);
  if(!saved||saved.p.locked)return old();
  return selector(token,saved.p);
}

async function load(c,token){
  const row=await first(c.db,`SELECT body FROM previews WHERE g=? AND key=? AND at>? AND ${owner(c).sql}`,
    c.g,key(token),now(c)-lease,...owner(c).params);
  if(!row)return;
  const p=JSON.parse(row.body);
  if(json(p.owner)!==json(groupKey(c)))return;
  if(p.guard){
    if(!await validTrendGuard(c,p.guard))return;
    c.trendGuard=p.guard;
  }
  return {p,body:row.body};
}

async function generate(c,token,p){
  const source=p.parent?await current(c,p.parent.id,p.parent.rev):null;
  if(p.parent&&!source)return old();
  const actions=p.selected.map(channel=>key(token)+'-'+channel);
  const saved=async()=>new Map((await all(c.db,`SELECT i.action,i.id,max(r.rev) rev FROM ideas i
    JOIN revisions r ON r.g=i.g AND r.id=i.id WHERE i.g=? AND i.owner=?
    AND i.action IN (SELECT value FROM json_each(?)) GROUP BY i.action`,c.g,c.user,json(actions))).map(r=>[r.action,r]));
  const existing=await saved();
  for(const [index,channel] of p.selected.entries()){
    const action=actions[index];
    if(existing.has(action))continue;
    if(!await validTrendGuard(c,p.guard))return reply(expiredMessage);
    const request=structuredClone(p.request);
    request.values.channels=[channel];
    request.origin.channels='yêu cầu riêng';
    const s={...c.s,...request.values};
    // Lần bấm lại cùng phiếu có cùng khóa cho từng kênh. Lưu riêng từng
    // bản bằng giao dịch của ideas để lỗi một kênh không xóa ba bản khác.
    const creationPermit={
      sql:`EXISTS(SELECT 1 FROM previews WHERE g=? AND key=? AND body=? AND at>?) AND ${owner(c).sql}`,
      params:[c.g,key(token),json(p),now(c)-lease,...owner(c).params],
    };
    const work={...c,key:action,s,skipAI:true,creationPermit};
    try{
      const d=await draft(work,p.item,0,{state:'nháp',trendGuard:p.guard});
      d.context=request;
      for(const field of ['hook','cta',...(p.keep?['copy']:[])]){
        if(source?.d[field]&&(source.d.manual?.[field]??true)){
          d.manual[field]=true;
          d[field]=source.d[field];
        }
      }
      await create({...work,prepared:d},p.item);
    }catch{
      // Một lỗi sau COMMIT có thể đã ghi thành công. Đối chiếu lại bằng
      // khóa thao tác thay vì đoán từ phản hồi hoặc hiển thị lỗi DB thô.
    }
  }
  if(!await load(c,token))return old();
  const rows=await saved(),buttons=[],missing=[];
  for(const [i,channel] of p.selected.entries()){
    const row=rows.get(actions[i]);
    if(row)buttons.push([b('Mở '+labels[channel]+' · v'+row.rev,'/ideas open '+ref(row))]);
    else missing.push(channel);
  }
  if(missing.length)buttons.push([b('Thử lại '+missing.length+' kênh còn thiếu',`/compose ${token} ${p.revision} go`)]);
  buttons.push([b('Kho ý tưởng','/ideas')]);
  return reply(['Đã lưu '+rows.size+'/'+actions.length+' nháp · '+p.item.title,
    missing.length?'Chưa lưu được '+list(missing)+'. Bản đã tạo và phần sửa tay được giữ nguyên.':'',
    'Mở từng bản để sửa, lấy nội dung đăng hoặc duyệt nội bộ. Chưa đăng bài.'].filter(Boolean).join('\n'),buttons);
}

export async function compose(c,arg='',seed){
  if(!c.role||c.scheduleClaim||!c.user)return denied();
  if(seed)return start(c,seed);
  const [token,n,op,...extra]=arg.split(/\s+/);
  if(!c.callback||extra.length)return old();
  if(token==='from'&&Number.isSafeInteger(+op)&&+op>0){
    const entry=await current(c,n);
    if(!entry||entry.rev!==+op)return old();
    const item=captured(entry)??{title:entry.d.subject,kind:'hypothesis'};
    return start(c,{item,entry,guard:entry.d.trendGuard??c.trendGuard});
  }
  if(!/^[a-f0-9]{20}$/.test(token))return old();
  const state=await load(c,token);
  if(!state||String(state.p.revision)!==n)return old();
  const {p,body}=state;
  if(op==='go'){
    if(!p.review||!p.selected.length)return old();
    if(p.locked)return generate(c,token,p);
    p.locked=true;
  }else{
    if(p.locked)return old();
    if(op==='back')p.review=false;
    else if(p.review)return old();
    else if(op==='review'&&p.selected.length)p.review=true;
    else if(op==='all')p.selected=allChannels(p.selected);
    else if(op==='none')p.selected=[];
    else if(op==='keep'&&p.hasCopy)p.keep=!p.keep;
    else if(socialChannel(op)){
      if(p.selected.includes(op))p.selected=p.selected.filter(ch=>ch!==op);
      else p.selected=[...p.selected.filter(ch=>!instagram(op)||!instagram(ch)),op];
    }else return old();
    p.revision++;
  }
  const auth=p.guard?sourceGuard(c,'rss'):owner(c);
  const changed=await once(c,[stmt(c.db,`UPDATE previews SET body=? WHERE g=? AND key=? AND body=? AND at>? AND ${auth.sql}`,
    json(p),c.g,key(token),body,now(c)-lease,...auth.params)],'compose.confirm',true);
  if(!changed&&(await load(c,token))?.body!==json(p))return old();
  return op==='go'?generate(c,token,p):selector(token,p);
}
