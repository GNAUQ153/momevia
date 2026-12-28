import {config,capabilities,matchesDatabase} from './config.mjs';
import {defaults,getSettings} from './settings.mjs';
import {aiCapability} from './ai.mjs';
import {first} from './store.mjs';

// Chỉ đọc. Không trả về ID, cấu hình bí mật, dữ liệu nhóm hay thông báo lỗi thô.
export async function diagnose(env,{chat,topic}={}){
  const k=config(env);
  const report={...capabilities(env,chat),database:'Thiếu binding BOT_DB riêng. Chưa thể lưu.',
    target:'Chưa kiểm tra đích. Xem /calendar, chỉ chọn đích nếu cần phát theo lịch.',
    schedule:'Xem /calendar trước khi bật lịch.',ai:aiCapability(env,defaults,env.CLOCK?.()??Date.now())};
  if(!env.BOT_DB)return report;
  if(!await matchesDatabase(env)){
    report.database='Không xác minh được BOT_DB. Kiểm binding, migration và BOT_DB_TAG.';
    return report;
  }
  try{
    const db=env.BOT_DB;
    if(typeof db.batch!=='function'){
      report.database='BOT_DB thiếu hỗ trợ giao dịch. Kiểm tra binding D1.';
      return report;
    }
    const schema=await first(db,`SELECT
      (SELECT count(*) FROM sqlite_schema WHERE type='trigger' AND tbl_name='evidence'
        AND name IN ('evidence_substring_insert','evidence_substring_update','evidence_substring_delete')) AS hooks,
      (SELECT count(*) FROM sqlite_schema WHERE type='trigger' AND name IN (
        'rss_previous_metric','idea_heads_insert','idea_heads_update','idea_heads_delete')) historyHooks,
      (SELECT count(*) FROM sqlite_schema WHERE type='index' AND name IN (
        'updates_pending_head','topic_prompts_expiry')) workIndexes,
      tp.topic,f.rowid,f.group_tail,z.version,marks.pinned,reads.opened,filters.expires,heads.rev,
      basis.token,obs.seq,b.tag,d.retried_by,d.approved_by,m.delivery_id,r.metric_at,e.checked,tc.until_at,turn.due
      FROM database_identity b LEFT JOIN deliveries d ON 0 LEFT JOIN exposure_parts m ON 0
      LEFT JOIN evidence r ON 0 LEFT JOIN schedule_events e ON 0
      LEFT JOIN telegram_cooldowns tc ON 0 LEFT JOIN delivery_turns turn ON 0
      LEFT JOIN evidence_substring f ON 0 LEFT JOIN rss_buffer z ON 0
      LEFT JOIN idea_reads reads ON 0 LEFT JOIN idea_marks marks ON 0 LEFT JOIN idea_filters filters ON 0
      LEFT JOIN topic_prompts tp ON 0 LEFT JOIN idea_heads heads ON 0 LEFT JOIN idea_basis basis ON 0 LEFT JOIN rss_observations obs ON 0 LIMIT 1`);
    if(schema?.hooks!==3||schema.historyHooks!==4||schema.workIndexes!==2){
      report.database='Thiếu cấu trúc đồng bộ tìm kiếm hoặc lịch sử, hoặc chỉ mục xử lý lệnh. Kiểm tra migration và đối soát chỉ mục trên bản sao.';
      return report;
    }
    report.database=env.BOT_DB_TAG?'DB khớp định danh và cấu trúc kiểm tra.':
      'Có cấu trúc kiểm tra. Chưa đối chiếu BOT_DB_TAG, cần xác minh đích.';
    if(chat==null)return report;
    const g=k.bot+':'+String(chat);
    const target=await first(db,'SELECT topic,target_version FROM groups WHERE g=? AND bot=? AND chat=?',g,k.bot,String(chat));
    if(!target){
      report.target='Chưa kết nối nhóm này. Quản trị tin cậy dùng /start.';
      return report;
    }
    const row=await first(db,'SELECT active,target,scan,next_scan,paused_until FROM schedules WHERE g=?',g);
    const s=await getSettings(db,g),now=env.CLOCK?.()??Date.now();
    report.ai=aiCapability(env,s,now);
    if(target.topic==null)report.target='Chưa chọn đích phát. Vẫn trả lời lệnh trong nhóm được phép.';
    else if(topic==null)report.target='Đã chọn đích phát. Chưa đối chiếu chủ đề hiện tại.';
    else
      report.target=target.topic===topic?'Khớp chủ đề đã chọn. Vẫn phải kiểm quyền trước khi phát.':
        'Sai chủ đề. Kiểm tra đích, giữ nguyên lịch cũ.';
    report.schedule=[row?.active&&row.target===target.target_version?'Đã bật lịch':'Chưa bật gửi',
      row?.paused_until>now?'đang tạm dừng':'',
      row?.scan&&row.next_scan!=null?'có mốc quét':'chưa có mốc quét'].filter(Boolean).join(' · ');
  }catch{
    report.database='Không đọc được cấu trúc hoặc dữ liệu. Kiểm phiên bản migration và quyền đọc D1.';
  }
  return report;
}
