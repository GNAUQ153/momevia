import { mysqlDate, mysqlTimestampToIso } from '../../infrastructure/mysql/datetime.mjs';
export class JourneyRepository {
  constructor(client) { this.client = client; }
  async insert(row) {
    await this.client.execute(`INSERT INTO mvp_journey_events
      (event_key,event_type,card_type,subject_key,related_key,session_key,occurred_at) VALUES (?,?,?,?,?,?,?)
      ON DUPLICATE KEY UPDATE event_key=event_key`, [row.key, row.type, row.card, row.subject, row.related, row.session, mysqlDate(row.at)]);
  }
  async insertVisit(row) {
    await this.client.execute(`INSERT INTO mvp_site_visits
      (visit_key,visitor_key,source,source_detail,device,landing,is_returning,occurred_at) VALUES (?,?,?,?,?,?,?,?)
      ON DUPLICATE KEY UPDATE visit_key=visit_key`,
    [row.key, row.visitor, row.source, row.detail, row.device, row.landing, row.returning ? 1 : 0, mysqlDate(row.at)]);
  }
  async purge(cutoff) {
    await this.client.execute('DELETE FROM mvp_journey_events WHERE occurred_at < ?', [mysqlDate(cutoff)]);
    // Bảng lượt truy cập chỉ có sau migration 039: thiếu bảng thì bỏ qua, không làm hỏng lượt dọn chính.
    await this.client.execute('DELETE FROM mvp_site_visits WHERE occurred_at < ?', [mysqlDate(cutoff)])
      .catch(error => { if (error?.code !== 'ER_NO_SUCH_TABLE') throw error; });
  }
  async saleTraffic(keys, cutoff) {
    const [rows] = await this.client.execute(`SELECT subject_key AS subject,
      SUM(event_type='sale_seen') AS seen, SUM(event_type='sale_clicked') AS clicked, SUM(event_type='sale_quote') AS quotes
      FROM mvp_journey_events WHERE occurred_at >= ? AND event_type IN ('sale_seen','sale_clicked','sale_quote')
      AND subject_key IN (${keys.map(() => '?').join(',')}) GROUP BY subject_key`, [mysqlDate(cutoff), ...keys]);
    return rows;
  }
  async readVisits(from, to) {
    const [rows] = await this.client.execute(`SELECT visitor_key AS visitor, source, source_detail AS detail, device, landing,
      is_returning AS isReturning, occurred_at AS at FROM mvp_site_visits WHERE occurred_at >= ? AND occurred_at < ? LIMIT 200001`,
    [mysqlDate(from), mysqlDate(to)]);
    if (rows.length > 200000) throw new RangeError('Select a shorter UTC window.');
    return rows.map(({ isReturning, ...row }) => ({ ...row, returning: Boolean(isReturning), at: mysqlTimestampToIso(row.at) }));
  }
  async read(from, to) {
    const [rows] = await this.client.execute(`SELECT event_type AS type, card_type AS card, subject_key AS subject,
      related_key AS related,session_key AS session,occurred_at AS at FROM mvp_journey_events
      WHERE occurred_at >= ? AND occurred_at < ? LIMIT 100001`, [mysqlDate(from), mysqlDate(to)]);
    if (rows.length > 100000) throw new RangeError('Select a shorter UTC window.');
    return rows.map(row => ({ ...row, at: mysqlTimestampToIso(row.at) }));
  }
}
