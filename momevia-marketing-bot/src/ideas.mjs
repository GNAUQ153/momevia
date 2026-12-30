import {first,all,stmt,button as b,denied,reply,json,once} from './store.mjs';
import {bindAnswer,committedAnswer,savePrompt,readPrompt,clearPrompt,promptUpgrade,reweighted,rememberCopy,inheritedManual,profileKey} from './idea-context.mjs';
import {history,compareVersions,observations} from './idea-history.mjs';
import {capture,storedBody,storeBasis,basisJoin,unpack,captured} from './basis.mjs';
import {confidence,confidenceText,validStamp} from './confidence.mjs';
import {template,render,channels,evidenceText,score,script} from './content.mjs';
import {findItem,split,evidencePage,manual as saveNote} from './sources/index.mjs';
import {enhance} from './ai.mjs';
import {teamAction} from './team.mjs';
import {getSettings,validField} from './settings.mjs';
import {libraryButtons,libraryCommand,noteOpened} from './library.mjs';
import {clipText} from './text.mjs';
import {validTrendGuard,expiredMessage,evidenceGuard} from './trend-guard.mjs';
import {guard as sourceGuard} from './sources/social.mjs';
import {postText,socialChannel} from './compose-copy.mjs';
import {outputName} from './brief.mjs';

// Danh sách đóng cho nội dung. Tuyệt đối không sao lại quyền, ngân sách AI hay binding.
const inputs=['channels','campaign','language','industry','brand','templates','audience','goal','tone',
  'resources','seconds','people','face','budgetVnd','deadline','weights'];
export function context(c){
  const values={},origin={},versions={};
  for(const k of inputs){
    values[k]=c.s[k];
    if(c.versions?.[k])versions[k]=c.versions[k];
    origin[k]=Object.hasOwn(c.onceOnly??{},k)&&validField(k,c.onceOnly[k])?'yêu cầu riêng':
      c.campaignFields?.includes(k)?'chiến dịch v'+c.campaignVersion:
      versions[k]?'nhóm v'+versions[k]:c.versions?'mặc định':'hồ sơ đang dùng';
  }
  return {values,origin,versions,campaignVersion:c.campaignVersion??null};
}
function assessment(c,item,settings,seen,ranked){
  return {...(ranked?.fit??score(item??{title:''},settings,c.now,seen)),at:c.now,algorithm:'phù hợp v2',
    confidence:ranked?.basis??confidence(item,settings,c.now),...capture(item),
    weights:settings.weights,source:item?.id??null,identity:item?.identityId??null,
    published:item?.published??null,collected:item?.collected??null,seen:!!seen};
}
function contentSettings(c,d){
  // Miền nhập khi biên tập riêng có thể khác giới hạn thiết lập nhóm.
  const s={...c.s};
  const values=d.context?.values??{};
  for(const key of inputs){
    if(Object.hasOwn(values,key))s[key]=values[key];
    else if(Object.hasOwn(d,key))s[key]=d[key];
  }
  if(!Object.hasOwn(values,'channels')&&d.channel)s.channels=channels.includes(d.channel)?[d.channel]:[];
  if(!Object.hasOwn(values,'weights')&&d.assessment?.weights)s.weights=d.assessment.weights;
  return s;
}
function describe(fit){
  return !Number.isFinite(fit?.value)?'Chưa đánh giá':fit.value+'/100'+
    (Number.isFinite(fit.coverage)?' · bao phủ '+fit.coverage+'%':' · chưa lưu độ bao phủ');
}

export async function current(c,id,rev=null){
  const exact=rev!=null;
  const load=(columns,join)=>first(c.db,`SELECT r.*,i.owner,${columns} FROM revisions r
    JOIN ideas i ON i.g=r.g AND i.id=r.id ${join}
    WHERE r.g=? AND r.id=? ${exact?'AND r.rev=?':''} ORDER BY r.rev DESC LIMIT 1`,
    c.g,id,...(exact?[rev]:[]));
  let row;
  try{
    row=unpack(await load('b.snapshot',basisJoin));
  }catch(error){
    if(!/no such table: (?:main\.)?idea_basis\b/i.test(error.message))throw error;
    // Bản sao trước 0021 vẫn xem được. Không gán dữ liệu hiện tại cho căn cứ đã mất.
    row=unpack(await load('NULL AS snapshot',''));
  }
  if(row&&!row.d.trendGuard){
    const origin=captured(row)??(row.d.source&&await first(c.db,
      'SELECT source,region,scope,title,collected,published FROM evidence WHERE g=? AND id=?',c.g,row.d.source));
    if(origin?.source==='rss'){
      const guard=await evidenceGuard(c,origin);
      if(!guard){c.expiredTrend=true;return null}
      c.trendGuard=guard;
    }
  }else if(row?.d.trendGuard){
    if(!await validTrendGuard(c,row.d.trendGuard)){
      c.expiredTrend=true;
      return null;
    }
    c.trendGuard=row.d.trendGuard;
  }
  return row;
}
export async function draft(c,item,variant=0,extra={},ranked){
  const d={...template(c.s,item,variant),...extra};
  if(c.s.ai!=='off'&&!c.skipAI){
    try{Object.assign(d,await enhance(c,item,d))}
    catch{d.ai='Dùng mẫu vì AI chưa khả dụng. Kiểm tra /status.'}
  }
  d.context=context(c);
  d.manual={};
  d.assessment=assessment(c,item,c.s,d.seen,ranked);
  d.generated=script(d);
  return d;
}
// Giữ cùng giao dịch, tách tham số JSON lớn giữa hai phiên bản nguyên vẹn.
// 1 MB là ngân sách cho một mảng ghép, không phải giới hạn độ dài nội dung.
function revisionWrites({db,g,user,now},fresh){
  const insert=payload=>stmt(db,`INSERT INTO revisions(g,id,rev,user,at,body,action)
    SELECT ?,json_extract(value,'$[0]'),1,?,?,json_extract(value,'$[1]'),json_extract(value,'$[2]')
    FROM json_each(?)`,g,user,now,payload);
  const limit=1_000_000;
  const rows=fresh.map(r=>[r.id,r.body,r.action]);
  const payload=json(rows);
  // Một đơn vị UTF-16 cần nhiều nhất ba byte UTF-8.
  if(payload.length*3<=limit||rows.length===1)return [insert(payload)];
  const encoder=new TextEncoder(),writes=[];
  let part=[],size=2;
  for(const row of rows){
    const value=json(row),bytes=encoder.encode(value).length;
    if(part.length&&size+1+bytes>limit){
      writes.push(insert('['+part.join(',')+']'));
      part=[];size=2;
    }
    size+=bytes+(part.length?1:0);
    part.push(value);
  }
  writes.push(insert('['+part.join(',')+']'));
  return writes;
}
// Một lần kiểm tra khóa và một batch ghi nguyên tử cho cả bản tin.
// Trả về đúng phiên bản đã tạo, kể cả khi bản mới hơn vừa được sửa.
export async function createMany(c,entries){
  const {db,g,user,now}=c;
  if(!entries.length)return [];
  const actions=entries.map(({item})=>c.key+'-'+item.id);
  const read=async()=>new Map((await all(db,`SELECT i.action,i.owner,r.*,b.snapshot FROM ideas i JOIN revisions r
    ON r.g=i.g AND r.id=i.id AND r.rev=1 ${basisJoin} WHERE i.g=? AND i.action IN (SELECT value FROM json_each(?))`,
    g,json(actions))).map(r=>[r.action,unpack(r)]));
  const existing=await read(), rows=[],fresh=[];
  for(const [i,{item,seen}] of entries.entries()){
    const key=actions[i];
    if(existing.has(key)){rows.push(existing.get(key));continue}
    const id=crypto.randomUUID().slice(0,8);
    const d=await draft({...c,key,skipAI:c.s.ai==='workers'&&i>0},item,0,{seen},entries[i]);
    const body=storedBody(d);
    const entry={id,owner:user,g,rev:1,action:key,user,at:now,d,body};
    fresh.push(entry);
    rows.push(entry);
  }
  if(!fresh.length)return rows;
  const writes=[
    stmt(db,`INSERT INTO ideas(g,id,owner,action,created)
      SELECT ?,json_extract(value,'$[0]'),?,json_extract(value,'$[1]'),?
      FROM json_each(?)`,g,user,now,json(fresh.map(r=>[r.id,r.action]))),
    ...revisionWrites(c,fresh),
    ...storeBasis(c,fresh.map(r=>r.d))
  ];
  if(!await once({...c,key:'digest-'+json([...actions].sort())},writes,'idea.digest')){
    const saved=await read();
    if(!actions.every(k=>saved.has(k)))throw Error('Bản tin đã thay đổi. Hãy kiểm tra kho ý tưởng.');
    return actions.map(k=>saved.get(k));
  }
  return rows.map(r=>r.d.assessment?.snapshot?committed(r,r.d):r);
}
// Đồng nhất với current, tránh biến ảnh chụp đã lưu thành một yêu cầu ghi mới.
function committed(row,d){
  const snapshot=d.assessment?.snapshot;
  return unpack({...row,snapshot:snapshot?json(snapshot):null});
}
export async function create(c,item,variant=0,extra={}){
  const {db,g,user,now,key}=c;
  const existing=await first(db,'SELECT id FROM ideas WHERE g=? AND action=?',g,key);
  if(existing)return current(c,existing.id);
  const id=crypto.randomUUID().slice(0,8);
  const d=c.prepared??await draft(c,item,variant,extra);
  const body=storedBody(d);
  // Ràng buộc nguồn và phiếu đã chốt thuộc chính giao dịch ghi. Nếu quyền
  // đổi, owner NULL buộc rollback cả dấu thao tác lẫn phiên bản và căn cứ.
  const checks=[c.creationPermit,d.trendGuard&&sourceGuard(c,'rss')].filter(Boolean);
  const insert=checks.length?stmt(db,`INSERT INTO ideas VALUES(?,?,
    CASE WHEN ${checks.map(p=>'('+p.sql+')').join(' AND ')} THEN ? END,?,?)`,
    g,id,...checks.flatMap(p=>p.params),user,key,now):stmt(db,'INSERT INTO ideas VALUES(?,?,?,?,?)',g,id,user,key,now);
  const fresh=await once(c,[insert,
    stmt(db,'INSERT INTO revisions VALUES(?,?,1,?,?,?,?)',g,id,user,now,body,key),...storeBasis(c,[d])],'idea.create');
  if(fresh&&(!d.assessment?.basis||d.assessment.snapshot))return committed({g,id,owner:user,user,rev:1,action:key,at:now,body},d);
  return current(c,fresh?id:(await first(db,'SELECT id FROM ideas WHERE g=? AND action=?',g,key)).id);
}
export const writable=(c,row)=>c.user===row.owner||['admin','editor'].includes(c.role);
export async function revise(c,row,changes,more=[],replace=false,requireEditor=false){
  const {db,g,user,now,key}=c;
  const next=replace?changes:{...row.d,...changes};
  const permission=next.trendGuard?sourceGuard(c,'rss'):null;
  // Một khóa duy nhất theo phiên bản chống sửa chồng. Quyền được đọc lại trong cùng giao dịch.
  try{
    await once(c,[stmt(db,`INSERT INTO revisions
      SELECT ?,?,?,?,?,?,? FROM members m JOIN ideas i ON i.g=m.g
      WHERE m.g=? AND m.user=? AND i.id=? AND (m.role IN ('admin','editor') OR (?=0 AND i.owner=m.user))
      ${permission?'AND '+permission.sql:''}`,
      g,row.id,row.rev+1,user,now,storedBody(next),key,g,user,row.id,Number(requireEditor),...(permission?.params??[])),...more,...storeBasis(c,[next])],'idea.revise');
  }catch(e){
    const live=await current(c,row.id);
    if(!live||live.rev===row.rev)throw e;
  }
  const after=await current(c,row.id);
  return after?.action===key?after:null;
}
export const ref=row=>row.id+' '+row.rev;
export function summary(c,row,item,number){
  const d=row.d,fit=d.assessment;
  if(number&&fit?.confidence&&captured(row)){
    const at=captured(row);
    const date=validStamp(at.published)?'đăng '+new Date(at.published).toISOString().slice(0,10):
      at.eventDate?'ngày '+at.eventDate:'chưa rõ ngày đăng';
    const source=[at.source==='manual'?'Đội gửi':at.source==='calendar'?'Lịch nhóm':'RSS',
      at.simulated?'MÔ PHỎNG':'',at.region,date,at.metric,at.metric?at.unit||'chưa rõ đơn vị':''].filter(Boolean).join(' · ');
    const copy=d.copy??d.generated??script(d);
    const prefix='Góc khai thác “'+d.subject+'”. ';
    const text=!d.copy&&copy.startsWith(prefix)?copy.slice(prefix.length):copy;
    return [
      number+'. '+(at.title||d.subject)+' · '+d.channel+' · bản '+row.rev,
      source,at.url,
      'Phù hợp '+describe(fit)+' · '+confidenceText(fit.confidence,false),
      'Mở · '+d.hook,text,'CTA · '+d.cta,
      [d.ai,d.deadline?'Hạn '+d.deadline:'',d.suggested?'Mẫu '+d.suggested:''].filter(Boolean).join(' · ')
    ].filter(Boolean).join('\n');
  }
  const short=d.resources?.length>100?{...d,resources:'Xem nguồn lực đầy đủ trong bản riêng'}:d;
  return 'Bản '+row.rev+'\n'+render(short,d.assessment?.basis?captured(row):item,c.s,c.now);
}
export async function view(c,row,deep=false,info='',loaded){
  if(!row)return reply(c.expiredTrend?expiredMessage:'Không tìm thấy trong nhóm. Mở lại /ideas.');
  const pinned=row.d.assessment?.basis||row.d.assessment?.sample;
  // Không lấy hồ sơ hiện tại để giải thích lại một lần chấm cũ.
  // Chỉ bản chưa có ảnh chụp cần hồ sơ để tính độ mới khi đang mở.
  let item=pinned?captured(row):loaded;
  if(!pinned&&!item&&Number.isSafeInteger(row.d.source)){
    const legacy=c.s?c:{...c,s:await getSettings(c.db,c.g)};
    item=await findItem(legacy,row.d.source);
  }
  const notice=pinned&&!item?'Không tìm thấy căn cứ đã lưu. Mở Xem nguồn để kiểm tra dữ liệu hiện tại.':'';
  const act=(label,cmd)=>b(label,'/ideas '+cmd+' '+ref(row));
  const buttons=[
    [act('Xem nguồn','source'),act('Phân tích sâu','deep'),act('Lịch sử','history')],
    [act('Lưu','save'),act('Sửa','edit'),act('Đổi kênh','channel')],
    [act('Bỏ qua','skip'),act('Khôi phục','restore'),act('Phương án khác','new')],
    [act('Hữu ích','vote').callback_data,act('Chưa phù hợp','vote').callback_data].map((cmd,i)=>
      b(i?'Chưa phù hợp':'Hữu ích',cmd+(i?' -1':' 1'))),
    [act('Phản hồi','feedback'),...(['admin','editor'].includes(c.role)?[
      row.d.state==='xem trước'?act('Lưu và duyệt','saveapprove'):act('Duyệt','approve'),act('Giao việc','assign')]:[])],
    [act('Tính lại điểm','rescore'),act('Dùng cấu hình hiện tại','fresh'),act('Sao chép','copy')]];
  const more=[];
  if(item?.source==='rss')more.push(act('Mốc chỉ số','observations'));
  if(row.rev>1)more.push(b('So với bản trước','/ideas compare '+row.id+' '+(row.rev-1)+' '+row.rev));
  if(more.length)buttons.push(more);
  buttons.push([b('Tạo thêm kênh','/compose from '+ref(row)),
    ...(row.d.copyVersion===1&&socialChannel(row.d.channel)?[act('Lấy nội dung đăng','text')]:[])]);
  buttons.push(libraryButtons(row));
  const guidance=deep?'Điểm phù hợp đo mức khớp với yêu cầu. Muốn đối chiếu thông tin hiện tại, chọn Xem nguồn.':'';
  return reply([info,notice,'Bản '+row.rev,render(row.d,item,c.s,c.now,deep),guidance].filter(Boolean).join('\n'),buttons);
}
export async function ask(c,action,text){
  const saved=await savePrompt(c,action);
  if(saved===null)return reply(promptUpgrade+' Lệnh hiện tại là '+action+'.');
  if(!saved)return denied();
  return reply(text+' Trả lời tin này hoặc /cancel. Hết hạn sau 30 phút.');
}
export async function resumePrompt(c){
  if(c.text.startsWith('/'))return;
  const prev=await readPrompt(c,true);
  const step=prev?.action.startsWith('{')?JSON.parse(prev.action):{cmd:prev?.action};
  const prior=c.promptBinding;
  const same=prev&&(!prior||(prior.cmd===step.cmd&&prior.token===step.token&&prior.expires===prev.expires));
  const now=c.env?.CLOCK?.()??c.now;
  if(prior){
    // Có thể bản đã lưu nhưng hệ thống chưa kịp ghi phản hồi.
    const saved=await committedAnswer(c,prior.cmd);
    if(saved){
      c.confirmedAnswer=true;
      c.text='/ideas open '+ref(saved);
      return same?prev:null;
    }
    if(!same||prior.expires<=now){
      c.text='/ideas expired-input';
      return null;
    }
  }
  if(c.replyId&&!prior&&step.cmd!=='/ideas recordnote'){
    // Chỉ nhận câu trả lời cho đúng tin đã hỏi. Tin cũ, bị dọn hoặc mất xác nhận không được sửa bản mới.
    const linked=step.origin&&await first(c.db,`SELECT 1 FROM deliveries WHERE g=? AND topic=? AND owner=?
      AND schedule='reply' AND period=? AND mode=? AND state='sent' AND message_id=?`,
      c.g,c.topic,c.user,step.origin,c.receivedMode,c.replyId);
    if(!linked){
      c.text='/ideas unrelated-reply';
      return null;
    }
  }
  if(prev?.expires<=now||step.cmd==='/ideas recordnote'){
    if(step.cmd==='/ideas recordnote'&&prev.expires>now){
      c.pendingEarlierNote=true;
      c.text='/ideas late-input';
      return null;
    }
    const saved=await savePrompt(c,'/ideas recordnote',{note:c.text},prev.action);
    c.text=saved?'/ideas late-input':'/ideas expired-input';
    return null;
  }
  if(prev){
    const binding={cmd:step.cmd,token:step.token,expires:prev.expires};
    if(!prior&&!await bindAnswer(c,prev,binding)){
      c.text='/ideas expired-input';
      return null;
    }
    c.promptCommand=step.cmd;
    c.text=step.cmd+' '+c.text;
  }
  return prev;
}
const body=d=>d.copy??d.generated??script(d);
// Nếu bản cũ thiếu dấu chỉnh tay, bảo toàn phần chữ thay vì đoán người viết.
const manualFields=d=>d.manual??Object.fromEntries(['hook','copy','cta']
  .filter(k=>d[k]!=null).map(k=>[k,true]));
async function previousCopy(c,row,channel){
  const rev=row.d.writtenAt?.[channel];
  if(!Number.isSafeInteger(rev)||rev<1||rev>=row.rev)return null;
  const old=await current(c,row.id,rev);
  return old?.d.channel===channel&&manualFields(old.d).copy&&old.d.copy?old.d.copy:null;
}

function copyChoice(row,cmd,proposal,existing,recalled){
  const buttons=[[b('Dùng đề xuất',cmd+' replace')]];
  if(existing)buttons[0].push(b('Giữ nội dung của tôi',cmd+' keep'));
  if(recalled)buttons.push([b('Dùng lại bài đã viết',cmd+' recall')]);
  buttons.push([b('Sửa nội dung','/ideas edit '+ref(row)+' copy'),b('Sao chép','/ideas copy '+ref(row))]);
  return reply(['Nội dung cũ được giữ trong lịch sử. Đề xuất cho '+proposal.channel,
    proposal.generated,existing?'Bản đang dùng\n'+existing:'',
    recalled?'Bài đã viết cho '+proposal.channel+'\n'+recalled:''].filter(Boolean).join('\n'),buttons);
}

async function branch(c,row,item,op,selected,choice){
  const old=row.d;
  let key=[op,row.id,row.rev,c.user].join('-');
  const source=item??{id:old.source,title:old.subject??'',kind:'hypothesis'};
  const preparedCopy={...old,state:'nháp'};
  // Con trỏ phiên bản chỉ có ý nghĩa trong chính ý tưởng đó.
  delete preparedCopy.writtenAt;
  let prepared=preparedCopy;
  if(op!=='copy'){
    const s=op==='fresh'?c.s:contentSettings(c,old);
    const next=await draft({...c,s,skipAI:true},source,(old.variant??0)+1);
    if(old.trendGuard)next.trendGuard=old.trendGuard;
    next.manual=inheritedManual(manualFields(old));
    for(const k of ['hook','cta','copy'])if(next.manual[k])next[k]=old[k];
    if(op==='new'){
      if(old.context)next.context=old.context;
      for(const k of ['deadline','audience','goal','tone','resources','seen'])if(Object.hasOwn(old,k))next[k]=old[k];
      next.assessment=assessment(c,item,s,next.seen);
    }else{
      next.manual=Object.fromEntries(Object.entries(next.manual).filter(([k])=>['hook','cta','copy'].includes(k)));
    }
    next.generated=script(next);
    let decision;
    if(op==='fresh'&&old.channel!==next.channel&&next.manual.copy&&old.copy){
      if(selected!==next.channel||!['keep','replace'].includes(choice))
        return copyChoice(row,'/ideas fresh '+ref(row)+' '+next.channel,next,old.copy);
      decision=choice;
      if(choice==='replace'){
        delete next.manual.copy;
        delete next.copy;
      }
    }
    if(old.hook===next.hook&&old.cta===next.cta&&body(old)===body(next)&&
      (op==='new'||json(old.context?.values)===json(next.context.values)))
      return view(c,row,false,'Không có khác biệt nội dung. Chọn Sao chép để viết hướng mới. Bản gốc vẫn còn.');
    if(op==='fresh')key+='-'+await profileKey(next.context.values,decision);
    prepared=next;
  }
  const copy=await create({...c,key,prepared},source);
  return view(c,copy,false,op==='copy'?'Đã lưu bản của bạn, bản nhóm giữ nguyên.':
    'Đã tạo bản khác. Bản gốc được giữ nguyên.'+(item?'':' Nguồn chưa có, dùng mô tả đã lưu.'));
}

export async function ideas(c,arg){
  const [op,id,base,field,...rest]=arg.split(/\s+/);
  const library=await libraryCommand(c,arg);
  if(library)return library;
  if(op==='unrelated-reply')return reply('Tin trả lời không khớp câu hỏi đang mở. Chưa lưu thay đổi. Hãy trả lời đúng tin hỏi mới nhất hoặc dùng /analyze kèm mô tả để tạo ghi chú.');
  if(op==='expired-input')return reply('Bước nhập đã hết hạn hoặc thay đổi. Chưa lưu câu trả lời này. Mở /ideas để chọn lại.');
  if(op==='late-input'||op==='recordnote'){
    const prompt=await readPrompt(c);
    const pending=prompt?.action.startsWith('{')?JSON.parse(prompt.action):null;
    const now=c.env?.CLOCK?.()??c.now;
    if(pending?.cmd!=='/ideas recordnote'||prompt.expires<=now||typeof pending.note!=='string'||(op==='recordnote'&&id!==pending.token))
      return reply('Bước nhập đã hết hạn hoặc thay đổi. Mở lại /ideas.',[[b('Kho ý tưởng','/ideas')]]);
    if(op==='late-input'){
      const remaining=Math.ceil((prompt.expires-now)/60000);
      const note=c.pendingEarlierNote?'Đang giữ câu trả lời trước. Câu vừa gửi chưa lưu. Nút dưới dùng câu trước. Dùng /cancel rồi nhập lại nếu muốn đổi.':
        `Bước nhập cũ đã hết hạn. Giữ câu trả lời ${remaining} phút để bạn chọn tạo ghi chú mới.`;
      return reply(note,
        [[b('Tạo ghi chú mới','/ideas recordnote '+pending.token),b('Mở kho ý tưởng','/ideas')]]);
    }
    const item=await saveNote(c,pending.note);
    if(!item?.id)return reply('Chưa lưu được ghi chú. Mở lại /ideas để tiếp tục.');
    const row=await create({...c,key:'late-note-'+pending.token,skipAI:true},item);
    await clearPrompt(c,prompt.action);
    return view(c,row,false,'Đã dùng câu trả lời làm ghi chú mới.',item);
  }
  if(op==='split'&&id)return reply(await split(c,Number(id)));
  const exact=['open','deep','feedback','vote','source','copy','compare','observations','text'].includes(op)&&base!=null;
  const row=await current(c,id??'',exact?(Number.isSafeInteger(+base)?+base:0):null);
  if(!row)return view(c,row);
  if(op==='text')return row.d.copyVersion===1&&socialChannel(row.d.channel)?
    reply(postText(row.d),[[b('Mở bản '+row.rev,'/ideas open '+ref(row))]]):
    reply('Bản này chưa tách lời đăng khỏi ghi chú. Dùng Tạo thêm kênh để soạn bản riêng.');
  if(op==='open'||op==='deep'){
    if(c.confirmedAnswer)return view(c,row,false,'Đã lưu.');
    const result=await view(c,row,op==='deep');
    const warning=await noteOpened(c,row);
    return warning?{...result,text:warning+'\n'+result.text}:result;
  }
  if(['approve','saveapprove','assign','feedback','vote','exclude'].includes(op))
    return teamAction(c,row,op,base,[field,...rest].filter(Boolean),{view,revise,ask});
  if(op==='history')return history(c,row,field);
  if(op==='compare'){
    if(!Number.isSafeInteger(+field)||+field<1)return reply('Chọn hai bản qua Lịch sử để so sánh.');
    return compareVersions(row,await current(c,id,+field));
  }
  if(op==='observations')return observations(c,row,field);
  if(op==='source'){
    if(row.d.assessment?.sample)return reply('Google Trends · mẫu đã chọn khi soạn\n'+evidenceText(captured(row),c.now));
    const data=await evidencePage(c,row.d.source,Number(field??1));
    if(!data)return reply('Không có trang nguồn này. Bản đã lưu vẫn mở được qua /ideas.');
    const {provenance,total,independentCount,page,pageSize,pages}=data;
    const buttons=total>1?provenance.map((e,i)=>[b('Tách nguồn '+((page-1)*pageSize+i+1),'/ideas split '+e.id)]):[];
    const link=(label,n)=>b(label,'/ideas source '+ref(row)+' '+n);
    buttons.push([...(page>1?[link('Trang trước',page-1)]:[]),b('Mở bản '+row.rev,'/ideas open '+ref(row)),
      ...(page<pages?[link('Trang sau',page+1)]:[])]);
    const manual=provenance[0]?.source==='manual';
    const rss=provenance[0]?.source==='rss';
    if(rss)buttons.push([b('Mốc chỉ số','/ideas observations '+ref(row))]);
    const count=manual&&independentCount?independentCount+' nguồn độc lập theo URL, chưa xác minh nội dung':
      manual?'ghi chú đội gửi, chưa xác minh':rss?'tín hiệu cùng nguồn RSS':'lịch của nhóm';
    return reply(['Trang '+page+'/'+pages+' · '+total+' tham chiếu · '+count,
      'Dữ liệu nguồn khi mở. Để xem căn cứ lúc chấm, mở bản '+row.rev+'.',
      ...provenance.map(e=>evidenceText(e,c.now))].join('\n\n'),buttons);
  }
  const refresh=['rescore','new','fresh'].includes(op)||
    op==='edit'&&['seconds','audience','goal'].includes(field);
  const item=refresh&&!row.d.assessment?.sample?await findItem(c,row.d.source):captured(row);
  if(op==='rescore'){
    if(!writable(c,row))return denied();
    if(base!==String(row.rev))return view(c,row,false,'Nút cũ. Hãy kiểm tra bản mới nhất.');
    if(!item)return view(c,row,false,'Chưa có nguồn để tính lại. Giữ nguyên điểm và nội dung.');
    const params=contentSettings(c,row.d);
    const fit=assessment(c,item,{...params,weights:c.s.weights},row.d.seen);
    const updated=await revise(c,row,{assessment:fit,...reweighted(row.d.context,context(c)),state:'nháp'});
    return updated?view(c,updated,true,'Tính theo trọng số hiện tại và nguồn mới nhất, giữ yêu cầu của bản. '+
      describe(row.d.assessment)+' → '+describe(fit)+'. Bản cũ còn trong lịch sử.'):
      view(c,await current(c,id),false,'Có thay đổi khác. Kiểm tra lại trước khi tính.');
  }
  if(op==='new'||op==='fresh'){
    if(base!==String(row.rev))return view(c,row,false,'Nút cũ. Hãy chọn lại trên bản mới nhất.');
    return branch(c,row,item,op,field,rest[0]);
  }
  if(op==='copy'||op==='save'&&!writable(c,row)&&row.rev===+base)return branch(c,row,item,'copy');
  if(!writable(c,row))return denied();
  const prev=String(row.rev)===base?row:Number(base)>0?await current(c,id,Number(base)):null;
  const stale=()=>view(c,row,false,'Nút cũ hoặc đã xử lý. Đây là bản mới nhất.');
  if(!prev)return stale();
  let change,replace=false;
  if(op==='edit'||op==='channel'){
    const f=op==='channel'?'channel':field;
    const fields=['hook','cta','audience','goal','tone','copy','deadline','seconds','source','note'];
    if(row.rev!==prev.rev&&(op==='channel'||!f||!rest.length))return stale();
    if(!f&&op==='edit')return reply('Chọn phần cần sửa.',fields.map((k,i)=>
      [b(['Mở đầu','CTA','Đối tượng','Mục tiêu','Giọng','Kịch bản','Hạn','Số giây','Mã nguồn','Kết quả'][i],'/ideas edit '+ref(row)+' '+k)]));
    if(!f||(!fields.includes(f)&&f!=='channel'))return stale();
    const value=op==='channel'?outputName(field):rest.join(' ');
    const cmd='/ideas '+op+' '+ref(row)+(op==='edit'?' '+f:'');
    if(f==='channel'&&!channels.includes(value))return reply('Chọn kênh đầu ra cho bản này.',channels.map(ch=>[b(ch,cmd+' '+ch)]));
    const target='Bản '+row.rev+(row.d.subject?' · '+clipText(row.d.subject,80):'');
    const retry=text=>c.promptCommand===cmd?ask(c,cmd,text+' '+target):reply(text);
    if(!value)return ask(c,cmd,'Nhập giá trị mới cho '+f+'. '+target);
    if(value.length>1200)return retry('Hãy rút gọn còn 1.200 ký tự. Bản cũ vẫn còn.');
    if(row.rev!==prev.rev&&(prev.d[f]!==row.d[f]||f==='copy'&&body(prev.d)!==body(row.d))){
      const token=crypto.randomUUID().slice(0,8);
      const saved=await savePrompt(c,cmd,{value,token});
      if(saved===null)return reply(promptUpgrade+' Bản của nhóm vẫn được giữ.');
      if(!saved)return denied();
      return reply('Xung đột '+f+'. Trước đó “'+(prev.d[f]??'chưa có')+'”. Nhóm đang dùng “'+(row.d[f]??'chưa có')+
        '”. Bạn muốn dùng “'+value+'”. Hoặc trả lời bằng giá trị khác.',
        [[b('Dùng bản của tôi','/ideas minevalue '+ref(row)+' '+token),b('Giữ bản nhóm','/ideas groupvalue '+ref(row)+' '+token)]]);
    }
    if(f==='seconds'&&!/^\d{1,5}$/.test(value))return retry('Cần số giây nguyên. Bản cũ vẫn còn.');
    const d=row.d;
    const manual={...manualFields(d),[f]:true};
    change={[f]:f==='seconds'?Number(value):value,manual};
    let evidence=item;
    if(f==='source'){
      const source=Number.isSafeInteger(+value)?await findItem(c,+value):null;
      if(!source)return retry('Không tìm thấy nguồn trong nhóm. Dùng /trends để xem lại.');
      change={source:source.id,subject:clipText(source.title,180),manual,seen:false};
      if(source.source==='rss'){
        const permit=await evidenceGuard(c,source);
        if(!permit)return reply(expiredMessage);
        c.trendGuard=permit;
        change.trendGuard=permit;
      }
      evidence=source;
    }
    if(f!=='note')change.state='nháp';
    const k=f==='channel'?'channels':f;
    const params=contentSettings(c,d);
    if(inputs.includes(k)){
      params[k]=f==='channel'?[value]:change[f];
      if(d.context){
        change.context=structuredClone(d.context);
        change.context.values??={};
        change.context.origin??={};
        change.context.values[k]=params[k];
        change.context.origin[k]='chỉnh tay';
      }
    }
    if(f==='channel'&&value===d.channel)return view(c,row,false,'Bản này đã dùng kênh vừa chọn.');
    if(['channel','seconds','source','audience','goal','tone'].includes(f)){
      const source=evidence??{id:d.source,title:d.subject??'',kind:'hypothesis'};
      const candidate=template(params,source,d.variant);
      if(['channel','source','audience','goal','tone'].includes(f)){
        if(!manual.hook)change.hook=candidate.hook;
        if(!manual.cta)change.cta=candidate.cta;
        if(f==='source'){
          change.focus=candidate.focus;
          change.specificPurpose=candidate.specificPurpose;
          change.discreet=!!candidate.discreet;
          change.suggested=candidate.suggested;
        }
      }
      change.generated=script({...d,...change});
      if(!manual.copy)change.copyVersion=1;
      if(f==='channel'){
        const previous=await previousCopy(c,row,value);
        const existing=manual.copy?d.copy:null;
        if(existing||previous){
          const choice=rest[0];
          if(choice==='recall'&&previous){
            change.copy=previous;
            manual.copy=true;
          }else if(choice==='replace')delete manual.copy;
          else if(choice!=='keep'||!existing)
            return copyChoice(row,cmd+' '+value,change,existing,previous);
          change.writtenAt=rememberCopy(row,manualFields(d));
        }
      }
      if(f!=='seconds'&&!manual.copy)change.copy=undefined;
    }
    if(['seconds','source','audience','goal'].includes(f)&&(d.context||f==='source'))
      change.assessment=assessment(c,evidence,params,change.seen??d.seen);
  }else{
    if(prev.rev!==row.rev)return stale();
    if(op==='minevalue'||op==='groupvalue'){
      const p=await readPrompt(c);
      if(!p?.action.startsWith('{'))return stale();
      const conflict=JSON.parse(p.action);
      if(typeof conflict.value!=='string'||conflict.token!==field||!conflict.cmd.includes(' '+ref(row)+' '))return stale();
      const resolved=op==='groupvalue'?await view(c,row,false,'Giữ bản nhóm.'):
        await ideas(c,conflict.cmd.slice(7)+' '+conflict.value);
      await clearPrompt(c,p.action);
      return resolved;
    }
    if(op==='restore'&&field){
      const past=Number.isSafeInteger(+field)?await current(c,id,+field):null;
      if(!past)return stale();
      change={...past.d,state:'nháp'};
      replace=true;
    }else if(['save','skip','restore'].includes(op))change={state:op==='skip'?'bỏ qua':'nháp'};
    else return reply('Chọn thao tác từ /ideas.');
  }
  const updated=await revise(c,row,change,[],replace);
  return updated?view(c,updated,false,'Đã lưu.'):view(c,await current(c,id),false,'Đã có thay đổi khác, hãy kiểm tra lại.');
}
