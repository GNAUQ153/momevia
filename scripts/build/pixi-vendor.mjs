import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const packageRoot = path.join(root, 'node_modules/pixi.js');
const lib = path.join(packageRoot, 'lib').replaceAll('\\', '/');
const target = path.join(root, 'web/js/vendor/pixi.mjs');
const license = path.join(packageRoot, 'LICENSE');

// PixiJS là lớp hạt nặng của Animation Engine (web/js/engines/particles).
// Chỉ gói phần cần cho hạt: WebGL renderer, Graphics (vẽ hình hạt) và ParticleContainer.
// Không lấy 'pixi.js' gốc vì nó kéo theo accessibility, events, text, assets (gấp đôi dung lượng).
// 'unsafe-eval/init' thay các hàm sinh mã bằng new Function, để PixiJS chạy được với CSP script-src 'self'.
const entry = `
import '${lib}/rendering/init.mjs';
import '${lib}/scene/graphics/init.mjs';
import '${lib}/scene/particle-container/init.mjs';
import '${lib}/unsafe-eval/init.mjs';
export { WebGLRenderer } from '${lib}/rendering/renderers/gl/WebGLRenderer.mjs';
export { Container } from '${lib}/scene/container/Container.mjs';
export { Graphics } from '${lib}/scene/graphics/shared/Graphics.mjs';
export { Particle } from '${lib}/scene/particle-container/shared/Particle.mjs';
export { ParticleContainer } from '${lib}/scene/particle-container/shared/ParticleContainer.mjs';
`;

if (!fs.existsSync(path.join(packageRoot, 'package.json'))) {
  console.log('PixiJS chưa cài: npm install --save-exact pixi.js@8.23.0');
} else {
  if (!fs.existsSync(license)) throw new Error('Thiếu giấy phép PixiJS trong npm package.');
  const { version } = JSON.parse(fs.readFileSync(path.join(packageRoot, 'package.json'), 'utf8'));
  await build({
    absWorkingDir: root,
    stdin: { contents: entry, resolveDir: root, loader: 'js' },
    bundle: true, format: 'esm', minify: true, target: 'es2022', legalComments: 'eof', logLevel: 'warning',
    outfile: target,
  });
  const bundled = fs.readFileSync(target, 'utf8');
  if (/createElement\(["']style["']\)/.test(bundled)) throw new Error('PixiJS chèn thẻ <style> nội tuyến; CSP style-src sẽ chặn.');
  if (/new Worker\(|createObjectURL\(/.test(bundled)) throw new Error('PixiJS dùng Worker/Blob URL; CSP không cho phép.');
  // Bản vá ghi đè _unsafeEvalCheck (khai báo + lời gọi + bản ghi đè = 3 lần); thiếu bản vá thì CSP chặn new Function.
  if ((bundled.match(/_unsafeEvalCheck/g) ?? []).length < 3) throw new Error('Thiếu bản vá unsafe-eval của PixiJS; CSP sẽ chặn new Function.');
  fs.copyFileSync(license, path.join(root, 'web/js/vendor/PIXI_LICENSE.txt'));
  console.log(`Built local PixiJS ${version} particle bundle (MIT).`);
}
