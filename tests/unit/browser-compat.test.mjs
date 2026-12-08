import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

// Giả lập Safari/iOS cũ (trình duyệt trong Messenger/Zalo): không có AbortSignal.any và AbortSignal.timeout.
test('compat.js bù AbortSignal.any và AbortSignal.timeout cho trình duyệt cũ, không ghi đè bản gốc', async () => {
  const original = { any: AbortSignal.any, timeout: AbortSignal.timeout };
  try {
    delete AbortSignal.any;
    delete AbortSignal.timeout;
    assert.equal(typeof AbortSignal.any, 'undefined');
    await import(`../../web/js/core/compat.js?legacy=${Date.now()}`);
    assert.equal(typeof AbortSignal.any, 'function');
    assert.equal(typeof AbortSignal.timeout, 'function');

    const first = new AbortController(), second = new AbortController();
    const combined = AbortSignal.any([first.signal, second.signal]);
    assert.equal(combined.aborted, false);
    second.abort('stop');
    assert.equal(combined.aborted, true);
    assert.equal(combined.reason, 'stop');

    const already = new AbortController(); already.abort('early');
    const early = AbortSignal.any([new AbortController().signal, already.signal]);
    assert.equal(early.aborted, true);
    assert.equal(early.reason, 'early');

    const timed = AbortSignal.timeout(5);
    await new Promise(resolve => timed.addEventListener('abort', resolve, { once: true }));
    assert.equal(timed.reason.name, 'TimeoutError');
  } finally {
    AbortSignal.any = original.any;
    AbortSignal.timeout = original.timeout;
  }
  const native = AbortSignal.any;
  await import(`../../web/js/core/compat.js?modern=${Date.now()}`);
  assert.equal(AbortSignal.any, native);
});

test('compat.js được nạp trước mọi mô-đun khác của ứng dụng', () => {
  const entry = fs.readFileSync(new URL('../../web/js/app.js', import.meta.url), 'utf8');
  const imports = [...entry.matchAll(/^import\s+['"]([^'"]+)['"]/gm)].map(match => match[1]);
  assert.deepEqual(imports, ['./core/compat.js', './app/main.js']);
});
