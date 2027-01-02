import { Readable } from 'node:stream';
import { createGzip } from 'node:zlib';
import fs from 'node:fs';
import path from 'node:path';
import { projectRoot } from '../shared/paths.mjs';
import { streamMediaAsset } from '../shared/asset-response.mjs';
import { referenceStickerAssetAliases } from '../../web/js/shared/card-studio/reference-stickers.js';
import { escapeHtml } from '../../web/js/shared/locale.js';
import { renderAppDocument, renderSeoDocument } from '../../web/js/shared/seo-document.js';
import {
  canonicalSeoPath, isFilteredExplore, matchPageRoute, PRIVATE_GIFT_PREFIX, PRIVATE_GIFT_ROBOTS, robotsText, sitemapXml,
  SEO_ARTIFACT_DIR, SEO_FILTERED_ARTIFACT, SEO_NOINDEX_ARTIFACT, SEO_NOT_FOUND_ARTIFACT, seoArtifact,
} from '../../web/js/shared/seo-routes.js';
import { CONTENT_SECURITY_POLICY } from '../shared/csp.mjs';
import { clientSourceMarker } from './client-source.mjs';

const webRoot = path.join(projectRoot, 'web');
const builtIndex = path.join(webRoot, 'assets/app/index.html');
const seoResources = {
  '/robots.txt': { type: 'text/plain; charset=utf-8', content: robotsText },
  '/sitemap.xml': { type: 'application/xml; charset=utf-8', content: sitemapXml },
};
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.mp3': 'audio/mpeg',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
  '.json': 'application/json',
  '.wav': 'audio/wav',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};
const securityHeaders = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'x-frame-options': 'DENY',
  'content-security-policy': CONTENT_SECURITY_POLICY,
};

function giftShareHtml(html, url, baseUrl, slug) {
  const canonical = !url.searchParams.has('invite') && !url.searchParams.has('r');
  const page = escapeHtml(new URL(`/g/${slug}`, baseUrl).href);
  const image = escapeHtml(new URL(`/api/gifts/gifts/${slug}/share-preview.jpg`, baseUrl).href);
  return html.replace(/(<link id="app-fonts" rel="stylesheet" href=")[^"]+("[^>]*\bdata-reader-css="(\/assets\/app\/reader-[A-Z0-9]+\.css)"[^>]*>)/, '$1$3$2')
    .replace(/<!-- gift-share-meta([\s\S]*?)gift-share-meta -->/, (_, meta) => meta
    .replace('{{GIFT_URL_META}}', canonical ? `<meta property="og:url" content="${page}" />` : '')
    .replace('{{GIFT_IMAGE_URL}}', image));
}

function readableFile(file) {
  if (!file.startsWith(webRoot + path.sep)) return null;
  try {
    const realRoot = fs.realpathSync(webRoot);
    const realFile = fs.realpathSync(file);
    return realFile.startsWith(realRoot + path.sep) && fs.statSync(realFile).isFile() ? realFile : null;
  } catch {
    return null;
  }
}

function sendStatic(req, res, { status = 200, type, cache, robots, file, body, render, allowBrotli = true }) {
  const headers = { ...securityHeaders, 'content-type': type, 'cache-control': cache, vary: 'Accept-Encoding' };
  if (robots) headers['x-robots-tag'] = robots;
  const compressible = type.startsWith('text/') || ['image/svg+xml', 'application/json', 'application/xml; charset=utf-8'].includes(type);
  const encodings = new Map(String(req.headers['accept-encoding'] || '').split(',').map(value => {
    const [name, ...params] = value.trim().toLowerCase().split(';');
    const quality = params.find(param => param.trim().startsWith('q='));
    return [name, quality ? Number(quality.trim().slice(2)) : 1];
  }));
  const quality = name => {
    const value = encodings.get(name) ?? encodings.get('*') ?? 0;
    return Number.isFinite(value) && value >= 0 && value <= 1 ? value : 0;
  };
  const brotli = file && allowBrotli && compressible && !type.startsWith('text/html') &&
    quality('br') > 0 && quality('br') >= quality('gzip') ? readableFile(file + '.br') : null;
  const gzip = compressible && !brotli && quality('gzip') > 0;
  if (gzip || brotli) headers['content-encoding'] = brotli ? 'br' : 'gzip';
  if (req.method === 'HEAD') {
    res.writeHead(status, headers);
    return res.end();
  }
  const source = body !== undefined ? Readable.from([body]) : render
    ? Readable.from([fs.promises.readFile(file, 'utf8').then(render)])
    : fs.createReadStream(brotli ?? file);
  source.on('error', () => {
    if (res.headersSent) res.destroy();
    else {
      res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('Unable to read file');
    }
  });
  res.writeHead(status, headers);
  if (!gzip) return source.pipe(res);
  const compressed = createGzip();
  compressed.on('error', () => res.destroy());
  return source.pipe(compressed).pipe(res);
}

function missingFile(res) {
  res.writeHead(404);
  return res.end('Not found');
}

export async function readMatchingSeoArtifact(shell, filename) {
  const revision = clientSourceMarker(shell);
  if (!revision) return undefined;
  const html = await fs.promises.readFile(filename, 'utf8').catch(() => undefined);
  if (html && clientSourceMarker(html) === revision) return html;
}

export function staticFile(req, res, url, { cacheControl, preferSourceClient = false, baseUrl } = {}) {
  let pathname;
  try { pathname = decodeURIComponent(url.pathname); }
  catch { res.writeHead(400); return res.end('Bad request'); }

  const canonical = canonicalSeoPath(url.pathname);
  if (canonical && url.pathname !== canonical) {
    res.writeHead(301, { ...securityHeaders, location: canonical + url.search, 'cache-control': 'no-store' });
    return res.end();
  }
  const resource = seoResources[url.pathname];
  if (resource) return sendStatic(req, res, {
    type: resource.type, body: resource.content(), cache: cacheControl ?? 'public, max-age=300',
  });

  const useSourceClient = typeof preferSourceClient === 'function' ? preferSourceClient() : preferSourceClient;
  const sourceAsset = pathname.startsWith('/css/') || pathname.startsWith('/js/') || pathname.startsWith('/assets/locales/');
  if (/^\/(?:css|js|assets)(?:\/|$)/.test(pathname) || pathname === '/favicon.svg') {
    const assetPath = referenceStickerAssetAliases.get(pathname) ?? pathname;
    const candidate = path.resolve(webRoot, `.${assetPath}`);
    const relative = path.relative(webRoot, candidate).split(path.sep).join('/');
    if (/^assets\/app\/(?:seo(?:\/|$)|index(?:\.next)?\.html(?:\.br)?$)/i.test(relative)) return missingFile(res);
    const file = readableFile(candidate);
    if (!file || /\.html(?:\.br)?$/i.test(file)) return missingFile(res);
    const type = mime[path.extname(file)] ?? 'application/octet-stream';
    const cache = cacheControl ?? (type.startsWith('text/html') || (useSourceClient && sourceAsset)
      ? 'no-store' : pathname.startsWith('/assets/locales/') ? 'no-cache' : 'public, max-age=300');
    if (pathname.startsWith('/assets/music/') && type.startsWith('audio/')) {
      const headOnly = req.method === 'HEAD';
      return streamMediaAsset(res, {
        filePath: file, headOnly, range: headOnly ? undefined : req.headers.range,
        headers: { ...securityHeaders, 'content-type': type, 'cache-control': cache },
      });
    }
    return sendStatic(req, res, { type, cache, file, allowBrotli: !(useSourceClient && sourceAsset) });
  }

  const kind = matchPageRoute(url.pathname);
  const privateGift = PRIVATE_GIFT_PREFIX.test(pathname);
  const filtered = isFilteredExplore(url.pathname, url.searchParams);
  const robots = privateGift ? PRIVATE_GIFT_ROBOTS : kind === 'utility' || filtered ? 'noindex' : '';
  const status = kind === 'not-found' ? 404 : 200;
  const cache = privateGift ? 'private, no-store' : cacheControl ?? 'no-store';
  const type = mime['.html'];
  const useBuiltClient = !useSourceClient && fs.existsSync(builtIndex);
  const artifact = kind === 'seo' ? (filtered ? SEO_FILTERED_ARTIFACT : seoArtifact(url.pathname))
    : status === 404 ? SEO_NOT_FOUND_ARTIFACT : kind === 'utility' ? SEO_NOINDEX_ARTIFACT : null;
  // A source request or an older build without SEO files uses the same renderer
  // with the selected shell. A gift always uses the shell and its share marker.
  const published = useBuiltClient && artifact && !privateGift &&
    readableFile(path.join(webRoot, SEO_ARTIFACT_DIR, artifact));

  const file = readableFile(useBuiltClient ? builtIndex : path.join(webRoot, 'index.html'));
  if (!file) return missingFile(res);
  const slug = /^\/g\/([A-Za-z0-9_-]{18,48})\/?$/.exec(url.pathname)?.[1];
  const render = async html => {
    // During a rebuild the artifact and shell can come from different builds.
    // Render with the selected shell until both published revisions match.
    if (published) {
      const matching = await readMatchingSeoArtifact(html, published);
      if (matching) return matching;
    }
    if (kind === 'seo' || status === 404) return renderSeoDocument(html, url.pathname, { filtered });
    const document = renderAppDocument(html, { robots });
    return slug && baseUrl ? giftShareHtml(document, url, baseUrl, slug) : document;
  };
  return sendStatic(req, res, { status, type, cache, robots, file, render });
}
