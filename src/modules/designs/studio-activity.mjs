// Người làm thiệp mỗi ngày cho trang Tổng quan của Admin: tài khoản đã tạo, nhân bản hoặc lưu thiệp trong Studio,
// mỗi tài khoản một dòng mỗi ngày (giờ Việt Nam). Không tính Admin. Chỉ giữ 90 ngày, đúng khoảng dài nhất trang Tổng quan xem được.
// Ghi lỗi (vd. chưa chạy migration) không được chặn việc lưu thiệp: báo một lần rồi bỏ qua.
export const STUDIO_ACTIVITY_RETENTION_DAYS = 90;
const VN_OFFSET_MS = 7 * 3600_000;
const vnDay = at => new Date(at + VN_OFFSET_MS).toISOString().slice(0, 10);
const oldestDay = now => vnDay(now() - STUDIO_ACTIVITY_RETENTION_DAYS * 86400_000);

class StudioActivity {
  #seen = new Set();
  #reported = false;

  constructor(now) {
    this.now = now;
  }

  /** Ghi tài khoản đang làm thiệp hôm nay; mỗi tiến trình chỉ ghi một lần mỗi người mỗi ngày. */
  async record(actor) {
    if (!actor?.sub || actor.role === 'admin') return;
    const day = vnDay(this.now());
    const key = actor.sub + ':' + day;
    if (this.#seen.has(key)) return;
    try {
      await this.write(actor.sub, day);
      // Sang ngày mới thì bỏ bộ nhớ đệm của ngày cũ.
      if (![...this.#seen].every(entry => entry.endsWith(day))) this.#seen.clear();
      this.#seen.add(key);
    } catch {
      if (!this.#reported) console.error('Designs studio activity log unavailable.');
      this.#reported = true;
    }
  }
}

// JSON (phát triển, demo): một tệp, một tiến trình.
export class JsonStudioActivity extends StudioActivity {
  constructor(repository, now = Date.now) {
    super(now);
    this.repository = repository;
  }
  async write(userId, day) {
    const oldest = oldestDay(this.now);
    const rows = this.repository.all().filter(row => row.day >= oldest);
    if (!rows.some(row => row.userId === userId && row.day === day)) rows.push({ userId, day });
    this.repository.write(rows);
  }
  /** Các cặp (tài khoản, ngày) từ ngày `since` (YYYY-MM-DD, giờ Việt Nam). */
  async since(since) {
    return this.repository.all().filter(row => row.day >= since);
  }
  async prune() {
    const oldest = oldestDay(this.now);
    this.repository.write(this.repository.all().filter(row => row.day >= oldest));
  }
}

export class MySqlStudioActivity extends StudioActivity {
  constructor(client, now = Date.now) {
    super(now);
    this.client = client;
  }
  async write(userId, day) {
    await this.client.execute('INSERT IGNORE INTO account_studio_days (user_id, activity_day) VALUES (?, ?)', [userId, day]);
  }
  async since(since) {
    const [rows] = await this.client.execute(`SELECT user_id, DATE_FORMAT(activity_day, '%Y-%m-%d') AS day
      FROM account_studio_days WHERE activity_day>=?`, [since]);
    return rows.map(row => ({ userId: row.user_id, day: row.day }));
  }
  async prune() {
    await this.client.execute('DELETE FROM account_studio_days WHERE activity_day<?', [oldestDay(this.now)]);
  }
}
