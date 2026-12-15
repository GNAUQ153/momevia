import assert from 'node:assert/strict';

// Khởi đầu ở Phong thư, bảng cài đặt đang mở. Trả về đúng trạng thái đó sau kiểm tra.
export async function checkMobileTools(studio) {
  const page = studio.page();
  const panel = studio.locator('.cs-panel');
  const panelHeight = (await panel.boundingBox()).height;
  const view = await studio.locator('.cs-canvas__view').boundingBox();
  const zoom = await studio.locator('.cs-zoom').boundingBox();
  assert(zoom && zoom.y >= view.y + view.height - 1, 'Thanh thu phóng nằm ngoài khung phong thư');
  assert(await studio.locator('.cs-tool--close').isHidden(), 'Không mời đóng phong thư đang đóng');
  const pager = studio.locator('.cs-rail-page');
  await pager.click();
  await page.waitForFunction(() => globalThis.document.querySelector('.cs-rail').scrollLeft > 0);
  assert.equal(await studio.locator('.cs-rail__item[data-tab="envelope"]').getAttribute('aria-current'), 'true', 'Xem các công cụ khác không đổi tab');
  const last = studio.locator('.cs-rail-page[data-end]');
  if (!await last.count()) await pager.click();
  await last.click();
  await page.waitForFunction(() => globalThis.document.querySelector('.cs-rail').scrollLeft === 0);
  const dragHead = async dy => {
    const head = await panel.locator('.cs-panel__head').boundingBox();
    const y = head.y + 12;
    await page.mouse.move(head.x + head.width / 2, y);
    await page.mouse.down();
    await page.mouse.move(head.x + head.width / 2, y + dy, { steps: 4 });
    await page.mouse.up();
  };
  await dragHead(-80);
  await page.waitForFunction(initial => {
    const sheet = globalThis.document.querySelector('.cs-studio[data-panel-tall] .cs-panel');
    return sheet && sheet.getBoundingClientRect().height > initial;
  }, panelHeight);
  await dragHead(80);
  await page.waitForFunction(initial => {
    const sheet = globalThis.document.querySelector('.cs-studio:not([data-panel-tall]) .cs-panel');
    return sheet && Math.abs(sheet.getBoundingClientRect().height - initial) < 1;
  }, panelHeight);
}
