import {first,run,json} from './store.mjs';

// Bảng cũ chỉ thuộc cuộc trò chuyện không có chủ đề. Không đổi chủ đề khi thiếu bảng.
function promptScope(c){
  const topic=c.topic??0;
  if(!Number.isSafeInteger(topic)||topic<0)throw Error('Chủ đề không hợp lệ.');
  return topic>0
    ?{table:'topic_prompts',fields:'g,user,topic',where:'g=? AND user=? AND topic=?',args:[c.g,c.user,topic]}
    :{table:'prompts',fields:'g,user',where:'g=? AND user=?',args:[c.g,c.user]};
}
const missing=(e,table)=>table==='topic_prompts'&&/no such table: (?:main\.)?topic_prompts\b/i.test(e.message);
export const promptUpgrade='Kho chưa hỗ trợ nhập tiếp ở chủ đề này. Nhờ quản trị nâng cấp kho hoặc gửi trọn lệnh kèm giá trị. Các bản đã lưu vẫn còn.';

function permit(c){
  if(!c.claim)return {sql:'1',args:[]};
  return {
    sql:`EXISTS (SELECT 1 FROM updates u JOIN members m ON m.g=u.g AND m.user=u.user
      WHERE u.g=? AND u.user=? AND m.role=? AND u.claim=? AND u.state='working' AND u.due>?
        AND coalesce(json_extract(u.payload,'$.topic'),0)=?)`,
    args:[c.g,c.user,c.role,c.claim,c.env.CLOCK?.()??Date.now(),c.topic??0]
  };
}

export async function savePrompt(c,cmd,details,replacing){
  const {table,fields,where,args}=promptScope(c);
  const auth=permit(c);
  // Mỗi lần mở có khóa riêng để dọn phản hồi cũ không xóa lần nhập mới cùng lệnh.
  const action=json({cmd,origin:c.key,token:crypto.randomUUID().slice(0,8),...details});
  try{
    const result=await run(c.db,`INSERT INTO ${table}(${fields},action,expires)
      SELECT ${args.map(()=>'?').join(',')},?,? WHERE ${auth.sql}
      ${replacing?`AND EXISTS (SELECT 1 FROM ${table} WHERE ${where} AND action=?)`:''}
      ON CONFLICT(${fields}) DO UPDATE SET action=excluded.action,expires=excluded.expires`,
      ...args,action,c.now+1800000,...auth.args,...(replacing?[...args,replacing]:[]));
    return result.meta.changes>0;
  }catch(e){
    if(missing(e,table))return null;
    throw e;
  }
}

export async function readPrompt(c,includeExpired=false){
  const {table,where,args}=promptScope(c);
  try{
    return await first(c.db,`SELECT action,expires FROM ${table} WHERE ${where}${includeExpired?'':' AND expires>?'}`,
      ...args,...(includeExpired?[]:[c.now]));
  }catch(e){
    if(missing(e,table))return null;
    throw e;
  }
}

// Trước khi sửa, gắn lệnh với update đang giữ. Nội dung câu trả lời đã có trong
// payload, không sao lại nội dung nhập, quyền hoặc giá trị của một tranh chấp.
export async function bindAnswer(c,prompt,binding){
  if(!c.claim)return true;
  const {table,where,args}=promptScope(c);
  const auth=permit(c);
  const now=c.env.CLOCK?.()??Date.now();
  const result=await run(c.db,`UPDATE updates SET payload=json_set(payload,'$.promptBinding',json(?))
    WHERE bot=? AND g=? AND user=? AND claim=? AND state='working' AND due>?
      AND ${auth.sql}
      AND EXISTS(SELECT 1 FROM ${table} WHERE ${where} AND action=? AND expires>?)`,
    json(binding),c.bot,c.g,c.user,c.claim,now,...auth.args,...args,prompt.action,now);
  return result.meta.changes===1;
}

export async function committedAnswer(c,cmd){
  const edit=cmd.match(/^\/ideas edit (\S+) /);
  if(edit)return first(c.db,`SELECT id,rev FROM revisions
    WHERE g=? AND id=? AND user=? AND action=?`,c.g,edit[1],c.user,c.key);
  if(cmd==='/analyze'||cmd==='/content')
    return first(c.db,'SELECT id,1 rev FROM ideas WHERE g=? AND owner=? AND action=?',c.g,c.user,c.key);
  return null;
}

export async function clearPrompt(c,action){
  const {table,where,args}=promptScope(c);
  const auth=permit(c);
  try{
    const result=await run(c.db,`DELETE FROM ${table} WHERE ${where}${action===undefined?'':' AND action=?'}
      AND ${auth.sql}`,...args,...(action===undefined?[]:[action]),...auth.args);
    return result.meta.changes>0;
  }catch(e){
    if(missing(e,table))return null;
    throw e;
  }
}

// Chỉ cập nhật trường mà người dùng yêu cầu chấm lại, giữ nguyên phần còn lại của bản.
export function reweighted(context,live){
  const current=structuredClone(context??{});
  current.values={...current.values,weights:live.values.weights};
  current.origin={...current.origin,weights:live.origin.weights};
  current.versions={...current.versions};
  if(live.versions.weights)current.versions.weights=live.versions.weights;
  else delete current.versions.weights;
  return {context:current};
}

// Chỉ lưu số phiên bản, không chép văn bản vào một kho thứ hai.
export function rememberCopy(row,manual){
  const d=row.d;
  if(!manual.copy||!d.copy||!d.channel)return d.writtenAt;
  return {...d.writtenAt,[d.channel]:row.rev};
}

// Phân biệt cấu hình nội dung có hiệu lực. Không lưu thêm câu chữ, quyền hoặc ngân sách AI.
export async function profileKey(values,choice){
  const payload=new TextEncoder().encode(json([values,choice??null]));
  const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',payload));
  return Array.from(bytes,n=>n.toString(16).padStart(2,'0')).join('');
}

export function inheritedManual(manual){
  const {note,...content}=manual;
  return content;
}
