import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const packageRoot = path.join(root, 'node_modules/moveable');
const target = path.join(root, 'web/js/vendor/moveable.mjs');
const license = path.join(packageRoot, 'LICENSE');

// Moveable là Transform Engine của vùng thiết kế chính (web/js/engines/transform). Gói thành một file ESM cục bộ, không dùng CDN.
if (!fs.existsSync(path.join(packageRoot, 'package.json'))) {
  console.log('Moveable chưa cài: npm install --save-exact moveable@0.53.0');
} else {
  if (!fs.existsSync(license)) throw new Error('Thiếu giấy phép Moveable trong npm package.');
  const { version } = JSON.parse(fs.readFileSync(path.join(packageRoot, 'package.json'), 'utf8'));
  const shim = path.join(root, 'scripts/build/moveable-styled.mjs');
  await build({
    absWorkingDir: root,
    stdin: { contents: "export { default } from 'moveable';", resolveDir: root, loader: 'js' },
    bundle: true, format: 'esm', minify: true, target: 'es2022', legalComments: 'eof', logLevel: 'warning',
    outfile: target,
    // CSS của tay cầm nạp qua constructable stylesheet thay cho thẻ <style> nội tuyến (xem moveable-styled.mjs).
    plugins: [{
      name: 'moveable-csp-styles',
      setup(api) {
        api.onResolve({ filter: /^css-styled$/ }, () => ({ path: shim }));
      },
    }],
  });
  const bundled = fs.readFileSync(target, 'utf8');
  if (/createElement\(["']style["']\)/.test(bundled)) throw new Error('Moveable vẫn chèn thẻ <style> nội tuyến; kiểm tra plugin moveable-csp-styles.');
  fs.copyFileSync(license, path.join(root, 'web/js/vendor/MOVEABLE_LICENSE.txt'));
  console.log(`Built local Moveable ${version} ESM bundle (MIT).`);
}
