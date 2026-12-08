import { Readable } from 'node:stream';
import { createGzip } from 'node:zlib';
import fs from 'node:fs';
import path from 'node:path';
import { projectRoot } from '../shared/paths.mjs';
import { referenceStickerAssetAliases } from '../../web/js/shared/card-studio/reference-stickers.js';
import { escapeHtml } from '../../web/js/shared/locale.js';

const webRoot = path.join(projectRoot, 'web');
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.mp3': 'audio/mpeg',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
  '.json': 'application/json',
  '.wav': 'audio/wav',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};

function giftShareHtml(html, url, baseUrl, slug) {
  const canonical = !url.searchParams.has('invite') && !url.searchParams.has('r');
  const page = escapeHtml(new URL(`/g/${slug}`, baseUrl).href);
  const image = escapeHtml(new URL(`/api/gifts/gifts/${slug}/share-preview.jpg`, baseUrl).href);
  return html.replace(/<!-- gift-share-meta([\s\S]*?)gift-share-meta -->/, (_, meta) => meta
    .replace('{{GIFT_URL_META}}', canonical ? `<meta property="og:url" content="${page}" />` : '')
    .replace('{{GIFT_IMAGE_URL}}', image));
}

export function staticFile(req, res, url, { cacheControl, preferSourceClient = false, baseUrl } = {}) {
  // Chỉ phục vụ tệp thật nằm trong web; không đọc thư mục hoặc symlink ra ngoài.
  let pathname;
  try { pathname = decodeURIComponent(url.pathname); }
  catch { res.writeHead(400); return res.end('Bad request'); }
  const sourceAsset = pathname.startsWith('/css/') || pathname.startsWith('/js/') || pathname.startsWith('/assets/locales/');
  const useSourceClient = typeof preferSourceClient === 'function' ? preferSourceClient() : preferSourceClient;
  const builtIndex = path.join(webRoot, 'assets/app/index.html');
  const assetPath = referenceStickerAssetAliases.get(pathname) ?? pathname;
  const file = sourceAsset || pathname.startsWith('/assets/') || pathname === '/favicon.svg'
    ? path.resolve(webRoot, `.${assetPath}`)
    : !useSourceClient && fs.existsSync(builtIndex) ? builtIndex : path.join(webRoot, 'index.html');
  let safeFile = false;
  try {
    const realRoot = fs.realpathSync(webRoot);
    const realFile = fs.realpathSync(file);
    safeFile = file.startsWith(webRoot + path.sep)
      && realFile.startsWith(realRoot + path.sep)
      && fs.statSync(realFile).isFile();
  } catch {
    // Tệp không tồn tại, bị khóa hoặc không thể truy cập.
  }
  if (!safeFile) {
    res.writeHead(404);
    return res.end('Not found');
  }
  const type = mime[path.extname(file)] || 'application/octet-stream';
  const headers = {
    'content-type': type,
    'cache-control': cacheControl ?? (type.startsWith('text/html') || (useSourceClient && sourceAsset)
      ? 'no-store' : pathname.startsWith('/assets/locales/') ? 'no-cache' : 'public, max-age=300'),
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'no-referrer',
    'x-frame-options': 'DENY',
    'content-security-policy': "default-src 'self'; script-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: https://www.gstatic.com https://upload.wikimedia.org; connect-src 'self'; media-src 'self' blob:; frame-src https://www.google.com; object-src 'none'; base-uri 'self'; frame-ancestors 'none'",
  };
  // Không lập chỉ mục đường dẫn thiệp hoặc trang xác nhận chia sẻ.
  if (/^\/(?:g|success)(?:\/|$)/.test(pathname)) {
    headers['x-robots-tag'] = 'noindex, nofollow, noarchive';
    headers['cache-control'] = 'private, no-store';
  }
  const compressible = type.startsWith('text/') || ['image/svg+xml','application/json'].includes(type);
  const encodings=new Map(String(req.headers['accept-encoding']||'').split(',').map(value=>{const [name,...params]=value.trim().toLowerCase().split(';'),quality=params.find(p=>p.trim().startsWith('q='));return [name,quality?Number(quality.trim().slice(2)):1];}));
  const quality=name=>{const n=encodings.get(name)??encodings.get('*')??0;return Number.isFinite(n)&&n>=0&&n<=1?n:0;};
  let brotli=false;
  if(compressible&&!type.startsWith('text/html')&&!(useSourceClient&&sourceAsset)&&quality('br')>0&&quality('br')>=quality('gzip'))try{const candidate=fs.realpathSync(file+'.br');brotli=candidate.startsWith(fs.realpathSync(webRoot)+path.sep)&&fs.statSync(candidate).isFile();}catch{/* Source mode and older builds use gzip. */}
  const gzip = compressible&&!brotli&&quality('gzip')>0;
  headers.vary = 'Accept-Encoding';
  if (gzip||brotli) headers['content-encoding'] = brotli?'br':'gzip';
  if (req.method === 'HEAD') {
    res.writeHead(200, headers);
    return res.end();
  }
  const slug = /^\/g\/([A-Za-z0-9_-]{18,48})\/?$/.exec(url.pathname)?.[1];
  const source = slug && baseUrl
    ? Readable.from([fs.promises.readFile(file, 'utf8').then(html => giftShareHtml(html, url, baseUrl, slug))])
    : fs.createReadStream(brotli ? file + '.br' : file);
  source.on('error', () => {
    // Tránh sự kiện lỗi stream không được xử lý làm dừng tiến trình HTTP.
    if (res.headersSent) res.destroy();
    else {
      res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('Unable to read file');
    }
  });
  res.writeHead(200, headers);
  if (!gzip) return source.pipe(res);
  const compressed = createGzip();compressed.on('error', () => res.destroy());
  return source.pipe(compressed).pipe(res);
}
