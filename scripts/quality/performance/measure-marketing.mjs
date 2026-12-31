#!/usr/bin/env node
// Đo hiệu năng phòng lab của trang chủ trên local; không dùng analytics từ bên thứ ba.
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import { marketingLabWarnings, normalizeMarketingMetrics, summarizeMarketingSamples } from './marketing-metrics.mjs';

const url = new URL(process.env.MOMEVIA_PERF_URL || 'http://127.0.0.1:4100/');
if (!['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) || !['http:', 'https:'].includes(url.protocol)) {
  throw new Error('Chỉ đo URL local (127.0.0.1/localhost/::1) để tránh gửi yêu cầu tới môi trường production.');
}
url.pathname = '/';
url.search = '';
url.hash = '';

// Từ 1 đến 5 lượt, mặc định 3 lượt để giảm ảnh hưởng của nhiễu đo.
const rawRuns = process.env.MOMEVIA_PERF_RUNS || '3';
if (!/^[1-5]$/.test(rawRuns)) throw new Error('MOMEVIA_PERF_RUNS phải từ 1 đến 5.');
const runs = Number(rawRuns);
const tag = process.env.MOMEVIA_PERF_TAG || '';
if (tag && !/^[a-z0-9_-]{1,32}$/.test(tag)) throw new Error('MOMEVIA_PERF_TAG chỉ gồm a-z, 0-9, gạch nối hoặc gạch dưới (tối đa 32 ký tự).');

const cases = [
  { name: 'mobile', width: 390, height: 844 },
  { name: 'laptop', width: 1024, height: 768 },
  { name: 'desktop', width: 1440, height: 900 },
];
const result = { kind: 'local-lab', schemaVersion: 2, generatedAt: new Date().toISOString(), url: url.origin, runsPerCase: runs, samples: [], summaries: [] };
const browser = await chromium.launch({ headless: true, channel: process.env.BROWSER_CHANNEL || undefined });
try {
  for (const locale of ['vi', 'en']) {
    for (const viewport of cases) {
      for (let run = 1; run <= runs; run += 1) {
        const context = await browser.newContext({
          viewport: { width: viewport.width, height: viewport.height },
          reducedMotion: 'no-preference',
          serviceWorkers: 'block',
        });
        try {
          // Observer được đăng ký trước khi ứng dụng chạy để không bỏ sót FCP/LCP/CLS.
          await context.addInitScript(language => {
            try { globalThis.localStorage.setItem('momevia-locale', language); } catch { /* Có thể bị chặn. */ }
            const state = { lcpMs: null, cls: 0, longTaskBlockingMs: 0 };
            globalThis.__momeviaLocalLab = state;
            const observe = (type, onEntry) => {
              try {
                const observer = new globalThis.PerformanceObserver(list => list.getEntries().forEach(onEntry));
                observer.observe({ type, buffered: true });
              } catch { /* Một số trình duyệt không cung cấp loại entry này. */ }
            };
            observe('largest-contentful-paint', entry => {
              state.lcpMs = entry.startTime;
              state.lcpElement = entry.element?.id ? `#${entry.element.id}` : entry.element?.localName ?? null;
              state.lcpUrl = entry.url;
            });
            observe('layout-shift', entry => { if (!entry.hadRecentInput) state.cls += entry.value; });
            observe('longtask', entry => { state.longTaskBlockingMs += Math.max(0, entry.duration - 50); });
          }, locale);
          const page = await context.newPage();
          const errors = [];
          page.on('pageerror', error => errors.push(error.message));
          const response = await page.goto(url.href, { waitUntil: 'domcontentloaded', timeout: 30000 });
          if (!response?.ok()) throw new Error(`Trang chủ trả HTTP ${response?.status() || 'unknown'}`);
          await page.locator('#home-title').waitFor({ state: 'visible', timeout: 10000 });
          await page.waitForTimeout(1600);
          const measured = await page.evaluate(() => {
            const navigation = globalThis.performance.getEntriesByType('navigation')[0];
            const paint = globalThis.performance.getEntriesByName('first-contentful-paint')[0];
            const lab = globalThis.__momeviaLocalLab || {};
            const html = globalThis.document.documentElement;
            const body = globalThis.document.body;
            const categories = { css: [], font: [], image: [], js: [], api: [] };
            const resources = globalThis.performance.getEntriesByType('resource');
            for (const entry of resources) {
              const url = new URL(entry.name);
              const pathname = url.pathname;
              if (url.origin !== globalThis.location.origin) continue;
              const category = pathname.startsWith('/api/') ? 'api'
                : /\.css$/.test(pathname) ? 'css'
                  : /\.woff2?$/.test(pathname) ? 'font'
                    : /\.m?js$/.test(pathname) ? 'js'
                      : (entry.initiatorType === 'img' || /\.(?:webp|svg|png|jpe?g|avif)$/.test(pathname)) ? 'image' : null;
              if (category) categories[category].push(entry);
            }
            const lcpImage = resources.find(entry => entry.name === lab.lcpUrl);
            const criticalPath = {
              htmlMs: navigation ? Math.round(navigation.responseEnd - navigation.requestStart) : null,
              domContentLoadedMs: navigation ? Math.round(navigation.domContentLoadedEventEnd) : null,
              lcpElement: lab.lcpElement ?? null,
              lcpAsset: lcpImage ? new URL(lcpImage.name).pathname : null,
              lcpResourceStartMs: lcpImage ? Math.round(lcpImage.startTime) : null,
              lcpResourceEndMs: lcpImage ? Math.round(lcpImage.responseEnd) : null,
              requests: Object.fromEntries(Object.entries(categories).map(([name, entries]) => {
                const slowest = entries.reduce((longest, current) => !longest || current.duration > longest.duration ? current : longest, null);
                return [name, {
                  count: entries.length,
                  transferBytes: entries.reduce((total, entry) => total + entry.transferSize, 0),
                  slowestMs: slowest ? Math.round(slowest.duration) : null,
                  lastResponseMs: entries.length ? Math.round(Math.max(...entries.map(entry => entry.responseEnd))) : null,
                }];
              })),
            };
            return {
              ttfbMs: navigation ? navigation.responseStart - navigation.requestStart : null,
              fcpMs: paint?.startTime ?? null,
              lcpMs: lab.lcpMs,
              cls: lab.cls,
              longTaskBlockingMs: lab.longTaskBlockingMs,
              overflowPx: Math.max(Math.max(html.scrollWidth, body?.scrollWidth || 0) - globalThis.innerWidth, 0),
              criticalPath,
            };
          });
          const metrics = normalizeMarketingMetrics(measured);
          const sample = {
            locale, viewport: viewport.name, width: viewport.width, height: viewport.height, run,
            ...metrics, warnings: marketingLabWarnings(metrics), pageErrors: errors, criticalPath: measured.criticalPath,
          };
          result.samples.push(sample);
          console.log(`${locale.padEnd(2)} ${viewport.name.padEnd(7)} #${run} FCP=${sample.fcpMs ?? 'N/A'}ms LCP=${sample.lcpMs ?? 'N/A'}ms CLS=${sample.cls ?? 'N/A'} overflow=${sample.overflowPx ?? 'N/A'}px`);
        } finally {
          await context.close();
        }
      }
    }
  }
} finally {
  await browser.close();
}
result.summaries = summarizeMarketingSamples(result.samples);
const output = path.resolve(`dist/reports/marketing-lab${tag ? `-${tag}` : ''}.json`);
fs.mkdirSync(path.dirname(output), { recursive: true });
fs.writeFileSync(output, JSON.stringify(result, null, 2) + '\n');
console.log('Tổng hợp median/p75 theo VI/EN và viewport:');
for (const group of result.summaries) {
  const lcp = group.metrics.lcpMs;
  const cls = group.metrics.cls;
  console.log(`${group.locale} ${group.viewport}: LCP median=${lcp.median ?? 'N/A'}ms, p75=${lcp.p75 ?? 'N/A'}ms, CLS median=${cls.median ?? 'N/A'}, lỗi JS=${group.pageErrors}, lượt tràn=${group.overflowRuns}`);
}
console.log(`Đã ghi báo cáo local: ${output}`);
console.log('Lưu ý: số đo lab không thay thế Core Web Vitals người dùng thật và chưa đo INP.');
if (result.samples.some(sample => sample.pageErrors.length || sample.warnings.includes('horizontal-overflow'))) process.exitCode = 1;
