import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import {
  STUDIO_ENVELOPE_PALETTES, STUDIO_ENVELOPE_PATHS, SvgPath,
} from '../../../../web/js/shared/canvas/sources/studio-envelope.js';

const root = new URL('../../../../', import.meta.url);
const read = relative => readFileSync(fileURLToPath(new URL(relative, root)), 'utf8');

test('SvgPath đọc M/L/H/V/Q/Z, kể cả số âm viết liền, và báo lỗi lệnh lạ', () => {
  const path = new SvgPath('M-20-3 Q-23-17-9-22 H5 V7 L1 2 Z');
  assert.deepEqual(path.commands, [['M', -20, -3], ['Q', -23, -17, -9, -22], ['L', 5, -22], ['L', 5, 7], ['L', 1, 2], ['Z']]);
  assert.equal(path.toString((x, y) => [x * 2, y]), 'M-40 -3 Q-46 -17 -18 -22 L10 -22 L10 7 L2 2 Z');
  assert.throws(() => new SvgPath('M0 0 C1 1 2 2 3 3'), SyntaxError);
});

test('Đường vẽ phong thư và bảng màu lấy đúng từ reference V28', t => {
  // Thư mục reference chỉ có trong repo, không đóng vào gói phát hành.
  if (!existsSync(fileURLToPath(new URL('reference/MOMEVIA_Birthday_V28.html', root)))) return t.skip('reference không có trong gói phát hành');
  const reference = read('reference/MOMEVIA_Birthday_V28.html');
  for (const key of ['back', 'lid', 'liner', 'left', 'right', 'bottom'])
    assert(reference.includes(`d="${STUDIO_ENVELOPE_PATHS[key]}"`), key);
  for (const [id, source] of Object.entries({ cherry: 'cherry', blue: 'blue', spring: 'spring', timeless: 'timeless' })) {
    const line = reference.match(new RegExp(` ${source}:\\{name:[^\\n]+`))[0].toLowerCase();
    const p = STUDIO_ENVELOPE_PALETTES[id];
    for (const [field, value] of [['env', p.envelope], ['liner', p.liner], ['paper', p.paper], ['ink', p.ink]])
      assert(line.includes(`${field}:'${value.toLowerCase()}'`), `${id}.${field}`);
  }
  assert.match(reference, /collections25\.birthday=\{[^}]*env:'#f2e4cf',liner:'#c91559'/);
});

