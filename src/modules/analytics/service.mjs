import { createHmac } from 'node:crypto';
import { setTimeout as wait } from 'node:timers/promises';
import { cardStudioType } from '../../../web/js/shared/card-type.js';
import { cardTypes, journeyReport, reportWindow, retention, trafficReport } from './report.mjs';

export const uuid = value => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
export const randomId = value => uuid(value) && value[14] === '4';
export function sourceCard(object) {
  if (object.documentSnapshot?.invitation || object.document?.invitation) return 'invitation';
  return cardStudioType(object.document ?? object.documentSnapshot);
}

const subjects = {
  sale_seen: 'sale', sale_clicked: 'sale', sale_quote: 'sale',
  visit: 'session', card_started: 'trial', trial_edited: 'trial', draft_created: 'draft', edit_started: 'draft',
  draft_saved: 'draft', draft_completed: 'draft', gift_published: 'gift',
  interactive_open: 'gift', reply_sent: 'gift', rsvp_sent: 'gift',
  link_copied: 'gift', share_opened: 'gift', share_completed: 'gift', image_downloaded: 'gift',
};
const perSession = new Set(['sale_seen', 'sale_clicked', 'sale_quote', 'interactive_open', 'reply_sent', 'rsvp_sent']);
const sessionEventKeys = new Set([...perSession, 'trial_edited', 'edit_started']);

export class JourneyService {
  constructor({ repository, secret, enabled, now = Date.now }) {
    Object.assign(this, { repository, secret, enabled, now });
    this.pending = new Set();
    this.dropped = 0;
  }
  run(work) {
    // Only the analytics endpoint awaits the outcome. Product hooks stay non-blocking.
    if (!this.enabled) return false;
    if (this.pending.size >= 128) { this.dropped++; return false; }
    const job = Promise.resolve().then(work).then(result => result !== false)
      .catch(() => { this.dropped++; return false; }).finally(() => this.pending.delete(job));
    this.pending.add(job);
    return job;
  }
  async persist(method, row) {
    // Retry a transient storage failure once, using the exact same hashed key and timestamp.
    try { await this.repository[method](row); }
    catch (error) {
      if (!['ECONNRESET', 'ETIMEDOUT', 'PROTOCOL_CONNECTION_LOST', 'ER_LOCK_DEADLOCK', 'ER_LOCK_WAIT_TIMEOUT'].includes(error?.code)) throw error;
      await wait(100);
      if (!this.enabled) return false;
      await this.repository[method](row);
    }
    return true;
  }
  alias(domain, value) {
    return createHmac('sha256', this.secret).update('mvp-journey-v1:' + domain + ':' + value.toLowerCase()).digest('hex');
  }
  async write(type, id, card = 'unspecified', { related = null, session = null, operation = null, at = this.now() } = {}) {
    if (!this.enabled || !Object.hasOwn(subjects, type) || !uuid(id) || !cardTypes.includes(card)) return false;
    if (perSession.has(type) && !uuid(session)) return false;
    const timestamp = new Date(at).getTime();
    if (!Number.isFinite(timestamp) || timestamp < this.now() - retention || timestamp > this.now()) return false;
    const subject = this.alias(subjects[type], id);
    const sessionKey = uuid(session) ? this.alias('session', session) : null;
    const relation = type === 'draft_created' ? 'trial' : type === 'gift_published' ? 'draft' : null;
    const occurrence = operation || (sessionEventKeys.has(type) ? sessionKey : '') || '';
    const row = { type, card, subject, session: sessionKey,
      related: relation && uuid(related) ? this.alias(relation, related) : null, at: new Date(timestamp).toISOString(),
      key: this.alias(type, subject + occurrence) };
    return this.persist('insert', row);
  }
  async saleTraffic(ids) {
    if (!this.enabled || !ids.length) return null;
    const keys = ids.map(id => this.alias('sale', id));
    const rows = await this.repository.saleTraffic(keys, this.now() - retention);
    return new Map(ids.map((id, index) => {
      const found = rows.find(row => row.subject === keys[index]);
      return [id, { seen: Number(found?.seen ?? 0), clicked: Number(found?.clicked ?? 0), quotes: Number(found?.quotes ?? 0) }];
    }));
  }
  record(...args) { return this.run(() => this.write(...args)); }
  // Mỗi phiên một dòng: phiên và mã khách đều băm bằng khóa máy chủ, trình duyệt gửi lại cũng không nhân đôi.
  async writeSiteVisit({ session, visitor, source, detail, device, landing, returning, at = this.now() }) {
    if (!this.enabled || !uuid(session) || !uuid(visitor) || typeof this.repository.insertVisit !== 'function') return false;
    return this.persist('insertVisit', { key: this.alias('site-visit', session), visitor: this.alias('visitor', visitor),
      source, detail: detail ?? null, device, landing, returning: Boolean(returning), at: new Date(at).toISOString() });
  }
  recordSiteVisit(visit) { return this.run(() => this.writeSiteVisit(visit)); }
  published(draftId, gift) {
    this.record('gift_published', gift.id, sourceCard(gift), { related: draftId, at: gift.createdAt });
  }
  // Purging continues when capture is switched off but the storage is configured.
  start() {
    const sweep = () => {
      if (this.sweeping) return;
      this.sweeping = Promise.resolve().then(() => this.repository.purge(this.now()-retention))
        .catch(() => { this.purgeFailed = true; }).finally(() => { this.sweeping = null; });
    };
    sweep();
    this.timer = setInterval(sweep, 60_000);
    this.timer.unref();
  }
  async close() {
    clearInterval(this.timer);
    await Promise.allSettled([...this.pending, this.sweeping]);
  }
  // Chỉ số lượt và số người truy cập trong [from,to) cho báo cáo định kỳ; null khi chưa có bảng lượt truy cập.
  async traffic(from, to) {
    const window = reportWindow(from, to, this.now());
    if (typeof this.repository.readVisits !== 'function') return null;
    const report = trafficReport(await this.repository.readVisits(window.from, window.to), window);
    return { visits: report.visits, visitors: report.visitors };
  }
  /**
   * days: 1/7/30 ngày gần nhất (tính lùi từ lúc xem). day: trọn một ngày YYYY-MM-DD theo giờ Việt Nam (00:00–24:00);
   * hôm nay thì tính đến lúc xem, ngày cũ nhất thì bắt đầu từ mốc còn giữ dữ liệu (30 ngày).
   */
  async report(from, to, days = null, day = null) {
    const now = this.now();
    if (days !== null && day !== null) throw new RangeError('Invalid reporting period.');
    if (days !== null) {
      if (from !== null || to !== null || !['1', '7', '30'].includes(days)) throw new RangeError('Invalid reporting period.');
      from = new Date(now - Number(days)*86400000).toISOString();
    }
    if (day !== null) {
      const start = /^\d{4}-\d{2}-\d{2}$/.test(day) ? Date.parse(day + 'T00:00:00+07:00') : NaN;
      const oldest = now - retention + 1000;
      if (from !== null || to !== null || !Number.isFinite(start) || new Date(start + 7 * 3600000).toISOString().slice(0, 10) !== day
        || start + 86400000 <= oldest || start >= now) throw new RangeError('Invalid reporting day.');
      from = new Date(Math.max(start, oldest)).toISOString();
      to = new Date(Math.min(start + 86400000, now)).toISOString();
    }
    const window = reportWindow(from, to, now);
    // Bảng lượt truy cập có thể chưa được tạo (chưa chạy migration 039): vẫn trả báo cáo hành trình.
    const traffic = typeof this.repository.readVisits === 'function'
      ? await this.repository.readVisits(window.from, window.to).then(rows => trafficReport(rows, window), () => null) : null;
    return { ...journeyReport(await this.repository.read(window.from, window.to), window), traffic,
      storageConfigured: true, collectionEnabled: this.enabled, droppedSinceStart: this.dropped, purgeFailedSinceStart: Boolean(this.purgeFailed) };
  }
}
