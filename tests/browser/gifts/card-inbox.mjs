import assert from 'node:assert/strict';
import { chromium } from 'playwright';

// Hộp thư thiệp ẩn danh: chủ hộp thư tạo link, bạn bè mở /to/:code, viết thiệp, gửi ẩn danh; chủ hộp thư nhận thiệp không lộ tên.
export async function runCardInboxBrowser(base, ownerCookie, senderCookie, { screenshots } = {}) {
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || undefined });
  const errors = [];
  const open = async (cookie, width) => {
    const context = await browser.newContext({ viewport: { width, height: 860 }, reducedMotion: 'reduce' });
    if (cookie) await context.addCookies([cookie]);
    await context.addInitScript(() => globalThis.localStorage.setItem('momevia-locale', 'vi'));
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    page.on('pageerror', (error) => errors.push(error.message));
    return page;
  };
  const noScroll = async (page) =>
    assert.equal(
      await page.evaluate(() => globalThis.document.documentElement.scrollWidth),
      page.viewportSize().width,
      'Không có thanh cuộn ngang',
    );
  try {
    // Chủ hộp thư tạo hộp thư và mở ảnh story.
    const owner = await open(ownerCookie, 1280);
    await owner.goto(base + '/studio');
    await owner.locator('a[href="/studio/inbox"]').first().click();
    await owner.waitForURL('**/studio/inbox');
    const create = owner.locator('.inbox-studio__create');
    await create.locator('[name="displayName"]').fill('Ánh QA');
    await create.getByRole('button', { name: 'Tạo hộp thư', exact: true }).click();
    const link = await owner.locator('[data-inbox-link]').inputValue();
    const code = new URL(link).pathname.split('/').at(-1);
    assert.match(code, /^[a-z0-9]{10}$/);
    await owner.getByText('Chưa có thiệp nào.', { exact: false }).waitFor();
    await owner.getByRole('button', { name: 'Chia sẻ lên story', exact: true }).click();
    const poster = owner.locator('.inbox-poster');
    await poster.locator('canvas:not([hidden])').waitFor();
    await poster.locator('[data-save]:not([disabled])').waitFor();
    const size = await poster.locator('canvas').evaluate((canvas) => [canvas.width, canvas.height]);
    assert.equal(size[1] / size[0], 16 / 9, 'Ảnh story tỉ lệ 9:16');
    if (screenshots) await owner.screenshot({ path: screenshots + '/inbox-poster.png' });
    await owner.keyboard.press('Escape');
    await poster.waitFor({ state: 'detached' });
    await noScroll(owner);

    // Khách chưa đăng nhập thấy lời mời đăng nhập; trang công khai không lộ chủ hộp thư.
    const guest = await open(null, 390);
    await guest.goto(base + '/to/' + code);
    await guest.getByRole('heading', { name: 'Gửi Ánh QA một tấm thiệp ẩn danh' }).waitFor();
    await guest.getByRole('button', { name: 'Đăng nhập để gửi thiệp' }).waitFor();
    await noScroll(guest);
    await guest.goto(base + '/to/khongtonta1');
    await guest.getByRole('heading', { name: 'Không tìm thấy hộp thư này.' }).waitFor();

    // Bạn bè viết thiệp: mở Studio thiệp chúc, Xuất bản với hộp thư và ẩn danh đã chọn sẵn.
    const sender = await open(senderCookie, 390);
    await sender.goto(base + '/to/' + code);
    if (screenshots) await sender.screenshot({ path: screenshots + '/inbox-landing.png' });
    await sender.getByRole('button', { name: 'Viết thiệp ẩn danh' }).click();
    await sender.waitForURL(/\/design\//);
    const studio = sender.locator('.cs-studio');
    await studio.locator('.cs-env').first().waitFor();
    // Bỏ dở thiệp từ hộp thư rồi tạo thiệp thường trên cùng tab.
    const firstDraft = sender.url();
    await studio.locator('[data-editor-action="studio"]').click();
    await sender.waitForURL('**/studio');
    await sender.getByText('Tạo thiết kế mới', { exact: true }).first().click();
    await sender.getByText('Bắt đầu thiết kế', { exact: true }).first().click();
    await studio.locator('.cs-env').first().waitFor();
    assert.notEqual(sender.url(), firstDraft);
    await studio.locator('[data-editor-action="guide"]').click();
    await sender.locator('[data-step="content"]').click();
    await studio.locator('[data-card-binding="recipientName"]').fill('Lan');
    await studio.locator('[data-card-binding="senderName"]').fill('Bảo');
    await studio.locator('[data-card-binding="message"]').fill('Chúc Lan vui vẻ!');
    await studio.locator('[data-editor-action="publish"]').click();
    const ordinary = sender.locator('dialog.gift-access-dialog');
    await ordinary.waitFor();
    assert.equal(await ordinary.locator('.gift-access-inbox').count(), 0);
    assert.equal(await ordinary.getByRole('checkbox', { name: 'Gửi ẩn danh' }).isChecked(), false);
    await ordinary.locator('[data-access-back]').click();
    await sender.goto(firstDraft);
    await studio.locator('.cs-env').first().waitFor();
    // Thiệp trống còn thiếu Lời nhắn; tên người gửi không bắt buộc vì gửi ẩn danh.
    await studio.locator('[data-editor-action="publish"]').click();
    const missing = sender.locator('.cs-studio').getByRole('button', { name: 'Lời nhắn', exact: true });
    await missing.click();
    await sender.locator('.cs-panel textarea').fill('Chúc cậu một mùa đông thật ấm.');
    await studio.locator('.editor-save-status[data-tone="saved"]').waitFor();
    await studio.locator('[data-editor-action="publish"]').click();
    const dialog = sender.locator('dialog.gift-access-dialog');
    const deliver = dialog.getByRole('checkbox', { name: 'Gửi vào hộp thư của Ánh QA' });
    const anonymous = dialog.getByRole('checkbox', { name: 'Gửi ẩn danh' });
    assert.equal(await deliver.isChecked(), true);
    assert.equal(await anonymous.isChecked(), true);
    // Gửi vào hộp thư: chỉ link thường, không mật khẩu, không danh sách người nhận.
    assert.equal(await dialog.locator('.gift-delivery-mode').isVisible(), false);
    assert.equal(await dialog.locator('.gift-access-password').isVisible(), false);
    if (screenshots) await sender.screenshot({ path: screenshots + '/inbox-dialog.png' });
    await dialog.getByRole('combobox', { name: /^Gửi hồi đáp/ }).selectOption('link');
    await dialog.getByRole('combobox', { name: 'Đọc hồi đáp', exact: true }).selectOption('sender');
    await dialog.getByRole('button', { name: 'Xuất bản và lấy link' }).click();
    await sender.waitForURL(/\/success\//);
    await sender.getByText('Đã gửi thiệp vào hộp thư của Ánh QA.', { exact: true }).waitFor();
    assert.equal(
      await sender.evaluate(
        (id) =>
          Object.keys(globalThis.sessionStorage).some(
            (key) => key.startsWith('momevia:inbox-target:') && key.endsWith(':' + id),
          ),
        firstDraft.split('/').at(-1),
      ),
      false,
      'Đã gửi xong thì quên hộp thư đích',
    );

    // Chủ hộp thư thấy thiệp mới, người gửi được giấu tên.
    await owner.reload();
    const item = owner.locator('.inbox-item').first();
    await item.waitFor();
    assert.equal(await owner.locator('.inbox-item').count(), 1);
    await item.getByText('Từ: Một người giấu tên', { exact: true }).waitFor();
    assert.equal(await item.locator('.inbox-item__new').count(), 1);
    if (screenshots) await owner.screenshot({ path: screenshots + '/inbox-studio.png', fullPage: true });
    const cardUrl = await item.getByRole('link', { name: 'Mở thiệp' }).getAttribute('href');
    const card = await (
      await owner.request.get(base + '/api/gifts/gifts/' + new URL(cardUrl, base).pathname.split('/').at(-1))
    ).json();
    assert.equal(card.gift.senderName, 'Một người giấu tên');
    await noScroll(owner);
    assert.deepEqual(errors, []);
  } catch (error) {
    // Lỗi: chụp mọi trang đang mở để xem trạng thái giao diện.
    if (screenshots)
      for (const [index, page] of browser
        .contexts()
        .flatMap((context) => context.pages())
        .entries())
        await page.screenshot({ path: `${screenshots}/failure-${index}.png` }).catch(() => {});
    throw error;
  } finally {
    await browser.close();
  }
  console.log(
    'PASS  Hộp thư ẩn danh trên trình duyệt: tạo link, ảnh story, viết thiệp từ /to/:code, gửi ẩn danh vào hộp thư',
  );
}
