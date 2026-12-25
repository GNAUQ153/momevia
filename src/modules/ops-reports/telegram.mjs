// Gửi tin nhắn vào nhóm Telegram qua Bot API chính thức (HTTPS, không cần SMTP).
// Token bot không bao giờ được ghi vào log, phản hồi API hay thông báo lỗi.
const TOKEN = /^\d{5,15}:[A-Za-z0-9_-]{30,64}$/;
const CHAT = /^(-?\d{1,20}|@[A-Za-z][A-Za-z0-9_]{4,31})$/;
const TELEGRAM_MAX = 4096;

/**
 * Đọc cấu hình từ biến môi trường. Cấu hình sai không làm Backend dừng: trả status 'invalid' để Admin thấy.
 * @param {NodeJS.ProcessEnv} env
 */
export function createTelegramSender(env, { send = globalThis.fetch } = {}) {
  const token = env.TELEGRAM_BOT_TOKEN?.trim() ?? '';
  const chat = env.TELEGRAM_CHAT_ID?.trim() ?? '';
  if (!token && !chat) return { status: 'unconfigured' };
  if (!TOKEN.test(token) || !CHAT.test(chat)) return { status: 'invalid' };
  const endpoint = `https://api.telegram.org/bot${token}/sendMessage`;
  const clean = value => String(value ?? '').split(token).join('***').replace(/[\r\n]+/g, ' ').slice(0, 160);
  return {
    status: 'ready',
    async send(html) {
      if (typeof html !== 'string' || !html || html.length > TELEGRAM_MAX) throw new Error('Tin nhắn báo cáo không hợp lệ.');
      let response;
      try {
        response = await send(endpoint, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ chat_id: chat, text: html, parse_mode: 'HTML', link_preview_options: { is_disabled: true } }),
          redirect: 'error',
          signal: AbortSignal.timeout(8000),
        });
      } catch {
        throw new Error('Không kết nối được Telegram.');
      }
      const body = await response.json().catch(() => null);
      if (!response.ok || body?.ok !== true) {
        // Mô tả của Telegram (ví dụ "chat not found") giúp Admin sửa cấu hình; đã bỏ token nếu có.
        throw new Error('Telegram từ chối tin nhắn (' + response.status + (body?.description ? ': ' + clean(body.description) : '') + ').');
      }
    },
  };
}
