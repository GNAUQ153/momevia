import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const root = new URL('../../', import.meta.url);
const read = relative => readFileSync(fileURLToPath(new URL(relative, root)), 'utf8');

test('One foreground cover has a fixed artboard and a bounded teaser stage', () => {
  const css = read('web/css/open-me-website.css');
  const block = css.match(/\.is-home \.open-me-stack\s*\{([^}]+)\}/);
  assert.ok(block, 'Artwork có vùng bố cục riêng');
  assert.match(block[1], /min-height:\s*0/);
});

test('Browser regression measures the Card Studio hero and December artwork without hiding page overflow', () => {
  const browserTest = read('tests/browser/home.mjs');
  assert.match(browserTest, /\[data-hero-card\] \.cs-env/);
  assert.match(browserTest, /\.landing-season__art \.cs-env/);
  assert.match(browserTest, /documentElement\.scrollWidth\), width/);
  assert.doesNotMatch(read('web/css/open-me-website.css'), /(?:html|body)\s*\{[^}]*overflow[^:]*:\s*(?:hidden|clip)/);
});
