import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildLocalizedHtml } from './localized-html.mjs';
import { checkLocales } from '../quality/check-locales.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const source = path.join(root, 'node_modules/qrcode-generator/dist/qrcode.mjs');
const target = path.join(root, 'web/js/vendor/qrcode.js');
checkLocales();
fs.mkdirSync(path.dirname(target), { recursive: true });
fs.copyFileSync(source, target);
console.log('Built local QR module (qrcode-generator 2.0.4, MIT).');
// Ảnh bìa kho mẫu (web/assets/basic-templates) đã gỡ cùng kho mẫu.
buildLocalizedHtml();

await import('./recipient-vendor.mjs');

// Đóng gói Moveable (Transform Engine) và PixiJS (hạt của Animation Engine) thành ESM cục bộ kèm thông báo bản quyền.
await import('./moveable-vendor.mjs');
await import('./pixi-vendor.mjs');
await (await import('./client-bundles.mjs')).buildClientBundles();
