import {all,button as b,denied,first,once,reply,stmt} from './store.mjs';
import {validTrendGuard,evidenceGuard} from './trend-guard.mjs';

const pageSize=12;
const searchWindow=pageSize*12;
const searchLifetime=30*60000;
const home=b('Kho nhóm','/ideas');
const labels={
  all:'Tất cả',mine:'Tôi tạo',campaign:'Chiến dịch',read:'Đã đọc',unread:'Chưa đọc',
  pinned:'Đã ghim',later:'Để sau',recent:'Mở gần đây',find:'Tìm trong ý tưởng',
};
const flags={pin:'pinned',unpin:'pinned',later:'later',unlater:'later'};
const ref=r=>r.id+' '+r.rev;
const clock=c=>c.env?.CLOCK?.()??Date.now();
const normalized=s=>String(s??'').toLowerCase().normalize('NFD')
  .replace(/\p{M}/gu,'').replaceAll('đ','d').replace(/\s+/gu,' ').trim();
const access=`EXISTS(SELECT 1 FROM members WHERE g=? AND user=? AND role=?)`;
const member=c=>[c.g,c.user,c.role??''];
const refresh=()=>reply('Không tìm thấy bản trong nhóm hoặc lựa chọn đã cũ. Mở lại kho để tiếp tục.',[[home]]);
const missing=e=>/no such table: (?:main\.)?idea_(?:reads|marks|filters)\b/i.test(e.message);
const warning='Chưa lưu được dấu cá nhân. Kiểm tra D1 và bản nâng cấp kho, vẫn có thể xem ý tưởng.';
const write=(c,statement,op)=>once({...c,key:'library-'+c.key},[statement],'library.'+op,true);

function mark(c,id,rev,op){
  // Chỉ dùng từ khóa SQL lấy từ bảng đóng. Cả vai trò và phiên bản
  // được kiểm tra trong lệnh ghi, kể cả với lời gọi nội bộ không có claim.
  const {db,g,user}=c;
  const source=' FROM revisions r WHERE r.g=? AND r.id=? AND r.rev=? AND '+access;
  const key=[g,id,rev,...member(c)];
  if(Object.hasOwn(flags,op)){
    const column=flags[op];
    return stmt(db,`INSERT INTO idea_marks(g,user,id,${column})
      SELECT r.g,?,r.id,?${source}
      ON CONFLICT(g,user,id) DO UPDATE SET ${column}=excluded.${column}`,
      user,op.startsWith('un')?0:1,...key);
  }
  const opened=op==='open';
  // Dùng số thứ tự cục bộ để phân biệt những lượt có cùng đồng hồ.
  return stmt(db,`INSERT INTO idea_reads(g,user,id,rev,is_read,opened)
    SELECT r.g,?,r.id,r.rev,?,${opened?
      '(SELECT coalesce(max(opened),0)+1 FROM idea_reads WHERE g=? AND user=?)':'0'}${source}
    ON CONFLICT(g,user,id,rev) DO UPDATE SET is_read=excluded.is_read
      ${opened?',opened=excluded.opened':''}`,
    user,op==='unread'?0:1,...(opened?[g,user]:[]),...key);
}

// Chỉ gọi sau khi tìm thấy đúng bản mà người dùng chủ động mở.
export async function noteOpened(c,row){
  if(!row||c.scheduleClaim)return '';
  try{
    return await write(c,mark(c,row.id,row.rev,'open'),'open')?'':warning;
  }catch(e){
    if(missing(e))return warning;
    throw e;
  }
}
export function libraryButtons(row){
  return [b('Ghim','/ideas pin '+ref(row)),b('Để sau','/ideas later '+ref(row)),
    b('Dấu của tôi','/ideas marks '+ref(row))];
}

async function marks(c,id,rev,op){
  if(!id||!Number.isSafeInteger(rev)||rev<1)return refresh();
  if(op!=='marks'&&!await write(c,mark(c,id,rev,op),op))return refresh();
  const row=await first(c.db,`SELECT r.id,r.rev,h.is_read,m.pinned,m.later
    FROM revisions r LEFT JOIN idea_reads h ON h.g=r.g AND h.id=r.id AND h.rev=r.rev AND h.user=?
    LEFT JOIN idea_marks m ON m.g=r.g AND m.id=r.id AND m.user=?
    WHERE r.g=? AND r.id=? AND r.rev=? AND ${access}`,c.user,c.user,c.g,id,rev,...member(c));
  if(!row)return refresh();
  const action=(label,name)=>b(label,'/ideas '+name+' '+ref(row));
  return reply(['Dấu của tôi · bản '+rev,
    [row.is_read?'Đã đọc':'Chưa đọc',row.pinned?'Đã ghim':'',row.later?'Để xử lý sau':''].filter(Boolean).join(' · '),
    'Đọc theo từng bản. Ghim và để sau áp dụng cho cả ý tưởng.',
    'Nút chỉ thay dấu của người bấm. Tin trả lời hiển thị trong cuộc trò chuyện này.'].join('\n'),[
      [row.is_read?action('Đánh dấu chưa đọc','unread'):action('Đánh dấu đã đọc','read')],
      [row.pinned?action('Bỏ ghim','unpin'):action('Ghim','pin'),
        row.later?action('Bỏ để sau','unlater'):action('Để xử lý sau','later')],
      [action('Mở bản '+rev,'open'),home],
    ]);
}

const menu=[
  [b('Chưa đọc','/ideas unread'),b('Đã đọc','/ideas read'),b('Tôi tạo','/ideas mine')],
  [b('Đã ghim','/ideas pinned'),b('Để sau','/ideas later'),b('Mở gần đây','/ideas recent')],
  [home,b('Tìm ý tưởng','/ideas find'),b('Bộ nhớ','/ideas memory')],
];
const howToFind=()=>reply('Gõ /ideas find kèm cụm từ trong tiêu đề, mở đầu, CTA hoặc nội dung chính. '+
  'Dùng /search để tìm bằng chứng. Trong nhóm, mọi người đều thấy câu hỏi và tin trả lời.',[[home]]);

// Lấy mốc của bản đã hiển thị, kể cả khi bản mới vừa được tạo hoặc vừa đổi dấu.
// Không đặt tên chiến dịch hoặc câu tìm có thể dài vào callback Telegram.
async function anchor(c,key){
  return first(c.db,`SELECT r.at,i.rowid position,json_extract(r.body,'$.campaign') campaign
    FROM revisions r JOIN ideas i USING(g,id) WHERE r.g=? AND r.rowid=? AND ${access}`,
    c.g,key,...member(c));
}
async function queryPage(c,filter,dir,edge,term,campaign,legacy,hasHeads=true){
  const {db,g,user}=c;
  const recently=filter==='recent';
  const byMark=filter==='pinned'||filter==='later';
  const descending=dir!=='p';
  const order=descending?'DESC':'ASC',cmp=descending?'<':'>';
  const heads=hasHeads&&!legacy&&!recently;
  const date= heads?'l.at':'r.at',position=heads?'l.position':'i.rowid';
  const where=[heads?'l.g=?':'r.g=?',access],args=[g,...member(c)];
  if(recently){
    where.push('h.opened>0 AND h.opened=(SELECT MAX(v.opened) FROM idea_reads v WHERE v.g=h.g AND v.user=h.user AND v.id=h.id)');
    if(edge){where.push('h.opened'+cmp+'?');args.push(edge)}
  }else{
    if(!heads)where.push('r.rev=(SELECT max(v.rev) FROM revisions v WHERE v.g=r.g AND v.id=r.id)');
    if(edge){
      where.push('('+date+','+position+')'+cmp+'(?,?)');
      args.push(edge.at,edge.position);
    }
    if(filter==='mine'){where.push('i.owner=?');args.push(user)}
    if(filter==='campaign'){where.push("json_extract(r.body,'$.campaign')=?");args.push(campaign)}
    if(byMark){
      where.push('m.g=? AND m.user=? AND m.'+filter+'=1');
      args.push(g,user);
    }
    if(filter==='read')where.push('h.is_read=1');
    if(filter==='unread')where.push('coalesce(h.is_read,0)=0');
  }
  const fields=term?`,json_extract(r.body,'$.hook') hook,json_extract(r.body,'$.cta') cta,
      coalesce(json_extract(r.body,'$.copy'),json_extract(r.body,'$.generated')) main`:'';
  const marks=legacy?'NULL is_read,NULL pinned,NULL later':'h.is_read,m.pinned,m.later';
  // Bắt đầu từ dấu cá nhân để không dò toàn bộ lịch sử khi chỉ ghim vài mục.
  const from=byMark?'idea_marks m CROSS JOIN ':'';
  const scope=byMark?' ON l.g=m.g AND l.id=m.id':'';
  const owner=filter==='mine'?' CROSS JOIN ideas i ON i.g=l.g AND i.id=l.id':'';
  const source=heads?from+'idea_heads l'+scope+owner+
    ' CROSS JOIN revisions r ON r.g=l.g AND r.id=l.id AND r.rev=l.rev':
    byMark?from+'ideas i ON i.g=m.g AND i.id=m.id CROSS JOIN revisions r ON r.g=i.g AND r.id=i.id':
    'revisions r JOIN ideas i USING(g,id)';
  try{
    return await all(db,`SELECT r.id,r.rev,${recently?'h.opened':'r.rowid'} cursor,
      json_extract(r.body,'$.subject') subject,json_extract(r.body,'$.state') state,
      json_extract(r.body,'$.channel') channel,json_extract(r.body,'$.trendGuard') permission,
      e.region,e.scope,e.published,e.collected,e.title,${marks}${fields}
    FROM ${source}
    LEFT JOIN evidence e ON e.g=r.g AND e.id=json_extract(r.body,'$.source') AND e.source='rss'
    ${legacy?'':`${recently?'JOIN':'LEFT JOIN'} idea_reads h ON h.g=r.g AND h.user=? AND h.id=r.id AND h.rev=r.rev`}
    ${legacy||byMark?'':'LEFT JOIN idea_marks m ON m.g=r.g AND m.user=? AND m.id=r.id'}
    WHERE ${where.join(' AND ')}
    ORDER BY ${recently?'h.opened '+order:date+' '+order+','+position+' '+order} LIMIT ?`,
      ...(legacy?[]:byMark?[user]:[user,user]),...args,(term?searchWindow:pageSize)+1);
  }catch(error){
    if(!heads||!/no such table: (?:main\.)?idea_heads\b/i.test(error.message))throw error;
    return queryPage(c,filter,dir,edge,term,campaign,legacy,false);
  }
}

async function browse(c,filter,input,page,legacy=false){
  let edge,term='',token='',campaign=input;
  const dir=page?.[0]??'n';
  if(page){
    const key=Number(page[1]);
    if(!['n','p'].includes(dir)||!Number.isSafeInteger(key)||key<=0)return refresh();
    edge=filter==='recent'?key:await anchor(c,key);
    if(!edge)return refresh();
    if(filter==='campaign')campaign=edge.campaign;
  }
  if(filter==='find'){
    if(page){
      token=page[2];
      if(!token)return refresh();
      const saved=await first(c.db,`SELECT term FROM idea_filters
        WHERE g=? AND user=? AND token=? AND expires>? AND ${access}`,c.g,c.user,token,clock(c),...member(c));
      if(!saved)return reply('Lượt tìm này đã hết hạn hoặc thuộc người khác. Gõ /ideas find và cụm từ để tìm lại.',[[home]]);
      term=saved.term;
    }else{
      term=normalized(input);
      if(!term)return howToFind();
    }
  }
  const rows=await queryPage(c,filter,dir,edge,term,campaign,legacy);
  const window=term?searchWindow:pageSize;
  const scanned=rows.slice(0,window);
  // Không để tiêu đề trong nút, dấu cá nhân hoặc tìm kiếm vượt ra khỏi
  // chủ đề/thời hạn của mẫu. Một trang RSS dùng hạn sớm nhất trong trang.
  const allowed=[],checks=new Map();
  for(const row of scanned){
    if(!row.permission&&row.region){
      const guard=await evidenceGuard(c,row);
      if(!guard)continue;
      row.permission=JSON.stringify(guard);
    }
    if(row.permission){
      const guard=JSON.parse(row.permission);
      const key=JSON.stringify({...guard,until:0});
      if(guard.until<=clock(c))continue;
      if(!checks.has(key))checks.set(key,await validTrendGuard(c,guard));
      if(!checks.get(key))continue;
    }
    if(!term||[row.subject,row.hook,row.cta,row.main].some(v=>normalized(v).includes(term)))allowed.push(row);
  }
  const found=allowed;
  const visible=found.slice(0,pageSize);
  for(const row of visible){
    if(!row.permission)continue;
    const guard=JSON.parse(row.permission);
    if(!c.trendGuard||guard.until<c.trendGuard.until)c.trendGuard=guard;
  }
  const more=found.length>pageSize||rows.length>window;
  const notes=['Kho nhóm · '+labels[filter]+(filter==='campaign'?' '+campaign:'')];
  if(term&&more&&!page){
    token=crypto.randomUUID().replaceAll('-','').slice(0,12);
    const saved=await write(c,stmt(c.db,`INSERT INTO idea_filters(g,user,token,term,expires)
      SELECT ?,?,?,?,? WHERE ${access}
      ON CONFLICT(g,user) DO UPDATE SET token=excluded.token,term=excluded.term,expires=excluded.expires`,
      c.g,c.user,token,term,clock(c)+searchLifetime,...member(c)),'filter');
    if(!saved)return refresh();
  }
  const nav=[];
  const add=(direction,row)=>{
    if(!row)return;
    const link=['/ideas page',filter,direction,row.cursor,token].filter(Boolean).join(' ');
    nav.push(b(direction==='p'?'Trang trước':'Trang sau',link));
  };
  if(page)add(dir==='n'?'p':'n',scanned[0]);
  if(more)add(dir,found.length>pageSize?visible.at(-1):scanned.at(-1));
  if(dir==='p'){visible.reverse();nav.reverse()}
  if(!visible.length)notes.push(more?'Chưa thấy trong lô này. Dùng nút chuyển trang để xét tiếp.':
    page?'Đã hết trang hoặc danh sách vừa thay đổi. Mở lại bộ lọc.':
    filter==='all'?'Chưa có bản nào. Dùng /analyze kèm mô tả.':'Chưa có ý tưởng khớp bộ lọc.');
  if(filter==='recent')notes.push('Mỗi ý hiển thị đúng phiên bản mở gần nhất.');
  if(token)notes.push('Nút tìm dùng trong 30 phút. /ideas forget xóa cụm tìm đã lưu.');
  notes.push(legacy?'Chưa có dấu cá nhân. Liên hệ quản trị để nâng cấp kho.':'Dấu theo người bấm. Tin trả lời hiển thị trong cuộc trò chuyện này.');
  const buttons=visible.map(row=>{
    const prefix=[row.is_read?'Đã đọc':'Chưa đọc',row.pinned?'Ghim':'',row.later?'Để sau':''].filter(Boolean).join(' · ');
    const title=Array.from(row.subject||'Chưa có tiêu đề').slice(0,32).join('');
    return [b([row.state,row.channel,title,'v'+row.rev,legacy?'':prefix].filter(Boolean).join(' · '),'/ideas open '+ref(row))];
  });
  return reply(notes.join('\n'),[...buttons,...(nav.length?[nav]:[]),...(legacy?[[home]]:menu)]);
}

// Chỉ hiển thị thời hạn của chính người gọi. Không trả lời bằng tiêu đề,
// câu tìm, nội dung đang sửa hoặc khóa nội bộ trên kênh chung.
async function memory(c){
  const topic=c.topic??0;
  if(!Number.isSafeInteger(topic)||topic<0)return denied();
  const prompt=topic?'topic_prompts WHERE g=? AND user=? AND topic=?':'prompts WHERE g=? AND user=?';
  let row;
  try{
    row=await first(c.db,`SELECT (SELECT expires FROM ${prompt}) AS waiting,
      (SELECT expires FROM idea_filters WHERE g=? AND user=?) AS filter WHERE ${access}`,
      c.g,c.user,...(topic?[topic]:[]),c.g,c.user,...member(c));
  }catch(e){
    if(missing(e)||/no such table: (?:main\.)?topic_prompts\b/i.test(e.message))
      return reply('Kho chưa đủ cấu trúc để xem thời hạn. Nhờ quản trị kiểm tra nâng cấp. Các bản đã lưu vẫn còn.',[[home]]);
    throw e;
  }
  if(!row)return denied();
  const now=clock(c);
  const remaining=until=>until==null?'không có':until<=now?'đã hết hạn':
    'còn khoảng '+Math.ceil((until-now)/60000)+' phút';
  return reply([
    'Bộ nhớ · người vừa bấm · tin này hiển thị trong cuộc trò chuyện.',
    'Nhập dở ở chủ đề này · '+remaining(row.waiting)+'. Dùng /cancel để dừng.',
    'Bộ lọc tìm của bạn trong nhóm · '+remaining(row.filter)+'. /ideas forget xóa cụm tìm đã lưu.',
    'Hết hạn thì bot không dùng lại. Dữ liệu tạm có thể còn đến lần dọn tiếp theo.',
    'Bản đã lưu, dấu đọc, ghim và lịch sử vẫn ở kho. Mở đúng bản để tiếp tục, kể cả sau khi bot khởi động lại.',
    'AI không nhận lịch sử chat. Khi đủ điều kiện, bot chỉ gửi loại chủ đề, kênh và yêu cầu đổi phương án. Mã lựa chọn có thể dùng lại trong 6 giờ.'
  ].join('\n'),[[home,b('Mở gần đây','/ideas recent')]]);
}

// Trả null để bộ định tuyến cũ tiếp tục xử lý mở, sửa, duyệt và lịch sử.
export async function libraryCommand(c,arg=''){
  const [op='',...args]=arg.trim().split(/\s+/);
  const page=op==='page';
  const filter=page?args.shift():op||'all';
  const action=Object.hasOwn(flags,op)||['marks','read','unread'].includes(op);
  if(!action&&!Object.hasOwn(labels,filter)&&op!=='forget'&&op!=='memory'&&!page)return null;
  if(c.scheduleClaim||!c.user||!c.role)return denied();
  try{
    if(action&&(args.length||!Object.hasOwn(labels,op)))return await marks(c,args[0],Number(args[1]),op);
    if(op==='memory')return await memory(c);
    if(op==='forget'){
      const ok=await write(c,stmt(c.db,`DELETE FROM idea_filters WHERE g=? AND user=? AND ${access}`,
        c.g,c.user,...member(c)),'forget');
      return reply(ok?'Đã xóa cụm tìm cá nhân.':'Không có bộ lọc cần xóa hoặc yêu cầu đã xử lý.',[[home]]);
    }
    if(!Object.hasOwn(labels,filter))return refresh();
    return await browse(c,filter,args.join(' '),page?args:null);
  }catch(e){
    if(missing(e)&&['all','campaign','mine'].includes(filter))return browse(c,filter,args.join(' '),page?args:null,true);
    if(missing(e))return reply(warning+' Liên hệ quản trị để nâng cấp kho.',[[home]]);
    throw e;
  }
}
