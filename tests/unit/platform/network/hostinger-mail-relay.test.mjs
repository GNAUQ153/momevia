import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

const relaySource = new URL('../../../../deploy/hostinger/mail-relay.php', import.meta.url);
const token = 'qa-mail-relay-token-0123456789abcdef';
const config = { token, gmail_user: 'Momevia.QA@gmail.com', gmail_app_password: 'abcd efgh ijkl mnop' };

function phpAvailable() {
  const php = spawnSync('php', ['-v']);
  return php.error?.code !== 'ENOENT';
}

// Gọi hàm trong mail-relay.php qua PHP CLI; spawn bất đồng bộ để máy chủ SMTP giả trong cùng tiến trình vẫn trả lời được.
function setup(t) {
  const temp = mkdtempSync(join(tmpdir(), 'momevia-mail-relay-'));
  t.after(() => rmSync(temp, { recursive: true, force: true }));
  copyFileSync(relaySource, join(temp, 'mail-relay.php'));
  writeFileSync(join(temp, 'driver.php'), `<?php
require __DIR__ . '/mail-relay.php';
$input = json_decode(stream_get_contents(STDIN), true);
$result = match ($input['op']) {
  'config' => momeviaMailConfig($input['config']),
  'request' => momeviaMailRequest($input['server'], $input['body'], momeviaMailConfig($input['config'])),
  'allow' => array_map(fn($item) => momeviaMailAllow($input['state'], $item[0], $item[1]), $input['calls']),
  'send' => momeviaSmtpSend(momeviaMailConfig($input['config']), $input['to'], $input['subject'], $input['text'], 1798675200),
};
echo json_encode($result);
`);
  const php = input => new Promise((resolve, reject) => {
    const child = spawn('php', ['-n', join(temp, 'driver.php')], { cwd: temp });
    let out = '', err = '';
    child.stdout.on('data', chunk => { out += chunk; });
    child.stderr.on('data', chunk => { err += chunk; });
    child.on('error', reject);
    child.on('close', code => code === 0 ? resolve(JSON.parse(out)) : reject(new Error(err || out)));
    child.stdin.end(JSON.stringify(input));
  });
  return { temp, php };
}

const post = (body, headers = {}) => ({
  op: 'request', config,
  server: { REQUEST_METHOD: 'POST', CONTENT_TYPE: 'application/json', HTTP_AUTHORIZATION: 'Bearer ' + token, ...headers },
  body: typeof body === 'string' ? body : JSON.stringify(body),
});

test('Relay mail Hostinger chỉ nhận cấu hình Gmail hợp lệ và không cho trỏ SMTP ra máy khác', async t => {
  if (!phpAvailable()) return t.skip('Cần PHP CLI');
  const { php } = setup(t);
  assert.deepEqual(await php({ op: 'config', config }), {
    token, user: 'momevia.qa@gmail.com', pass: 'abcdefghijklmnop', smtp: 'ssl://smtp.gmail.com:465',
  });
  for (const broken of [
    { ...config, token: 'short' },
    { ...config, token: undefined },
    { ...config, gmail_user: 'not-an-email' },
    { ...config, gmail_user: 'qa@gmail.com\r\nBcc: x@example.test' },
    { ...config, gmail_app_password: 'abcd efgh ijkl' },
    { ...config, smtp: 'tcp://smtp.gmail.com:587' },
    { ...config, smtp: 'tcp://10.0.0.5:25' },
  ]) assert.equal(await php({ op: 'config', config: broken }), null, JSON.stringify(broken));
  assert.equal(await php({ op: 'config', config: 'not an array' }), null);
});

test('Relay mail Hostinger kiểm tra token, kiểu nội dung và chặn chèn header', async t => {
  if (!phpAvailable()) return t.skip('Cần PHP CLI');
  const { php } = setup(t);
  const message = { to: 'nguoi.nhan@example.test', subject: 'Mã đặt lại mật khẩu Momevia', text: 'Mã của bạn là 123456.' };
  assert.deepEqual(await php(post(message)), { message });
  assert.deepEqual(await php({ ...post(message), server: { REQUEST_METHOD: 'GET' } }), { status: 405 });
  assert.deepEqual(await php(post(message, { HTTP_AUTHORIZATION: 'Bearer wrong-token' })), { status: 401 });
  assert.deepEqual(await php(post(message, { HTTP_AUTHORIZATION: undefined })), { status: 401 });
  // Một số máy chủ chỉ đưa header qua biến REDIRECT_.
  assert.deepEqual(await php(post(message, { HTTP_AUTHORIZATION: undefined, REDIRECT_HTTP_AUTHORIZATION: 'Bearer ' + token })), { message });
  assert.deepEqual(await php(post(message, { CONTENT_TYPE: 'text/plain' })), { status: 415 });
  assert.deepEqual(await php(post(message, { CONTENT_TYPE: 'application/json; charset=utf-8' })), { message });
  assert.deepEqual(await php(post('{not json')), { status: 400 });
  assert.deepEqual(await php(post('x'.repeat(64 * 1024 + 1))), { status: 413 });
  for (const broken of [
    { ...message, to: 'nguoi.nhan@example.test\r\nBcc: khac@example.test' },
    { ...message, to: ['nguoi.nhan@example.test'] },
    { ...message, subject: 'Mã\r\nBcc: khac@example.test' },
    { ...message, subject: '' },
    { ...message, text: 'x'.repeat(20001) },
    { to: message.to, subject: message.subject },
  ]) assert.deepEqual(await php(post(broken)), { status: 400 }, JSON.stringify(broken).slice(0, 80));
});

test('Relay mail Hostinger giới hạn số thư mỗi người nhận theo giờ và không lưu email dạng chữ', async t => {
  if (!phpAvailable()) return t.skip('Cần PHP CLI');
  const { temp, php } = setup(t);
  const state = join(temp, 'state.json');
  const now = 1798675200;
  const calls = [
    ...Array.from({ length: 9 }, (_, index) => ['a@example.test', now + index]),
    ['b@example.test', now + 10],
    ['A@example.test', now + 3601],
  ];
  assert.deepEqual(await php({ op: 'allow', state, calls }), [...Array(8).fill(true), false, true, true]);
  const saved = readFileSync(state, 'utf8');
  assert.equal(saved.includes('example.test'), false);
  assert.equal(JSON.parse(saved).count, 10);
  assert.deepEqual(await php({ op: 'allow', state: join(temp, 'missing-dir', 'state.json'), calls: [['a@example.test', now]] }), [false]);
});

function fakeSmtp({ rejectAuth = false } = {}) {
  const transcript = [];
  let data = '';
  const server = createServer(socket => {
    let buffer = '', inData = false;
    socket.write('220 qa.smtp ESMTP\r\n');
    socket.on('data', chunk => {
      buffer += chunk;
      if (inData) {
        const end = buffer.indexOf('\r\n.\r\n');
        if (end < 0) return;
        data = buffer.slice(0, end);
        buffer = buffer.slice(end + 5);
        inData = false;
        socket.write('250 2.0.0 OK queued\r\n');
      }
      let index;
      while (!inData && (index = buffer.indexOf('\r\n')) >= 0) {
        const line = buffer.slice(0, index);
        buffer = buffer.slice(index + 2);
        transcript.push(line);
        if (line.startsWith('EHLO')) socket.write('250-qa.smtp\r\n250 AUTH LOGIN\r\n');
        else if (line === 'AUTH LOGIN') socket.write('334 VXNlcm5hbWU6\r\n');
        else if (transcript.at(-2) === 'AUTH LOGIN') socket.write('334 UGFzc3dvcmQ6\r\n');
        else if (transcript.at(-3) === 'AUTH LOGIN') socket.write(rejectAuth ? '535 5.7.8 rejected\r\n' : '235 2.7.0 Accepted\r\n');
        else if (line.startsWith('MAIL FROM') || line.startsWith('RCPT TO')) socket.write('250 OK\r\n');
        else if (line === 'DATA') { socket.write('354 Go ahead\r\n'); inData = true; }
        else if (line === 'QUIT') socket.end('221 Bye\r\n');
        else socket.write('500 unknown\r\n');
      }
    });
  });
  return new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve({
    server, port: server.address().port, transcript, data: () => data,
  })));
}

test('Relay mail Hostinger gửi thư UTF-8 qua SMTP có đăng nhập và báo lỗi khi máy chủ từ chối', async t => {
  if (!phpAvailable()) return t.skip('Cần PHP CLI');
  const { php } = setup(t);
  const smtp = await fakeSmtp();
  t.after(() => smtp.server.close());
  const subject = 'Mã xác minh email Momevia – một tiêu đề đủ dài để phải tách thành nhiều đoạn mã hóa';
  const text = 'Mã của bạn là 654321.\n.\nMã có hạn 15 phút.';
  const sent = await php({ op: 'send', config: { ...config, smtp: `tcp://127.0.0.1:${smtp.port}` },
    to: 'nguoi.nhan@example.test', subject, text });
  assert.equal(sent, true);
  assert.deepEqual(smtp.transcript, [
    'EHLO momevia.io.vn', 'AUTH LOGIN',
    Buffer.from('momevia.qa@gmail.com').toString('base64'), Buffer.from('abcdefghijklmnop').toString('base64'),
    'MAIL FROM:<momevia.qa@gmail.com>', 'RCPT TO:<nguoi.nhan@example.test>', 'DATA', 'QUIT',
  ]);
  const [head, body] = smtp.data().split('\r\n\r\n');
  assert.match(head, /^From: Momevia <momevia\.qa@gmail\.com>$/m);
  assert.match(head, /^To: <nguoi\.nhan@example\.test>$/m);
  assert.match(head, /^Content-Transfer-Encoding: base64$/m);
  const encodedSubject = head.match(/^Subject: ([\s\S]*?)\r\nMessage-ID/m)[1];
  const words = encodedSubject.split('\r\n ');
  assert(words.length > 1 && words.every(word => word.length <= 75), encodedSubject);
  assert.equal(words.map(word => Buffer.from(word.slice(10, -2), 'base64').toString('utf8')).join(''), subject);
  assert.equal(Buffer.from(body.replace(/\r\n/g, ''), 'base64').toString('utf8'), text);

  const rejecting = await fakeSmtp({ rejectAuth: true });
  t.after(() => rejecting.server.close());
  assert.equal(await php({ op: 'send', config: { ...config, smtp: `tcp://127.0.0.1:${rejecting.port}` },
    to: 'nguoi.nhan@example.test', subject, text }), false);
  assert.equal(rejecting.transcript.some(line => line.startsWith('MAIL FROM')), false);
});

test('Gói Hostinger có relay mail và .htaccess chuyển header Authorization cho riêng file này', () => {
  const build = readFileSync(new URL('../../../../scripts/build/hostinger.mjs', import.meta.url), 'utf8');
  assert.match(build, /'mail-relay\.php'/);
  const htaccess = readFileSync(new URL('../../../../deploy/hostinger/.htaccess', import.meta.url), 'utf8');
  const rule = htaccess.indexOf('RewriteRule ^mail-relay\\.php$ - [E=HTTP_AUTHORIZATION:%{HTTP:Authorization},L]');
  assert(rule > 0 && rule < htaccess.indexOf('RewriteCond %{REQUEST_FILENAME} -f'));
});
