import assert from 'node:assert/strict';

export async function selectHeaderLocale(page, value) {
  const control = page.locator('#site-header [data-locale-select]');
  await control.waitFor();
  assert.equal(await page.locator('[data-locale-select]').count(), 1);
  await control.selectOption(value);
  await page.waitForFunction(locale => globalThis.document.documentElement.lang === locale, value);
}

// Các hộp thoại giữ focus. Đổi từ header của tab khác kiểm tra đồng bộ khi đang thao tác.
export async function selectLocaleFromOtherTab(page, value) {
  const preferences = await page.context().newPage();
  try {
    await preferences.goto(new URL('/about', page.url()).href);
    await selectHeaderLocale(preferences, value);
  } finally {
    await preferences.close();
  }
  await page.waitForFunction(locale => globalThis.document.documentElement.lang === locale, value);
}
