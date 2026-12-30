// Dùng riêng trong tiến trình demo và kiểm thử. Mọi dữ liệu nằm trong bộ nhớ.
import { readFileSync, readdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { Socket } from 'node:net';

let attempts = 0;
const offline = globalThis.fetch = Socket.prototype.connect = () => {
  attempts++;
  throw Error('Mô phỏng không cho phép kết nối mạng.');
};
const { default: worker } = await import('../src/worker.mjs');

export function requireIsolation(sql) {
  const databases = sql.prepare('PRAGMA database_list').all();
  if (Socket.prototype.connect !== offline || databases.length !== 1 ||
      databases[0].name !== 'main' || databases[0].file !== '')
    throw Error('BLOCKED · Chỉ kiểm trên SQLite RAM khi đã chặn kết nối mạng.');
}

export function fixture() {
  const initialAttempts = attempts;
  const sql = new DatabaseSync(':memory:');
  requireIsolation(sql);
  for (const name of readdirSync(new URL('../migrations/', import.meta.url)).filter(n => n.endsWith('.sql')).sort()) {
    sql.exec(readFileSync(new URL('../migrations/' + name, import.meta.url), 'utf8'));
  }
  const changes = sql.prepare('SELECT total_changes() AS n');
  function prepare(query, args = []) {
    const statement = sql.prepare(query);
    function run() {
      const before = changes.get().n;
      const results = statement.all(...args);
      return { results, success: true, meta: { changes: changes.get().n - before } };
    }
    return {
      bind: (...values) => prepare(query, values), run, all: run,
      first(column) {
        const row = run().results[0];
        return (column ? row?.[column] : row) ?? null;
      },
    };
  }
  const db = { prepare, batch(statements) {
    sql.exec('BEGIN');
    try {
      const results = statements.map(s => s.run());
      sql.exec('COMMIT');
      return results;
    } catch (error) { sql.exec('ROLLBACK'); throw error; }
  }};
  let sequence = 0;
  const time = { now: Date.parse('2026-12-26T00:00:00Z') };
  const env = { BOT_DB: db, BOT_ID: '800001', BOT_USERNAME: 'fixture_bot', BOT_ROUTE: '/internal/hook',
    TRUSTED_ADMINS: '1,2', DELIVERY: 'mock', BOT_SECRET: crypto.randomUUID(), CLOCK: () => time.now };
  const box = (env.MAILBOX = []);
  env.RSS_FIXTURE = readFileSync(new URL('../fixtures/rss.xml', import.meta.url), 'utf8');
  async function send(text, uid = 1, chat = -10, cb = false, topic = 0) {
    const before = box.length;
    const id = ++sequence, tasks = [];
    const from = { id: uid }, bot = { id: Number(env.BOT_ID), is_bot: true };
    const message = { chat: { id: chat, type: chat < 0 ? 'supergroup' : 'private' }, from: cb ? bot : from, text,
      ...(topic ? {message_thread_id:topic} : {}), reply_to_message: { from: bot } };
    const payload = cb ? { callback_query: { id: 'Q' + id, from, message, data: text } } : { message };
    const request = new Request('https://test.example' + env.BOT_ROUTE, {
      method: 'POST', body: JSON.stringify({ update_id: id, ...payload }),
      headers: { 'Content-Type': 'application/json', 'X-Telegram-Bot-Api-Secret-Token': env.BOT_SECRET },
    });
    const res = await worker.fetch(request, env, { waitUntil: task => tasks.push(task) });
    await Promise.all(tasks);
    const messages = box.slice(before);
    return { status: res.status, messages, text: messages.map(m => m.text).join('\n') };
  }
  return {
    db, env, sql, send, setNow(ms) { time.now = ms; },
    close() {
      sql.close();
      if (attempts !== initialAttempts) throw Error('Mô phỏng đã thử kết nối bên ngoài.');
    },
  };
}
