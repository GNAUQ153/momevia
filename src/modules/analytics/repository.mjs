import { mysqlDate, mysqlTimestampToIso } from '../../infrastructure/mysql/datetime.mjs';
export class JourneyRepository {
  constructor(client) { this.client = client; }
  async insert(row) {
    await this.client.execute(`INSERT INTO mvp_journey_events
      (event_key,event_type,card_type,subject_key,related_key,session_key,occurred_at) VALUES (?,?,?,?,?,?,?)
      ON DUPLICATE KEY UPDATE event_key=event_key`, [row.key, row.type, row.card, row.subject, row.related, row.session, mysqlDate(row.at)]);
  }
  async purge(cutoff) {
    await this.client.execute('DELETE FROM mvp_journey_events WHERE occurred_at < ?', [mysqlDate(cutoff)]);
  }
  async read(from, to) {
    const [rows] = await this.client.execute(`SELECT event_type AS type, card_type AS card, subject_key AS subject,
      related_key AS related,session_key AS session,occurred_at AS at FROM mvp_journey_events
      WHERE occurred_at >= ? AND occurred_at < ? LIMIT 100001`, [mysqlDate(from), mysqlDate(to)]);
    if (rows.length > 100000) throw new RangeError('Select a shorter UTC window.');
    return rows.map(row => ({ ...row, at: mysqlTimestampToIso(row.at) }));
  }
}
