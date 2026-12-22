// Lượt đăng nhập cho trang Tổng quan của Admin: mỗi lần cấp phiên đăng nhập (mật khẩu, Google, đăng ký, khôi phục)
// ghi tài khoản và thời điểm. Chỉ giữ 90 ngày, đúng khoảng dài nhất trang Tổng quan xem được.
// Ghi lỗi (vd. chưa chạy migration) không được chặn đăng nhập: báo một lần rồi bỏ qua.
import { mysqlDate, mysqlTimestampToIso } from '../../../infrastructure/mysql/datetime.mjs';

export const LOGIN_RETENTION_DAYS = 90;
const cutoff = now => new Date(now() - LOGIN_RETENTION_DAYS * 86400_000).toISOString();

function quietly(task) {
  let reported = false;
  return async (...args) => {
    try {
      return await task(...args);
    } catch {
      if (!reported) console.error('Identity login log unavailable.');
      reported = true;
      return null;
    }
  };
}

// JSON (phát triển, demo): một tệp, một tiến trình.
export class JsonLoginLog {
  constructor(repository, users, now = Date.now) {
    Object.assign(this, { repository, users, now });
    this.record = quietly(userId => {
      const rows = this.repository.all().filter(row => row.at >= cutoff(this.now));
      rows.push({ userId, at: new Date(this.now()).toISOString() });
      this.repository.write(rows);
    });
  }
  /** Lượt đăng nhập từ mốc `since` (ISO), không tính tài khoản Admin. */
  async since(since) {
    const admins = new Set(this.users.all().filter(user => user.role === 'admin').map(user => user.id));
    return this.repository.all().filter(row => row.at >= since && !admins.has(row.userId));
  }
  async prune() {
    this.repository.write(this.repository.all().filter(row => row.at >= cutoff(this.now)));
  }
}

export class MySqlLoginLog {
  constructor(client, now = Date.now) {
    Object.assign(this, { client, now });
    this.record = quietly(userId => this.client.execute('INSERT INTO account_logins (user_id, occurred_at) VALUES (?, ?)',
      [userId, mysqlDate(new Date(this.now()).toISOString())]));
  }
  async since(since) {
    const [rows] = await this.client.execute(`SELECT l.user_id, l.occurred_at FROM account_logins l JOIN users u ON u.id=l.user_id
      WHERE l.occurred_at>=? AND u.role<>'admin'`, [mysqlDate(since)]);
    return rows.map(row => ({ userId: row.user_id, at: mysqlTimestampToIso(row.occurred_at) }));
  }
  async prune() {
    await this.client.execute('DELETE FROM account_logins WHERE occurred_at<?', [mysqlDate(cutoff(this.now))]);
  }
}
