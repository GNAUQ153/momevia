import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { builtClientMatchesSource, clientSourceMarker } from '../../src/gateway/client-source.mjs';
import { referenceStickerAssetAliases } from '../../web/js/shared/card-studio/reference-stickers.js';
import {
  APP_ROUTES, EXPLORE_FILTER_KEYS, SEO_ARTIFACT_DIR, SEO_FILTERED_ARTIFACT, SEO_NOINDEX_ARTIFACT,
  SEO_NOT_FOUND_ARTIFACT, SEO_ORIGIN, SEO_PAGES, robotsText, seoArtifact, sitemapXml,
} from '../../web/js/shared/seo-routes.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

function escapePattern(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function apacheRoute(pattern) {
  const source = pattern.source.replaceAll('\\/', '/');
  if (!source.startsWith('^/') || !source.endsWith('$') || pattern.flags) {
    throw new Error(`Route không tương thích với Hostinger: ${pattern}`);
  }
  return '^' + source.slice(2);
}

// URLSearchParams giải mã tên tham số, kể cả khi chỉ một ký tự được mã hóa.
function queryKeyPattern(key) {
  return [...key].map(character => {
    const hex = character.charCodeAt(0).toString(16).padStart(2, '0');
    return `(?:${escapePattern(character)}|%${hex.replace(/[a-f]/g, digit => `[${digit}${digit.toUpperCase()}]`)})`;
  }).join('');
}

export function renderHostingerHtaccess(template) {
  const hostname = escapePattern(new URL(SEO_ORIGIN).hostname);
  const hostCheck = `RewriteCond %{HTTP_HOST} ^(?:www\\.)?${hostname}(?::(?:80|443))?$ [NC]`;
  const publicPaths = SEO_PAGES.filter(page => page.path !== '/').map(page => escapePattern(page.path.slice(1)));
  const slashAlias = `^(${publicPaths.join('|')})/$`;
  const indexRequest = String.raw`RewriteCond %{THE_REQUEST} "\s/+index\.html(?:[?\s])"`;
  const artifactDir = escapePattern(SEO_ARTIFACT_DIR);
  const notFound = `${SEO_ARTIFACT_DIR}/${SEO_NOT_FOUND_ARTIFACT}`;
  const filteredKeys = EXPLORE_FILTER_KEYS.map(queryKeyPattern).join('|');
  const replacements = {
    '# MOMEVIA_CANONICAL_RULES': [
      '# Normalize explicit browser aliases before the origin redirect so production needs one hop.',
      indexRequest,
      hostCheck,
      `RewriteRule ^index\\.html$ ${SEO_ORIGIN}/ [R=301,L]`,
      indexRequest,
      'RewriteRule ^index\\.html$ / [R=301,L]',
      hostCheck,
      `RewriteRule ${slashAlias} ${SEO_ORIGIN}/$1 [R=301,L]`,
      `RewriteRule ${slashAlias} /$1 [R=301,L]`,
      '',
      `RewriteCond %{HTTP_HOST} ^www\\.${hostname}(?::(?:80|443))?$ [NC]`,
      `RewriteRule ^ ${SEO_ORIGIN}%{REQUEST_URI} [R=301,L]`,
      `RewriteCond %{HTTP_HOST} ^${hostname}(?::(?:80|443))?$ [NC]`,
      'RewriteCond %{HTTPS} !=on',
      `RewriteRule ^ ${SEO_ORIGIN}%{REQUEST_URI} [R=301,L]`,
    ],
    '# MOMEVIA_INTERNAL_DOCUMENT_RULES': [
      '# Only internal document rewrites may serve the generated HTML files.',
      'RewriteCond %{ENV:REDIRECT_STATUS} =404',
      `RewriteRule ^${escapePattern(notFound)}$ - [L]`,
      `RewriteRule ^(?:${artifactDir}|(?:${escapePattern(path.posix.dirname(SEO_ARTIFACT_DIR))}/)?index(?:\\.next)?\\.html(?:\\.br)?)(?:/|$) - [R=404,L,NC]`,
      `ErrorDocument 404 /${notFound}`,
    ],
    '# MOMEVIA_PAGE_RULES': [
      `RewriteCond %{QUERY_STRING} (?:^|&)(?:${filteredKeys})(?:[=&]|$)`,
      `RewriteRule ^explore$ ${SEO_ARTIFACT_DIR}/${SEO_FILTERED_ARTIFACT} [END]`,
      ...SEO_PAGES.map(({ path: route }) =>
        `RewriteRule ^${escapePattern(route.slice(1))}$ ${SEO_ARTIFACT_DIR}/${seoArtifact(route)} [END]`),
      ...APP_ROUTES.map(({ pattern, kind }) =>
        `RewriteRule ${apacheRoute(pattern)} ${kind === 'utility' ? `${SEO_ARTIFACT_DIR}/${SEO_NOINDEX_ARTIFACT}` : 'index.html'} [END]`),
      'RewriteRule ^ - [R=404,L]',
    ],
    '  # MOMEVIA_NOINDEX_HEADERS': [
      `  <FilesMatch "^(?:${[SEO_FILTERED_ARTIFACT, SEO_NOINDEX_ARTIFACT].map(escapePattern).join('|')})$">`,
      '    Header always set X-Robots-Tag "noindex"',
      '  </FilesMatch>',
    ],
  };
  return Object.entries(replacements).reduce((config, [marker, lines]) => {
    if (!config.includes(marker)) throw new Error(`Thiếu vị trí sinh cấu hình Hostinger: ${marker}`);
    return config.replace(marker, () => lines.join('\n'));
  }, template.replaceAll('\r\n', '\n'));
}

function buildHostinger() {
  const web = path.join(root, 'web');
  const output = path.join(root, 'dist/hostinger-public');
  const builtIndex = path.join(web, 'assets/app/index.html');
  if (!builtClientMatchesSource(web)) throw new Error('Chạy npm run build trên source hiện tại trước khi đóng gói Hostinger.');
  const shell = fs.readFileSync(builtIndex, 'utf8');
  const revision = clientSourceMarker(shell);
  if (!revision) throw new Error('Không đọc được phiên bản HTML nền đã build.');
  const artifactSource = path.join(web, SEO_ARTIFACT_DIR);
  const documentFiles = [SEO_FILTERED_ARTIFACT, SEO_NOINDEX_ARTIFACT, SEO_NOT_FOUND_ARTIFACT,
    ...SEO_PAGES.map(page => seoArtifact(page.path))];
  const documents = new Map(documentFiles.map(name => {
    const filename = path.join(artifactSource, name);
    if (fs.realpathSync(filename) !== filename || !fs.lstatSync(filename).isFile()) {
      throw new Error(`Tệp SEO phải nằm trực tiếp trong thư mục build: ${name}`);
    }
    const html = fs.readFileSync(filename, 'utf8');
    if (clientSourceMarker(html) !== revision) throw new Error(`Tệp SEO chưa cùng bản build: ${name}`);
    return [name, html];
  }));
  const deployment = path.join(root, 'deploy/hostinger');
  const htaccess = renderHostingerHtaccess(fs.readFileSync(path.join(deployment, '.htaccess'), 'utf8'));

  // Kiểm tra đường dẫn thật trước khi ghi; không đi qua junction hay symlink.
  for (const target of [path.join(root, 'dist'), output]) {
    if (fs.existsSync(target) && (fs.lstatSync(target).isSymbolicLink() || fs.realpathSync(target) !== target)) {
      throw new Error('Thư mục build phải nằm trực tiếp trong workspace.');
    }
  }
  // Tạo lại gói từ đầu để không mang theo file của bản build trước.
  fs.rmSync(output, { recursive: true, force: true });
  fs.mkdirSync(output, { recursive: true });
  for (const name of ['assets', 'css', 'js', 'favicon.svg']) {
    fs.cpSync(path.join(web, name), path.join(output, name), {
      recursive: true,
      filter: source => source !== artifactSource && !source.split(path.sep).some(part => part.endsWith('-qa')),
    });
  }
  // Static hosting serves the same legacy sticker URLs as the Node gateway.
  for (const [oldUrl, currentUrl] of referenceStickerAssetAliases) {
    fs.copyFileSync(path.join(output, currentUrl), path.join(output, oldUrl));
  }
  const artifactOutput = path.join(output, SEO_ARTIFACT_DIR);
  fs.mkdirSync(artifactOutput, { recursive: true });
  for (const [name, html] of documents) fs.writeFileSync(path.join(artifactOutput, name), html);
  fs.writeFileSync(path.join(output, 'index.html'), shell);
  fs.writeFileSync(path.join(output, 'robots.txt'), robotsText());
  fs.writeFileSync(path.join(output, 'sitemap.xml'), sitemapXml());
  fs.writeFileSync(path.join(output, '.htaccess'), htaccess);
  for (const name of ['api-relay.php', 'request-headers.php', 'relay-config.php', 'gift-share.php', 'mail-relay.php']) {
    fs.copyFileSync(path.join(deployment, name), path.join(output, name));
  }
  console.log('Đã tạo dist/hostinger-public từ mã nguồn và cấu hình Hostinger có quản lý phiên bản.');
  console.log('Đây là bản build local; lệnh này không upload hoặc triển khai lên website.');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  buildHostinger();
}
