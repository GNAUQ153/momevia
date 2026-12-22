import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import {
  KIT_ASSETS, KIT_DIR, KitAsset, RasterSticker, SafeHttp, StationeryKit, VectorArt,
} from '../../../scripts/assets/stationery-kit.mjs';

const root = new URL('../../../', import.meta.url);
const read = relative => readFileSync(fileURLToPath(new URL(relative, root)), 'utf8');
const art = (overrides = {}) => new VectorArt({
  id: 'sample', kind: 'seals', title: 'Mẫu', license: 'cc0', author: 'QA',
  source: 'https://openclipart.org/download/1/sample.svg', origin: 'https://openclipart.org/detail/1', ...overrides,
});

test('Bộ đồ họa đã cài khớp SHA-256, giấy phép và danh sách tài nguyên', () => {
  const result = new StationeryKit().check();
  assert.equal(result.assets, KIT_ASSETS.length);
  const manifest = JSON.parse(read(`${KIT_DIR}/manifest.json`));
  // Chỉ dùng giấy phép cho phép dùng thương mại.
  assert.deepEqual([...new Set(manifest.assets.map(entry => entry.license))].sort(),
    ['CC0 1.0 (Public Domain)', 'MIT License', 'SIL Open Font License 1.1']);
  for (const entry of manifest.assets) assert(SafeHttp.allowed(entry.source), entry.id);
  // Nguồn GitHub được ghim theo commit để tải lại ra đúng một bản.
  for (const entry of manifest.assets.filter(row => row.source.includes('githubusercontent')))
    assert.match(entry.source, /\/[0-9a-f]{40}\//, entry.id);
  assert.match(read(`${KIT_DIR}/LICENSES.md`), /Copyright \(c\) Microsoft Corporation/);
  assert.match(read(`${KIT_DIR}/fonts/vujahdayscript-OFL.txt`), /SIL OPEN FONT LICENSE/i);
});

test('Font viết tay có đủ bộ ký tự tiếng Việt', () => {
  const css = read(`${KIT_DIR}/fonts/vujahday-script.css`);
  for (const subset of ['latin-ext', 'latin', 'vietnamese']) assert.match(css, new RegExp(`/\\* Vujahday Script / ${subset} \\*/`));
  // Bộ vietnamese phủ các chữ có dấu chồng như ữ, ượ (U+1EA0–1EF9).
  assert.match(css, /U\+1EA0-1EF9/);
});

test('Chỉ tải HTTPS từ máy chủ được phép', () => {
  assert.equal(SafeHttp.allowed('https://openclipart.org/download/1/a.svg'), true);
  assert.equal(SafeHttp.allowed('http://openclipart.org/download/1/a.svg'), false);
  assert.equal(SafeHttp.allowed('https://freesvg.org/a.svg'), false);
  assert.equal(SafeHttp.allowed('https://user:pass@openclipart.org/a.svg'), false);
  assert.equal(SafeHttp.allowed('https://openclipart.org.evil.example/a.svg'), false);
});

test('SVG có thể chạy mã hoặc gọi ra ngoài bị từ chối; metadata của trình vẽ được gỡ', async () => {
  const unsafe = [
    '<svg><script>alert(1)</script></svg>',
    '<svg onload="alert(1)"></svg>',
    '<svg><a href="https://evil.example"><path d="M0 0"/></a></svg>',
    '<svg><image href="data:image/png;base64,AAAA"/></svg>',
    '<svg><style>@import url(https://evil.example/x.css);</style></svg>',
    '<svg><rect style="fill:url(https://evil.example/p.svg#a)"/></svg>',
    '<svg><foreignObject><div/></foreignObject></svg>',
  ];
  for (const source of unsafe) {
    const asset = art();
    await assert.rejects(async () => asset.transform(asset.validate(Buffer.from(source))), /không an toàn/, source);
  }
  const clean = art().validate(Buffer.from(`<?xml version="1.0"?><!-- c --><svg xmlns:rdf="x" xmlns:inkscape="y" inkscape:version="1"><metadata
  ><rdf:RDF><cc:Work/></rdf:RDF
  ></metadata
  ><defs><linearGradient id="g"/></defs><path fill="url(#g)" xlink:href="#g" d="M0 0"/></svg>`)).toString('utf8');
  assert.doesNotMatch(clean, /rdf|inkscape|metadata|<!--|<\?xml/);
  assert.match(clean, /url\(#g\)/);
  // Tham chiếu nội bộ (#g) hợp lệ nên SVG đã làm sạch đi qua bước kiểm tra an toàn nguyên vẹn.
  assert.equal((await art().transform(Buffer.from(clean))).toString('utf8'), clean);
});

test('Ảnh PNG phải đúng chữ ký và kích thước 256×256; lớp gốc là trừu tượng', () => {
  const sticker = new RasterSticker({
    id: 'x', kind: 'stickers', title: 'x', license: 'mit', author: 'QA',
    source: 'https://raw.githubusercontent.com/a/b/c.png', origin: 'https://github.com/a/b',
  });
  assert.throws(() => sticker.validate(Buffer.from('not a png')), /PNG/);
  const png = Buffer.alloc(33);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(png);
  png.write('IHDR', 12, 'ascii');
  png.writeUInt32BE(512, 16);
  png.writeUInt32BE(512, 20);
  assert.throws(() => sticker.validate(png), /256×256/);
  assert.throws(() => new KitAsset({ id: 'a', kind: 'b', license: 'cc0' }), TypeError);
  assert.throws(() => art({ license: 'cc-by-nc' }), /chưa được duyệt/);
  assert.throws(() => art({ id: '../escape' }), /không hợp lệ/);
});

test('Byte của bộ đồ họa ổn định giữa Windows và Linux', t => {
  assert.equal(VectorArt.sanitize('<svg>\r\n<path d="M0 0"/>\r</svg>').includes('\r'), false);
  // Gói phát hành không mang .gitattributes (chỉ có trong repo); kiểm tra cấu hình git khi file có mặt.
  if (!existsSync(fileURLToPath(new URL('.gitattributes', root)))) return t.diagnostic('.gitattributes không có trong gói phát hành');
  assert.match(read('.gitattributes'), /^web\/assets\/stationery-kit\/\*\* -text/m);
});

test('npm run check kiểm tra bộ đồ họa', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.match(pkg.scripts.check, /npm run stationery:check/);
  assert.equal(pkg.scripts['stationery:check'], 'node scripts/assets/stationery-kit.mjs --check');
});
