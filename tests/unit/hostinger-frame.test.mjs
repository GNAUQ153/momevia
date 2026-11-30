import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = relative => fs.readFileSync(new URL('../../' + relative, import.meta.url), 'utf8');

// Canvas Editor mở Envelope Studio trong iframe cùng origin. Gateway Node đã cho phép,
// nên .htaccess của Hostinger cũng phải cho phép; nếu không trình duyệt báo "refused to connect".
test('Hostinger chỉ cho Envelope Studio chạy trong iframe cùng origin, mọi trang khác vẫn DENY', () => {
  const htaccess = read('deploy/hostinger/.htaccess');
  assert.match(htaccess, /SetEnvIf Request_URI "\^\/assets\/envelope-studio\/index\\\.html\$" MOMEVIA_SAME_ORIGIN_FRAME=1/);
  assert.match(htaccess, /Header always set X-Frame-Options "DENY" env=!MOMEVIA_SAME_ORIGIN_FRAME/);
  assert.match(htaccess, /Header always set X-Frame-Options "SAMEORIGIN" env=MOMEVIA_SAME_ORIGIN_FRAME/);
  assert.doesNotMatch(htaccess, /X-Frame-Options "DENY"\s*$/m, 'Không còn dòng DENY vô điều kiện');
  assert.match(read('web/js/features/canvas-editor/envelope-editor.js'), /\/assets\/envelope-studio\/index\.html\?embedded=1/);
  assert.match(read('src/gateway/static.mjs'), /x-frame-options'\] = 'SAMEORIGIN'/);
});
