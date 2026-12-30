import {config,privateRole} from './config.mjs';
import {getSettings} from './settings.mjs';
import {first,roleOf} from './store.mjs';
import {effective} from './team.mjs';
import {rssScope} from './trend-store.mjs';
import {isSocial,validSocialGuard} from './sources/social.mjs';
import {validMastodon} from './sources/mastodon.mjs';
import {fold} from './sources/io.mjs';
import {groupAccess} from './connection-guard.mjs';

export const rssAllowed=c=>c.s.sources.includes('rss')&&
  (c.env.DELIVERY==='mock'||c.env.SOURCE_NETWORK==='authorized');

function reportVersions(c){
  const fields=['exclude','lookbackHours','allowStale','campaign','region','sources','timezone'];
  const versions=c.versions??c.s.versions??{};
  return [...fields.map(k=>versions[k]??0),c.campaignVersion??0].join('.');
}

export function rssGuardFor(c,until,summary=false){
  return {kind:'rss',g:c.g,topic:c.topic,mode:config(c.env).mode,scope:rssScope(c),until,
    filters:reportVersions(c),
    ...(summary?{summary:c.s.trendSummary}:{})};
}

// Nháp RSS trước khi có /stats vẫn giữ nguyên phiên bản và căn cứ cũ.
// Kiểm nguồn gốc khi đọc và gắn điều kiện hiện tại cho phản hồi hoặc phiếu mới.
export async function evidenceGuard(c,item){
  if(!c.s){
    c.s=await getSettings(c.db,c.g);
    c.s=await effective(c);
  }
  const simulated=!!item.simulated||String(item.scope).includes('MÔ PHỎNG');
  if(!c.s.sources.includes('rss')||item.region!==c.s.region||simulated!==(config(c.env).mode==='mock')||
     c.s.exclude.map(fold).some(x=>x&&fold(item.title).includes(x)))return null;
  const until=c.s.allowStale?Number.MAX_SAFE_INTEGER:
    (item.published??item.collected??0)+c.s.lookbackHours*3600000+1;
  if(until<=(c.env.CLOCK?.()??Date.now()))return null;
  // Quyền xem kho RSS đã lưu vẫn riêng với quyền mở mạng để đọc một feed mới.
  return {...rssGuardFor(c,until),evidence:true,network:c.env.SOURCE_NETWORK==='authorized'};
}

// Chỉ lưu phạm vi, hạn và phiên bản cần đối chiếu. Phản hồi đã lưu không cấp quyền.
export async function validTrendGuard(c,guard){
  if(guard==null)return true;
  const k=config(c.env),now=c.env.CLOCK?.()??Date.now();
  if(!guard||guard.g!==c.g||guard.topic!==c.topic||guard.mode!==k.mode||
      !Number.isSafeInteger(guard.until)||guard.until<=now||!c.g.startsWith(k.bot+':'))return false;
  const chat=c.g.split(':')[1];
  if(!chat.startsWith('-')&&(chat!==c.user||privateRole(k,c.user)!==c.role))return false;
  if(k.live&&!k.confirmedChats.includes(chat))return false;
  if(!c.role||await roleOf(c.db,c.g,c.user)!==c.role)return false;
  const s=await getSettings(c.db,c.g);
  const scope=c.env[groupAccess];
  if(scope&&(scope.g!==c.g||scope.rev!==(s.connectionRecord?.rev??0)))return false;
  const live={...c,now,s};
  live.s=await effective(live);
  if(guard.calendar){
    const {rev,target,owner}=guard.calendar;
    if(!await first(c.db,`SELECT 1 FROM schedules s JOIN groups t ON t.g=s.g
      JOIN members m ON m.g=s.g AND m.user=s.owner
      WHERE s.g=? AND s.active=1 AND s.rev=? AND s.target=? AND s.owner=? AND m.role='admin'
        AND t.topic=? AND t.target_version=s.target`,c.g,rev,target,owner,c.topic))return false;
  }
  if(guard.kind==='bundle')return Array.isArray(guard.parts)&&guard.parts.length>0&&
    (await Promise.all(guard.parts.map(part=>validTrendGuard(c,part)))).every(Boolean);
  if(guard.kind==='social')return validSocialGuard(live,guard);
  if(guard.kind==='mastodon')return validMastodon(live,guard);
  if(guard.kind==='rss')return (guard.evidence?s.sources.includes('rss')&&
    guard.network===(c.env.SOURCE_NETWORK==='authorized'):rssAllowed(live))&&guard.scope===rssScope(live)&&
    guard.filters===reportVersions(live)&&(!guard.summary||s.trendSummary===guard.summary);
  return false;
}

export const expiredMessage='Nguồn, phạm vi, quyền hoặc thời hạn đã thay đổi. Mở lại lệnh để xem dữ liệu còn được phép.';

// Các phản hồi /trend trước nâng cấp chỉ có văn bản, không thể đối chiếu
// tài khoản hoặc hạn lưu. Phân loại từ lệnh gốc, không phân tích nội dung tin.
export function missingSocialGuard(text,guard){
  const [command,source]=String(text??'').trim().toLowerCase().split(/\s+/);
  return command==='/trend'&&isSocial(source)&&guard?.kind!=='social';
}
