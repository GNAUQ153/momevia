import {config,capabilities,matchesDatabase} from './config.mjs';
import {defaults,getSettings} from './settings.mjs';
import {aiCapability} from './ai.mjs';
import {first} from './store.mjs';
import {trendSchema} from './trend-store.mjs';
import {socialStatsSchema} from './sources/social.mjs';
import {mastodonSchema} from './sources/mastodon.mjs';
import {groupEnvironment} from './group-connections.mjs';

// Khi xử lý xong, inbox xóa payload. Chỉ dùng thời điểm và đích của phản hồi đã khớp.
export async function telegramReceipt(db,g,member,topic,since=0,mode='preview') {
  const row=await first(db,`SELECT u.created, p.at AS previewed, d.updated,
    CASE WHEN d.mode='authorized' AND d.state='sent' AND d.total=(
      SELECT count(*) FROM deliveries x WHERE x.g=d.g AND x.topic=d.topic AND x.schedule=d.schedule
      AND x.kind=d.kind AND x.period=d.period AND x.owner=d.owner AND x.mode=d.mode AND x.total=d.total
      AND x.part BETWEEN 1 AND d.total AND x.state='sent') THEN 'sent'
      WHEN d.state<>'sent' THEN d.state END state
    FROM updates u
    LEFT JOIN previews p ON p.g=u.g AND p.key='u'||u.id
    LEFT JOIN deliveries d ON d.g=u.g AND d.schedule='reply' AND d.kind='reply'
      AND d.period='u'||u.id AND d.part=1 AND d.owner=u.user AND d.topic=? AND d.mode=?
    WHERE u.g=? AND u.user=? AND u.created>=? AND (
      (p.key IS NOT NULL AND CASE WHEN json_valid(p.body) THEN
        json_type(p.body,'$.parts[0]')='object' AND coalesce(json_extract(p.body,'$.parts[0].message_thread_id'),0)=? END)
      OR d.id IS NOT NULL OR CASE WHEN json_valid(u.payload) THEN json_extract(u.payload,'$.topic')=? END)
    ORDER BY u.created DESC,u.id DESC LIMIT 1`,topic??0,mode,g,member,since,topic??0,topic??0);
  return row?{receive:row.previewed!=null?'previewed':'received',receivedAt:row.created,
    lastCheckAt:row.previewed??row.updated??undefined,delivery:row.state??undefined}:{receive:'none'};
}

// Chỉ đọc. Không trả về ID, cấu hình bí mật, dữ liệu nhóm hay thông báo lỗi thô.
export async function diagnose(env,{chat,topic,member,since=0}={}){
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
    report.trends=await trendSchema(db)?'Có kho lượt đọc Google Trends.':'Cần migration 0002 cho /stats. Kho cũ vẫn hoạt động.';
    report.mastodon=await mastodonSchema(db)?'Có kho hashtag theo máy chủ.':'Cần migration 0002 cho Mastodon.';
    report.socialStats=await socialStatsSchema(db)?'Có kho thống kê mẫu xã hội.':'Cần migration 0002 cho mẫu xã hội.';
    if(chat==null)return report;
    const g=k.bot+':'+String(chat);
    const target=await first(db,'SELECT topic,target_version FROM groups WHERE g=? AND bot=? AND chat=?',g,k.bot,String(chat));
    if(!target){
      report.target='Chưa kết nối nhóm này. Quản trị tin cậy dùng /start.';
      return report;
    }
    const row=await first(db,'SELECT active,target,scan,next_scan,paused_until FROM schedules WHERE g=?',g);
    const s=await getSettings(db,g),now=env.CLOCK?.()??Date.now();
    env=await groupEnvironment(env,g,s.connectionRecord);
    Object.assign(report,capabilities(env,chat));
    report.ai=aiCapability(env,s,now);
    if(member!=null){
      const admin=await first(db,"SELECT 1 FROM members WHERE g=? AND user=? AND role='admin'",g,String(member));
      if(!admin)report.receipt='Cần kiểm lại vai trò quản trị Telegram trong nhóm.';
      else if((target.topic??0)!==(topic??0))report.receipt='Chưa khớp chủ đề. Kiểm tra đích trước khi liên kết.';
      else {
        const proof=await telegramReceipt(db,g,String(member),topic,since,config(env).mode);
        report.receipt=proof.receive==='none'?'Chưa thấy lệnh mới. Quản trị gửi /start ở đúng nhóm và chủ đề.':
          new Date(proof.receivedAt).toISOString()+' · '+(proof.receive==='previewed'?
            'Đã nhận lệnh, chỉ xem trước. Kiểm tra quyền trả lời trong Thiết lập kết nối.':
            'Đã nhận lệnh. Kiểm trạng thái từng phần trong /delivery.');
      }
    }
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
