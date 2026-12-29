import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, mkdirSync, writeFileSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  auditCssStyle,
  auditMonitoredCss,
  listStylesheets,
  monitoredStylesheets,
} from '../../../../scripts/quality/check-css-style.mjs';

const project = fileURLToPath(new URL('../../../../', import.meta.url));

test('Toàn bộ stylesheet nguồn không còn khai báo dồn dòng hoặc duplicate property', () => {
  const results = auditMonitoredCss(project);
  assert.deepEqual(results.map(result => result.file), monitoredStylesheets);
  assert.ok(results.length > 0);
  assert.deepEqual(results.flatMap(result => result.errors), []);
  assert.ok(results.reduce((count, result) => count + result.declarationCount, 0) > 2200);
  assert.ok(monitoredStylesheets.includes('gift-runtime.css'));
  assert.ok(monitoredStylesheets.includes('auth-pages.css'));
  assert.ok(monitoredStylesheets.includes('card-openings/chapter-keepsakes.css'));
});

test('Bộ kiểm tra phát hiện CSS viết dồn dòng và trùng thuộc tính cùng rule', () => {
  const css = '.sample { color: red; color: blue; padding: 10px; }';
  const { errors } = auditCssStyle(css, 'fixture.css');
  assert.ok(errors.some(error => error.includes('trùng trong cùng rule')));
  assert.ok(errors.some(error => error.includes('khai báo CSS trên một dòng')));
  assert.ok(errors.some(error => error.includes('chung một dòng')));
});

test('Không báo trùng selector có chủ ý tại các breakpoint khác nhau', () => {
  const css = [
    '.sample {',
    '  color: red;',
    '}',
    '@media (max-width: 600px) {',
    '  .sample {',
    '    color: blue;',
    '  }',
    '}',
  ].join('\n');
  assert.deepEqual(auditCssStyle(css).errors, []);
});

test('Không đọc dấu chấm phẩy trong chuỗi, URL hoặc comment như khai báo mới', () => {
  const css = [
    '/* content: red; background: green; */',
    '.icon {',
    '  content: "hello; { world }";',
    '  background-image: url("data:image/svg+xml;charset=utf-8,%3Csvg%3E%3C/svg%3E");',
    '}',
  ].join('\n');
  assert.deepEqual(auditCssStyle(css).errors, []);
});

test('Không bỏ qua dấu ngoặc CSS không cân bằng', () => {
  const { errors } = auditCssStyle('.sample {\n  display: flex;\n');
  assert.ok(errors.some(error => error.includes('chưa đóng')));
});

test('Thiết kế mobile tăng độ đọc của nút, trạng thái và dành khoảng an toàn khi cuộn', () => {
  const styles = name => readFileSync(new URL(`../../../../web/css/${name}`, import.meta.url), 'utf8');
  assert.match(styles('admin-library.css'), /\.library-admin__badge\s*\{[^}]*font-size: 0\.8125rem;/);
  assert.match(styles('admin-library.css'), /\.library-admin__save-bar\s*\{\s*bottom: 5px;\s*padding-bottom: max\(8px, env\(safe-area-inset-bottom\)\);/);
  assert.match(styles('editor-conflict-review.css'), /\.conflict-review__row-status\s*\{[^}]*font-size: 0\.875rem;/);
});

test('npm run check kiểm tra CSS qua audit kỹ thuật', () => {
  const pkg = JSON.parse(readFileSync(new URL('../../../../package.json', import.meta.url), 'utf8'));
  assert.match(pkg.scripts.check, /\bnpm run check:technical\b/);
  assert.equal(pkg.scripts['check:technical'], 'node scripts/quality/audit-technical.mjs --built');
  assert.doesNotMatch(pkg.scripts.check, /check-css-style\.mjs/);
});

test('Phát hiện stylesheet trong thư mục con và bỏ qua liên kết thư mục', () => {
  const root = mkdtempSync(join(tmpdir(), 'momevia-css-'));
  try {
    const css = join(root, 'web', 'css');
    const section = join(css, 'cards', 'openings');
    mkdirSync(section, { recursive: true });
    writeFileSync(join(css, 'base.css'), '.base {\n  color: blue;\n}\n');
    writeFileSync(join(section, 'new.css'), '.new { color: red; }');
    writeFileSync(join(section, 'README.txt'), 'ignored');
    symlinkSync(section, join(css, 'linked'), 'junction');

    assert.deepEqual(listStylesheets(root), ['base.css', 'cards/openings/new.css']);
    const [base, nested] = auditMonitoredCss(root);
    assert.deepEqual(base.errors, []);
    assert.match(nested.errors[0], /^cards\/openings\/new\.css:1: /);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('Kiểm tra descriptor @font-face, giữ phân biệt hoa thường của custom property', () => {
  const css = '@font-face {\n  font-family: Test;\n  src: url(test.woff2);\n}\n:root {\n  --Foo: 1;\n  --foo: 2;\n}';
  assert.equal(auditCssStyle(css).declarationCount, 4);
  assert.deepEqual(auditCssStyle(css).errors, []);
  assert.ok(auditCssStyle('@font-face { src: url(a); src: url(b); }').errors.some(e => e.includes('trùng')));
});
