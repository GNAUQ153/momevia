import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import { environment, loadEnvironment, validateSecrets } from '../shared/runtime/config.mjs';
import { recoveryMailer } from '../modules/identity/recovery.service.mjs';
import { checkProductionStartup } from '../shared/runtime/production.mjs';
import { createClientSourcePreference } from '../gateway/client-source.mjs';

// Một tiến trình Node.js cho API và các module nghiệp vụ.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
process.chdir(root);
loadEnvironment();
if (process.env.NODE_ENV !== 'production') {
  for (const name of ['JWT_SECRET', 'INTERNAL_SERVICE_KEY']) {
    process.env[name] ||= randomBytes(32).toString('hex');
  }
}
validateSecrets(process.env);
checkProductionStartup(process.env);

const { createHttpApp } = await import('../server/app.mjs');
const local = !['production', 'test'].includes(process.env.NODE_ENV);
const preferSourceClient = local ? createClientSourcePreference(path.join(root, 'web')) : false;
if (local && preferSourceClient()) console.log('[Momevia] Bản build giao diện thiếu hoặc đã cũ. Đang phục vụ giao diện từ mã nguồn hiện tại.');
const config = environment();
let privateGate;
if (process.env.MARKETING_ADMIN_URL || process.env.MARKETING_ADMIN_KEY) {
  try {
    const { createMarketingGate } = await import('../../private-console/http.mjs');
    privateGate = createMarketingGate({
      url: process.env.MARKETING_ADMIN_URL, key: process.env.MARKETING_ADMIN_KEY,
      config, sendMail: recoveryMailer(config),
    });
  } catch {
    console.error('[Momevia] Quản trị Marketing đang đóng. Kiểm tra địa chỉ Worker, khóa kết nối và gói phát hành.');
  }
}
const app = await createHttpApp(config, { privateGate, staticOptions: { preferSourceClient } });
const port = Number(process.env.PORT || 4100);
const host = process.env.HOST || '127.0.0.1';
const server = app.listen(port, host);
let stopping = false;
function stop() {
  if (stopping) return;
  stopping = true;
  server.close(async () => {
    try { await app.close(); process.exit(0); }
    catch (error) { console.error(error); process.exit(1); }
  });
  // Không giữ tiến trình vô hạn nếu có kết nối treo khi tắt.
  setTimeout(() => process.exit(1), 10_000).unref();
}
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
