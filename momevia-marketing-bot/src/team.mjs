import {all,first,stmt,once,reply,button as b,json,denied,roleOf} from './store.mjs';
import {defaults,resolveSettings,validField,settingsCommand} from './settings.mjs';
import {clipText} from './text.mjs';

const adminAt="EXISTS (SELECT 1 FROM members WHERE g=? AND user=? AND role='admin')";
const campaignRev="coalesce((SELECT max(rev) FROM settings_versions WHERE g=? AND field='campaign'),0)";
const campaignDraft="EXISTS (SELECT 1 FROM settings_drafts WHERE g=? AND user=? AND field='campaign')";
const latestCampaign='SELECT rowid AS pick,* FROM campaigns WHERE g=? AND name=? ORDER BY rev DESC LIMIT 1';

function localDate(c){
  const parts=new Intl.DateTimeFormat('en-CA',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:c.s.timezone})
    .formatToParts(c.now);
  const fields=Object.fromEntries(parts.map(p=>[p.type,p.value]));
  return fields.year+'-'+fields.month+'-'+fields.day;
}
export async function effective(c){
  c.versions=c.s.versions;
  c.campaignVersion=null;
  c.campaignFields=[];
  if(!c.s.campaign)return c.s;
  const r=await first(c.db,latestCampaign,c.g,c.s.campaign);
  if(!r||r.expires<localDate(c))return {...c.s,campaign:''};
  const fields=JSON.parse(r.body);
  c.campaignVersion=r.rev;
  c.campaignFields=Object.keys(fields);
  return resolveSettings(c.s,fields);
}
export async function campaign(c,arg){
  const {db,g,s,user,now}=c;
  const [op,name,expires,version,...input]=arg.split(/\s+/);
  const selectedRev=s.versions?.campaign??0;
  const date=localDate(c);
  const pick=r=>b('Dùng '+r.name,`/campaign use ${r.pick} ${selectedRev}`);
  const selectionGuard=`${campaignRev}=? AND NOT ${campaignDraft} AND coalesce((SELECT value
    FROM settings_versions WHERE g=? AND field='timezone' ORDER BY rev DESC LIMIT 1),?)=?`;
  const ready=[g,selectedRev,g,user,g,json(defaults.timezone),json(s.timezone)];
  const select=(name,condition,...params)=>stmt(db,`INSERT INTO settings_versions (g,field,rev,value,user,at,action)
    SELECT ?,'campaign',?,?,?,?,? WHERE ${condition}`,
    g,selectedRev+1,json(name),user,now,c.key,...params);
  const selected=()=>first(db,"SELECT value FROM settings_versions WHERE g=? AND field='campaign' AND action=? AND user=?",g,c.key,user);
  const changed=()=>reply('Chiến dịch, lựa chọn nhóm hoặc nháp đã đổi. Mở lại trước khi chọn.',
    [[b('Chiến dịch','/campaign'),b('Nháp chiến dịch','/settings diff campaign')]]);
  if(op==='use'){
    if(c.role!=='admin')return denied();
    const r=/^\d+$/.test(name??'')&&Number.isSafeInteger(Number(name))&&await first(db,`SELECT rowid AS pick,* FROM campaigns s
      WHERE s.g=? AND s.rowid=? AND NOT EXISTS(SELECT 1 FROM campaigns a WHERE a.g=s.g AND a.name=s.name AND a.rev>s.rev)`,g,Number(name));
    if(!r||expires!==String(selectedRev))return changed();
    if(r.expires<date)return reply('Chiến dịch đã hết hạn theo múi giờ nhóm. Xem /campaign để chọn bản khác.');
    await once(c,[select(r.name,`${adminAt} AND ${selectionGuard} AND EXISTS(SELECT 1 FROM campaigns t
      WHERE t.g=? AND t.rowid=? AND t.expires>=? AND NOT EXISTS(SELECT 1 FROM campaigns a
        WHERE a.g=t.g AND a.name=t.name AND a.rev>t.rev))`,g,user,...ready,g,r.pick,date)],'campaign.use',true);
    return await selected()?reply('Đã dùng chiến dịch '+r.name+' bản '+r.rev+'.',[[b('Chiến dịch','/campaign')]]):changed();
  }
  if(op==='save'||op==='save-use'){
    if(c.role!=='admin')return denied();
    const use=op==='save-use';
    const fields=['channels','goal','tone','brand','templates','audience','industry','keywords','hashtags','resources','seconds','people',
      'face','budgetVnd','exclude','deadline','weights','limit','language'];
    let obj;
    try{obj=JSON.parse(input.join(' '))}catch{}
    if(!/^[\p{L}\d_-]{1,40}$/u.test(name??'')||!expires||!validField('deadline',expires)||
      !/^\d{1,8}$/.test(version)||!obj||typeof obj!=='object'||Array.isArray(obj)||
      !Object.entries(obj).every(([k,v])=>fields.includes(k)&&validField(k,v)))
      return reply('Cú pháp /campaign save Tet 2027-02-10 0 {"tone":"gần gũi"}. Cần ngày hết hạn và phiên bản hiện tại. Chỉ sửa nội dung. Xem /campaign.');
    if(use&&expires<date)return reply('Ngày hết hạn đã qua theo múi giờ nhóm. Chọn ngày còn hiệu lực để lưu và dùng.');
    const writes=[stmt(db,`INSERT INTO campaigns SELECT ?,?,?,?,?,?,? WHERE ${adminAt} AND
      coalesce((SELECT max(rev) FROM campaigns WHERE g=? AND name=?),0)=?${use?' AND '+selectionGuard:''}`,
      g,name,+version+1,expires,json(obj),now,user,g,user,g,name,+version,...(use?ready:[]))];
    if(use)writes.push(select(name,'changes()=1'));
    const saved=await once(c,writes,'campaign.save',true);
    if(use)return await selected()?reply('Đã lưu và dùng '+name+' bản '+(+version+1)+'.',[[b('Chiến dịch','/campaign')]]):changed();
    const latest=await first(db,latestCampaign,g,name);
    if(!saved||!latest||latest.rev!==+version+1||latest.body!==json(obj)||latest.user!==user||latest.expires!==expires)
      return reply('Phiên bản đã đổi hoặc không khớp. Dữ liệu nhóm còn nguyên. Xem /campaign show '+name);
    return reply('Đã lưu '+name+' bản '+latest.rev+'.',latest.expires>=date?[[pick(latest)]]:[]);
  }
  if(op==='show'&&name){
    const r=await first(db,latestCampaign,g,name);
    return reply(r?name+' · bản '+r.rev+' · hết hạn '+r.expires+'\n'+r.body:'Chưa có chiến dịch này.',
      r&&c.role==='admin'&&r.expires>=date?[[pick(r)]]:[]);
  }
  const rows=await all(db,`SELECT rowid AS pick,name,max(rev) rev,expires FROM campaigns WHERE g=? GROUP BY name ORDER BY at DESC LIMIT 20`,g);
  return reply(['Đang chọn '+(s.campaign||'chưa chọn')+'. /campaign show tên để xem chi tiết.',
    ...rows.map(r=>r.name+' · v'+r.rev+' · '+r.expires+(r.expires<date?' · đã hết hạn':'')),
    'Quản trị lưu bằng /campaign save Tet 2027-02-10 0 {"tone":"ấm áp"}. Dùng save-use để lưu và dùng ngay. Sửa bằng số phiên bản hiện tại.'].join('\n'),
    c.role==='admin'?rows.filter(r=>r.expires>=date).map(r=>[pick(r)]):[]);
}
export async function competitors(c,arg){
  if(arg.startsWith('set '))return settingsCommand(c,'set competitors '+arg.slice(4));
  return reply('Theo dõi nội bộ · '+(c.s.competitors.join(', ')||'chưa có danh sách')+
    '. /competitors set tên A, tên B tạo nháp. Áp dụng bằng /settings apply competitors. Dùng /analyze cho ghi chú, chỉ tìm trong kho đã có.',
    c.s.competitors.filter(q=>new TextEncoder().encode(q).length<54).slice(0,8).map(q=>[b('Tìm '+q,'/search '+q)]));
}
export async function tasks(c,arg){
  const {db,user,g,role}=c;
  const [op,id,rev,...parts]=arg.split(/\s+/);
  if(op==='done'){
    const result=parts.join(' ');
    if(!result||result.length>800||!/^\d+$/.test(rev))return reply('Gửi /tasks done mã_việc phiên_bản kết_quả. Xem /tasks.');
    const r=await first(db,'SELECT * FROM assignments WHERE g=? AND id=? AND rev=?',g,id,+rev);
    if(!r||r.assignee!==user&&role==='member')return denied();
    if(r.result)return reply('Việc đã có kết quả. Xem /tasks.');
    const saved=await once(c,[stmt(db,`UPDATE assignments SET result=? WHERE g=? AND id=? AND rev=? AND result IS NULL`,
      result,g,id,+rev)],'task.done',true);
    if(!saved)return reply('Kết quả đã thay đổi. Xem lại /tasks trước khi tiếp tục.');
    return reply('Đã ghi nhận kết quả nội bộ. Xem /tasks.');
  }
  const rows=await all(db,`SELECT * FROM assignments WHERE g=? AND (assignee=? OR ?!='member')
    ORDER BY at DESC LIMIT 15`,g,user,role);
  return reply(['Việc nội bộ · /tasks done mã_việc phiên_bản kết_quả',
    ...rows.map(r=>r.id+' '+r.rev+' · '+r.task+' · '+(r.result??'đang làm'))].join('\n'),
    rows.map(r=>[b('Mở '+clipText(r.task,32),'/ideas open '+r.id+' '+r.rev)]));
}
export async function teamAction(c,row,op,base,parts,api){
  const {db,g,user,role,now}=c;
  const {id,rev}=row;
  const params=[g,id,rev];
  const action='/ideas '+op+' '+id+' '+rev;
  if(+base!==rev)return api.view(c,row,false,'Bản này đã thay đổi. Hãy kiểm tra trước khi tiếp tục.');
  if(op==='vote'){
    const value=Number(parts[0]);
    if(![-1,0,1].includes(value))return reply('Chọn hữu ích hoặc chưa phù hợp.');
    await once(c,[stmt(db,`INSERT INTO feedback VALUES(?,?,?,?,?,?) ON CONFLICT(g,id,rev,user)
      DO UPDATE SET vote=excluded.vote,at=excluded.at`,...params,user,value,now)],'feedback');
    return teamAction(c,row,'feedback',rev,[],api);
  }
  if(op==='feedback'){
    const tally=await first(db,'SELECT sum(vote=1) yes,sum(vote=-1) no FROM feedback WHERE g=? AND id=? AND rev=?',...params);
    return reply('Bản '+rev+' · hữu ích '+(tally.yes??0)+' · chưa phù hợp '+(tally.no??0)+
      '. Phản hồi không tự thay đổi cấu hình. Quản trị có thể đưa chủ đề vào nháp loại trừ.',
      [[b('Rút đánh giá','/ideas vote '+id+' '+rev+' 0')],
       ...(role==='admin'&&tally.no?[[b('Đề xuất loại trừ','/ideas exclude '+id+' '+rev)]]:[])]);
  }
  if(op==='exclude'){
    if(role!=='admin')return denied();
    if(await first(db,"SELECT 1 FROM settings_drafts WHERE g=? AND user=? AND field='exclude'",g,user))
      return reply('Đã có nháp bộ lọc. Kiểm tra /settings diff exclude trước.');
    return settingsCommand(c,'set exclude '+json([...new Set([...c.s.exclude,clipText(row.d.subject,160)])]));
  }
  if(!['admin','editor'].includes(role))return denied();
  if(op==='approve'||op==='saveapprove'){
    if(row.d.state!=='nháp'&&(op!=='saveapprove'||row.d.state!=='xem trước'))
      return reply('Lưu thành nháp trước khi duyệt. Bản gốc vẫn mở được trong /ideas.');
    const updated=await api.revise(c,row,{state:'đã duyệt'},[],false,true);
    return updated?api.view(c,updated,false,'Duyệt nội bộ, chưa xuất bản.'):
      reply('Bản này hoặc quyền đã đổi. Mở lại /ideas trước khi duyệt.');
  }
  if(row.d.state!=='đã duyệt')return reply('Cần duyệt bản nháp trước khi giao. Có thể xem và chỉnh trong /ideas.');
  if(!parts.length)return api.ask(c,action,'Nhập ID thành viên trong nhóm và phần việc.');
  const [assignee,...body]=parts;
  const task=body.join(' ');
  if(!task||task.length>500||!await roleOf(db,g,assignee))
    return reply('Cần thành viên đã được cấp quyền trong nhóm và nội dung tối đa 500 ký tự.');
  const assign=stmt(db,`INSERT INTO assignments SELECT ?,?,?,
    (SELECT user FROM members WHERE g=? AND user=?),?,?,NULL WHERE EXISTS
    (SELECT 1 FROM revisions WHERE g=? AND id=? AND rev=? AND action=?)`,g,id,rev+1,g,assignee,task,now,g,id,rev+1,c.key);
  const updated=await api.revise(c,row,{state:'đã giao'},[assign],false,true);
  return updated?api.view(c,updated,false,'Giao nội bộ. Xem /tasks, không gửi ra ngoài.'):
    reply('Bản này hoặc quyền đã đổi. Mở lại /ideas trước khi giao.');
}
