import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

test('Hostinger giới hạn tuyến mặc định theo cả webroot và vhost', t => {
  const php = spawnSync('php', ['-v']);
  if (php.error?.code === 'ENOENT') return t.skip('Cần PHP CLI');
  assert.ifError(php.error);
  const temp = mkdtempSync(join(tmpdir(), 'momevia-relay-'));
  t.after(() => rmSync(temp, { recursive: true, force: true }));
  const production = 'momevia.io.vn', staging = 'staging.momevia.io.vn';
  function webroot(domain) {
    const dir = join(temp, 'domains', domain, 'public_html');
    mkdirSync(dir, { recursive: true });
    for (const file of ['gift-share.php', 'relay-config.php']) {
      copyFileSync(new URL('../../../../deploy/hostinger/' + file, import.meta.url), join(dir, file));
    }
    writeFileSync(join(dir, 'index.html'), '<html><!-- gift-share-meta{{GIFT_IMAGE_URL}}gift-share-meta --></html>');
    return dir;
  }
  const prodRoot = webroot(production), stageRoot = webroot(staging);
  function request(cwd, host, method, expected, canonicalHost = host) {
    const result = spawnSync('php', ['-n', '-r', `
      $_SERVER['HTTP_HOST'] = $argv[1];
      $_SERVER['REQUEST_METHOD'] = $argv[2];
      $_SERVER['REQUEST_URI'] = '/g/qa-recipient-gift-1234';
      http_response_code(200);
      register_shutdown_function(function () { fwrite(STDERR, (string)http_response_code()); });
      require 'gift-share.php';
    `, host, method], { cwd, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stderr, String(expected), method + ' ' + host);
    if (method === 'GET' && expected === 200) assert.ok(result.stdout.includes('https://' + canonicalHost + '/api/gifts/'));
    else assert.equal(result.stdout, '');
  }
  for (const method of ['GET', 'HEAD']) {
    request(prodRoot, production, method, 200);
    request(prodRoot, production + ':443', method, 200, production);
    request(prodRoot, production + ':8443', method, 503);
    request(prodRoot, staging + ':443', method, 503);
    request(prodRoot, staging, method, 503);
    request(stageRoot, production, method, 503);
    request(stageRoot, staging, method, 503);
  }
  writeFileSync(join(prodRoot, '..', 'momevia-relay-private.php'), '<?php return [];');
  request(prodRoot, production, 'GET', 503);
  writeFileSync(join(stageRoot, '..', 'momevia-relay-private.php'),
    "<?php return ['environment'=>'staging','public_origin'=>'https://staging.momevia.io.vn','upstream'=>'https://api-staging.example.test'];");
  request(stageRoot, staging, 'GET', 200);
  request(stageRoot, staging.toUpperCase() + ':443', 'GET', 200, staging);
  request(stageRoot, staging + ':8443', 'GET', 503);
  request(stageRoot, production + ':443', 'GET', 503);
});
