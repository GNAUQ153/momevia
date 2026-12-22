import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { replaceFileWithRetry } from '../../src/shared/runtime/atomic-file.mjs';
import { loadEnvironment } from '../../src/shared/runtime/config.mjs';
import { gmailCredentials, gmailTransport } from '../../src/shared/mail/gmail-smtp.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const dotenv = path.join(root, '.env');

export function updateGmailSettings(source, credentials) {
  const auth = gmailCredentials(credentials);
  if (!auth) throw new Error('Cần địa chỉ Gmail và mật khẩu ứng dụng 16 ký tự.');
  const newline = source.includes('\r\n') ? '\r\n' : '\n';
  for (const [key, value] of [['GMAIL_SMTP_USER', auth.user], ['GMAIL_APP_PASSWORD', auth.pass]]) {
    const row = new RegExp('^[ \\t]*' + key + '[ \\t]*=[^\\r\\n]*', 'gm');
    if (source.match(row)) source = source.replace(row, () => key + '=' + value);
    else source += (source && !source.endsWith('\n') ? newline : '') + key + '=' + value + newline;
  }
  return source;
}

async function readCredentials() {
  const { stdin, stdout } = process;
  if (!stdin.isTTY || !stdout.isTTY) throw new Error('Chạy npm run mail:setup trực tiếp trong terminal riêng trên máy.');
  stdout.write('Tạo mật khẩu ứng dụng riêng cho Momevia tại https://myaccount.google.com/apppasswords\n');
  stdout.write('Không nhập mật khẩu đăng nhập Google. Nhấn Ctrl+C để hủy.\n');
  let hidden = false;
  const output = new Writable({
    write(chunk, encoding, done) {
      if (!hidden) stdout.write(chunk);
      done();
    },
  });
  const rl = createInterface({ input: stdin, output, terminal: true, historySize: 0 });
  const cancel = new AbortController();
  rl.on('SIGINT', () => cancel.abort());
  try {
    const gmailUser = await rl.question('Địa chỉ Gmail gửi thư: ', { signal: cancel.signal });
    stdout.write('Mật khẩu ứng dụng Google (ẩn khi nhập): ');
    hidden = true;
    const gmailAppPassword = await rl.question('', { signal: cancel.signal });
    return { gmailUser, gmailAppPassword };
  } finally {
    rl.close();
    stdout.write('\n');
  }
}

export async function verifyGmail(settings, transport = gmailTransport) {
  const client = transport(settings);
  if (!client) throw new Error('Chưa có địa chỉ gửi và mật khẩu ứng dụng hợp lệ. Chạy npm run mail:setup.');
  try { await client.verify(); }
  catch (error) {
    if (error.code === 'EAUTH') throw new Error('Google từ chối đăng nhập. Kiểm tra email, xác minh hai bước và mật khẩu ứng dụng.');
    throw new Error('Không kết nối được Gmail SMTP qua TLS. Kiểm tra mạng và cổng 465.');
  }
}

async function main() {
  process.chdir(root);
  const args = process.argv.slice(2);
  if (args.length > 1 || (args.length && args[0] !== '--check')) throw new Error('Dùng npm run mail:setup hoặc npm run mail:check.');
  const checkOnly = args[0] === '--check';
  if (!checkOnly && (process.env.GMAIL_SMTP_USER || process.env.GMAIL_APP_PASSWORD))
    throw new Error('Terminal đang có biến Gmail ưu tiên hơn .env. Dùng npm run mail:check hoặc mở terminal sạch để thiết lập .env.');
  loadEnvironment();
  if (!checkOnly && process.env.NODE_ENV === 'production') throw new Error('Cấu hình Gmail production qua biến môi trường máy chủ.');
  if (process.env.SUPPORT_MAIL_URL || process.env.SUPPORT_MAIL_TOKEN)
    console.warn('Kênh hỗ trợ đang ưu tiên cấu hình SUPPORT_MAIL_* riêng.');
  if (process.env.RECOVERY_MAIL_URL || process.env.RECOVERY_MAIL_TOKEN)
    console.warn('Kênh tài khoản đang ưu tiên cấu hình RECOVERY_MAIL_* riêng.');
  if (checkOnly) {
    await verifyGmail({ gmailUser: process.env.GMAIL_SMTP_USER, gmailAppPassword: process.env.GMAIL_APP_PASSWORD });
    console.log('Đăng nhập Gmail SMTP thành công. Không gửi email.');
    return;
  }
  const settings = await readCredentials();
  await verifyGmail(settings);
  if (fs.existsSync(dotenv) && !fs.lstatSync(dotenv).isFile()) throw new Error('Không ghi đè .env không phải tệp thông thường.');
  const original = fs.existsSync(dotenv) ? fs.readFileSync(dotenv, 'utf8') : '';
  const updated = updateGmailSettings(original, settings);
  const temp = dotenv + '.' + randomUUID() + '.tmp';
  fs.writeFileSync(temp, updated, { mode: 0o600, flag: 'wx' });
  try {
    if ((fs.existsSync(dotenv) ? fs.readFileSync(dotenv, 'utf8') : '') !== original)
      throw new Error('Tệp .env đã thay đổi trong khi lưu. Vui lòng thử lại.');
    replaceFileWithRetry(temp, dotenv);
  } finally { fs.rmSync(temp, { force: true }); }
  console.log('Đã xác thực Gmail và lưu vào .env. Khởi động lại backend để áp dụng. Không gửi email thử.');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => {
    console.error(error.name === 'AbortError' ? 'Đã hủy.' : error.message);
    process.exitCode = 1;
  });
}
