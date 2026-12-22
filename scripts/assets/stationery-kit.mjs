// Bộ đồ họa thư tay (stationery kit) chỉ gồm tài nguyên có giấy phép cho phép dùng thương mại.
// Cài:   node scripts/assets/stationery-kit.mjs          (cần mạng, chỉ tải từ máy chủ trong danh sách cho phép)
// Kiểm:  node scripts/assets/stationery-kit.mjs --check  (không cần mạng, đối chiếu SHA-256 với manifest)
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
export const KIT_DIR = 'web/assets/stationery-kit';
const FLUENT_COMMIT = '1ffb34c752ecf5d402f04cfb4b392c77f57c54bc';
const GOOGLE_FONTS_COMMIT = '5026800714d07231937d92eb4cceabf06e05d74e';
const MAX_BYTES = 2 * 1024 * 1024;
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

const LICENSES = Object.freeze({
  cc0: { name: 'CC0 1.0 (Public Domain)', url: 'https://openclipart.org/share' },
  mit: { name: 'MIT License', url: `https://github.com/microsoft/fluentui-emoji/blob/${FLUENT_COMMIT}/LICENSE` },
  ofl: { name: 'SIL Open Font License 1.1', url: `https://github.com/google/fonts/blob/${GOOGLE_FONTS_COMMIT}/ofl/vujahdayscript/OFL.txt` },
});

// Tải HTTPS chỉ từ máy chủ được phép và không đi theo chuyển hướng.
export class SafeHttp {
  static HOSTS = Object.freeze(['raw.githubusercontent.com', 'openclipart.org', 'fonts.googleapis.com', 'fonts.gstatic.com']);

  static allowed(url) {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && SafeHttp.HOSTS.includes(parsed.hostname) && !parsed.username && !parsed.password;
  }

  async get(url, headers = {}) {
    if (!SafeHttp.allowed(url)) throw new Error(`Nguồn không nằm trong danh sách cho phép: ${url}`);
    const response = await fetch(url, {
      redirect: 'error', signal: AbortSignal.timeout(30_000),
      headers: { 'user-agent': 'MomeviaStationeryKit/1.0', ...headers },
    });
    if (!response.ok) throw new Error(`Tải thất bại HTTP ${response.status}: ${url}`);
    const bytes = Buffer.from(await response.arrayBuffer());
    if (!bytes.length || bytes.length > MAX_BYTES) throw new Error(`Dung lượng không hợp lệ: ${url}`);
    return bytes;
  }
}

// Lớp gốc của một tài nguyên trong bộ: biết nguồn, giấy phép, cách kiểm tra và biến đổi.
export class KitAsset {
  constructor({ id, kind, title, source, origin, author, license }) {
    if (new.target === KitAsset) throw new TypeError('KitAsset là lớp trừu tượng.');
    if (!/^[a-z0-9-]+$/.test(id)) throw new RangeError(`Mã tài nguyên không hợp lệ: ${id}`);
    if (!Object.hasOwn(LICENSES, license)) throw new RangeError(`Giấy phép chưa được duyệt: ${license}`);
    Object.assign(this, { id, kind, title, source, origin, author, license });
  }

  get extension() {
    throw new TypeError('Lớp con phải khai báo extension.');
  }

  get file() {
    return `${this.kind}/${this.id}.${this.extension}`;
  }

  // Trả về danh sách [đường dẫn tương đối, bytes] cần ghi.
  async build(http) {
    const bytes = await http.get(this.source);
    return [[this.file, await this.transform(this.validate(bytes))]];
  }

  validate(bytes) {
    return bytes;
  }

  async transform(bytes) {
    return bytes;
  }
}

// Ảnh 3D PNG của Fluent Emoji: kiểm tra chữ ký và kích thước rồi nén sang WebP.
export class RasterSticker extends KitAsset {
  get extension() {
    return 'webp';
  }

  validate(bytes) {
    const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    if (!bytes.subarray(0, 8).equals(signature) || bytes.toString('ascii', 12, 16) !== 'IHDR')
      throw new Error(`Không phải PNG hợp lệ: ${this.id}`);
    const width = bytes.readUInt32BE(16), height = bytes.readUInt32BE(20);
    if (width !== 256 || height !== 256) throw new Error(`Kích thước PNG không đúng 256×256: ${this.id}`);
    return bytes;
  }

  async transform(bytes) {
    const { default: sharp } = await import('sharp');
    return sharp(bytes).webp({ quality: 90, alphaQuality: 100, effort: 6 }).toBuffer();
  }
}

const UNSAFE_SVG_PATTERNS = Object.freeze([
  /<script/i, /<foreignObject/i, /<!ENTITY/i, /<iframe/i, /<embed/i, /<object/i, /@import/i,
  /\son[a-z]+\s*=/i, /javascript:/i, /(?:xlink:)?href\s*=\s*["']\s*(?!#)/i, /url\(\s*["']?\s*(?!#)/i, /<image/i,
]);

function unsafeSvgPattern(bytes) {
  const text = bytes.toString('utf8');
  return UNSAFE_SVG_PATTERNS.find(pattern => pattern.test(text));
}

// SVG từ Openclipart: từ chối nội dung có thể chạy mã, bỏ metadata của trình vẽ cho gọn.
export class VectorArt extends KitAsset {
  static MAX_SVG_BYTES = 300 * 1024;

  static sanitize(text) {
    return text
      // Chuẩn hoá xuống dòng về LF để checksum giống nhau trên Windows và Linux.
      .replace(/\r\n?/g, '\n')
      .replace(/<\?xml[^>]*>/g, '')
      .replace(/<!DOCTYPE[^>]*>/gi, '')
      .replace(/<!--[\s\S]*?-->/g, '')
      // Inkscape hay xuống dòng trước dấu ">" của thẻ đóng (vd. "</metadata\n>"), nên cho phép khoảng trắng.
      .replace(/<metadata[\s\S]*?<\/metadata\s*>/gi, '')
      .replace(/<sodipodi:namedview[\s\S]*?(?:\/\s*>|<\/sodipodi:namedview\s*>)/gi, '')
      .replace(/<rdf:RDF[\s\S]*?<\/rdf:RDF\s*>/gi, '')
      .replace(/\s(?:sodipodi|inkscape):[a-z-]+="[^"]*"/gi, '')
      .replace(/\sxmlns:(?:sodipodi|inkscape|rdf|cc|dc)="[^"]*"/gi, '')
      .replace(/>\s+</g, '><')
      .trim() + '\n';
  }

  get extension() {
    return 'svg';
  }

  validate(bytes) {
    const text = bytes.toString('utf8');
    if (!/<svg[\s>]/i.test(text)) throw new Error(`Không phải SVG: ${this.id}`);
    return Buffer.from(VectorArt.sanitize(text), 'utf8');
  }

  async transform(bytes) {
    const unsafe = unsafeSvgPattern(bytes);
    if (unsafe) throw new Error(`SVG chứa nội dung không an toàn (${unsafe}): ${this.id}`);
    if (bytes.length > VectorArt.MAX_SVG_BYTES) throw new Error(`SVG quá lớn sau khi làm sạch: ${this.id}`);
    return bytes;
  }
}

// Font Google (OFL): bắt buộc có đủ bộ latin, latin-ext và vietnamese; kèm file giấy phép.
export class WebFont extends KitAsset {
  static SUBSETS = Object.freeze(['latin-ext', 'latin', 'vietnamese']);

  constructor(spec) {
    super(spec);
    this.family = spec.family;
    this.slug = spec.slug;
  }

  get extension() {
    return 'css';
  }

  async build(http) {
    const css = (await http.get(this.source, {
      'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    })).toString('utf8');
    const faces = [...css.matchAll(/\/\*\s*([\w-]+)\s*\*\/\s*@font-face\s*\{([^{}]*)\}/g)]
      .filter(([, subset]) => WebFont.SUBSETS.includes(subset))
      .map(([, subset, body]) => ({
        subset,
        url: /url\((https:\/\/fonts\.gstatic\.com\/s\/[a-z0-9]+\/v\d+\/[A-Za-z0-9_-]+\.woff2)\)/.exec(body)?.[1],
        range: /unicode-range:\s*([^;]+);/.exec(body)?.[1].trim(),
      }));
    if (WebFont.SUBSETS.some(subset => !faces.some(face => face.subset === subset && face.url && face.range)))
      throw new Error(`${this.family} thiếu bộ ký tự bắt buộc (cần có vietnamese).`);
    const files = [];
    for (const face of faces) {
      const bytes = await http.get(face.url);
      if (bytes.toString('ascii', 0, 4) !== 'wOF2' || bytes.readUInt32BE(8) !== bytes.length) throw new Error(`WOFF2 lỗi: ${face.url}`);
      face.file = `fonts/${this.slug}-${face.subset}.woff2`;
      files.push([face.file, bytes]);
    }
    const license = await http.get(`https://raw.githubusercontent.com/google/fonts/${GOOGLE_FONTS_COMMIT}/ofl/${this.slug}/OFL.txt`);
    if (!/SIL OPEN FONT LICENSE/i.test(license.toString('utf8'))) throw new Error(`Thiếu OFL: ${this.family}`);
    files.push([`fonts/${this.slug}-OFL.txt`, license]);
    const rules = faces.map(face => `/* ${this.family} / ${face.subset} */\n@font-face {\n  font-family: '${this.family}';\n  font-style: normal;\n  font-weight: 400;\n  font-display: swap;\n  src: url('./${path.basename(face.file)}') format('woff2');\n  unicode-range: ${face.range};\n}\n`);
    files.push([this.file, Buffer.from(rules.join('\n'), 'utf8')]);
    return files;
  }
}

const fluent = (id, folder, title) => new RasterSticker({
  id, kind: 'stickers', title, license: 'mit', author: 'Microsoft (Fluent Emoji)',
  source: `https://raw.githubusercontent.com/microsoft/fluentui-emoji/${FLUENT_COMMIT}/assets/${encodeURIComponent(folder)}/3D/${folder.toLowerCase().replaceAll(' ', '_')}_3d.png`,
  origin: `https://github.com/microsoft/fluentui-emoji/tree/${FLUENT_COMMIT}/assets/${encodeURIComponent(folder)}`,
});
const clipart = (id, kind, number, file, author, title) => new VectorArt({
  id, kind, title, license: 'cc0', author: `${author} (Openclipart)`,
  source: `https://openclipart.org/download/${number}/${file}`,
  origin: `https://openclipart.org/detail/${number}`,
});

export const KIT_ASSETS = Object.freeze([
  ...[
    ['love-letter', 'Love letter', 'Thư tình'], ['envelope-arrow', 'Envelope with arrow', 'Phong thư nhận'],
    ['ribbon', 'Ribbon', 'Nơ ruy băng'], ['wrapped-gift', 'Wrapped gift', 'Hộp quà'],
    ['heart-ribbon', 'Heart with ribbon', 'Trái tim thắt nơ'], ['two-hearts', 'Two hearts', 'Hai trái tim'],
    ['rose', 'Rose', 'Hoa hồng'], ['tulip', 'Tulip', 'Hoa tulip'], ['cherry-blossom', 'Cherry blossom', 'Hoa anh đào'],
    ['bouquet', 'Bouquet', 'Bó hoa'], ['sparkles', 'Sparkles', 'Lấp lánh'], ['birthday-cake', 'Birthday cake', 'Bánh sinh nhật'],
    ['party-popper', 'Party popper', 'Pháo giấy'], ['balloon', 'Balloon', 'Bóng bay'], ['postbox', 'Postbox', 'Hòm thư'],
    ['mailbox', 'Closed mailbox with raised flag', 'Hộp thư'],
  ].map(([id, folder, title]) => fluent(id, folder, title)),
  clipart('red-wax-seal', 'seals', 167567, '1327995275.svg', 'gadgetscode', 'Dấu sáp đỏ'),
  clipart('wax-drop', 'seals', 326890, 'wax-drop1.svg', 'Glumbosch', 'Giọt sáp trơn'),
  clipart('pink-bow', 'bows', 170156, 'pinkribbon.svg', 'Gigglish', 'Nơ hồng'),
  clipart('red-bow', 'bows', 174861, 'red-bowed-ribbon.svg', 'GR8DAN', 'Nơ ruy băng đỏ'),
  clipart('flowery-frame-2', 'frames', 236918, 'Flowery-Vintage-Frame-2.svg', 'Firkin', 'Khung hoa văn cổ điển 2'),
  clipart('flowery-frame-4', 'frames', 236920, 'Flowery-Vintage-Frame-4.svg', 'Firkin', 'Khung hoa văn cổ điển 4'),
  new WebFont({
    id: 'vujahday-script', kind: 'fonts', title: 'Vujahday Script (chữ viết tay, có tiếng Việt)', license: 'ofl',
    author: 'Robert Leuschke (TypeSETit)', family: 'Vujahday Script', slug: 'vujahdayscript',
    source: 'https://fonts.googleapis.com/css2?family=Vujahday+Script&display=swap',
    origin: 'https://fonts.google.com/specimen/Vujahday+Script',
  }),
]);

// Toàn bộ bộ đồ họa: cài, ghi manifest và LICENSES.md, kiểm tra lại không cần mạng.
export class StationeryKit {
  #root;
  #assets;

  constructor({ project = root, assets = KIT_ASSETS } = {}) {
    this.#root = project;
    this.#assets = assets;
  }

  get directory() {
    return path.join(this.#root, KIT_DIR);
  }

  // Tải và kiểm tra toàn bộ trước, chỉ ghi khi mọi tài nguyên đều hợp lệ.
  async install(http = new SafeHttp()) {
    const pending = [];
    const entries = [];
    for (const asset of this.#assets) {
      const files = await asset.build(http);
      pending.push(...files);
      entries.push({
        id: asset.id, kind: asset.kind, title: asset.title, author: asset.author,
        license: LICENSES[asset.license].name, licenseUrl: LICENSES[asset.license].url,
        source: asset.source, origin: asset.origin,
        files: files.map(([file, bytes]) => ({ file, bytes: bytes.length, sha256: sha256(bytes) })),
      });
    }
    pending.push(['LICENSES.md', Buffer.from(StationeryKit.licenses(entries), 'utf8')]);
    for (const [file, bytes] of pending) {
      const target = path.join(this.directory, file);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, bytes);
    }
    const manifest = { version: 1, assets: entries };
    fs.writeFileSync(path.join(this.directory, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
    return manifest;
  }

  check() {
    const manifest = JSON.parse(fs.readFileSync(path.join(this.directory, 'manifest.json'), 'utf8'));
    const expected = this.#assets.map(asset => asset.id).sort();
    const actual = manifest.assets.map(entry => entry.id).sort();
    if (JSON.stringify(expected) !== JSON.stringify(actual)) throw new Error('Manifest không khớp danh sách tài nguyên.');
    for (const entry of manifest.assets) {
      if (!Object.values(LICENSES).some(item => item.name === entry.license)) throw new Error(`Giấy phép lạ: ${entry.id}`);
      if (!SafeHttp.allowed(entry.source)) throw new Error(`Nguồn không được phép: ${entry.id}`);
      for (const file of entry.files) {
        const bytes = fs.readFileSync(path.join(this.directory, file.file));
        if (bytes.length !== file.bytes || sha256(bytes) !== file.sha256) throw new Error(`File bị thay đổi: ${file.file}`);
        if (file.file.endsWith('.svg')) {
          const unsafe = unsafeSvgPattern(bytes);
          if (unsafe) throw new Error(`SVG không an toàn: ${file.file}`);
        }
      }
    }
    const licenses = fs.readFileSync(path.join(this.directory, 'LICENSES.md'), 'utf8').replace(/\r\n/g, '\n');
    if (licenses !== StationeryKit.licenses(manifest.assets)) throw new Error('LICENSES.md không khớp manifest.');
    return { assets: manifest.assets.length, files: manifest.assets.reduce((sum, entry) => sum + entry.files.length, 0) };
  }

  static licenses(entries) {
    const rows = entries.map(entry =>
      `| ${entry.files.map(file => '`' + file.file + '`').join('<br>')} | ${entry.title} | ${entry.author} | [${entry.license}](${entry.licenseUrl}) | [Nguồn](${entry.origin}) |`);
    return [
      '# Giấy phép bộ đồ họa thư tay',
      '',
      'Tệp này do `scripts/assets/stationery-kit.mjs` tự sinh; không sửa tay.',
      'Mọi tài nguyên đều cho phép dùng thương mại. Fluent Emoji (MIT) cần giữ thông báo bản quyền bên dưới; font OFL đi kèm tệp giấy phép trong `fonts/`.',
      '',
      '| Tệp | Tên | Tác giả | Giấy phép | Nguồn |',
      '|---|---|---|---|---|',
      ...rows,
      '',
      '## Thông báo MIT của Fluent Emoji',
      '',
      'Copyright (c) Microsoft Corporation. Licensed under the MIT License.',
      `Toàn văn: ${LICENSES.mit.url}`,
      '',
    ].join('\n');
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const kit = new StationeryKit();
  if (process.argv.includes('--check')) {
    const result = kit.check();
    console.log(`PASS Stationery kit: ${result.assets} tài nguyên, ${result.files} tệp khớp SHA-256 và giấy phép.`);
  } else {
    const manifest = await kit.install();
    console.log(`Đã cài ${manifest.assets.length} tài nguyên vào ${KIT_DIR}.`);
  }
}
