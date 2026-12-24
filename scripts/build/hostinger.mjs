import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { referenceStickerAssetAliases } from '../../web/js/shared/card-studio/reference-stickers.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const output = path.join(root, 'dist/hostinger-public');
const builtIndex = path.join(root, 'web/assets/app/index.html');
if (!fs.existsSync(builtIndex)) throw new Error('Chạy npm run build trước khi đóng gói Hostinger.');
// Kiểm tra đường dẫn thật trước khi ghi; không đi qua junction hay symlink.
for (const target of [path.join(root, 'dist'), output]) {
  if (fs.existsSync(target) && (fs.lstatSync(target).isSymbolicLink() || fs.realpathSync(target) !== target)) {
    throw new Error('Thư mục build phải nằm trực tiếp trong workspace.');
  }
}
// Tạo lại gói từ đầu để không mang theo file của bản build trước (ví dụ tài nguyên đã gỡ).
fs.rmSync(output, { recursive: true, force: true });
fs.mkdirSync(output, { recursive: true });
for (const name of ['assets', 'css', 'js', 'favicon.svg']) {
  fs.cpSync(path.join(root, 'web', name), path.join(output, name), {
    recursive: true,
    filter: source => !source.split(path.sep).some(part => part.endsWith('-qa')),
  });
}
// Static hosting serves the same legacy sticker URLs as the Node gateway.
for (const [oldUrl, currentUrl] of referenceStickerAssetAliases) {
  fs.copyFileSync(path.join(output, currentUrl), path.join(output, oldUrl));
}
fs.copyFileSync(builtIndex, path.join(output, 'index.html'));
for (const name of ['.htaccess', 'api-relay.php', 'request-headers.php', 'relay-config.php', 'gift-share.php', 'mail-relay.php']) {
  fs.copyFileSync(path.join(root, 'deploy/hostinger', name), path.join(output, name));
}
console.log('Đã tạo dist/hostinger-public từ mã nguồn và cấu hình Hostinger có quản lý phiên bản.');
console.log('Đây là bản build local; lệnh này không upload hoặc triển khai lên website.');
