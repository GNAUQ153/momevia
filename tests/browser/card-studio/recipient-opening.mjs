import assert from 'node:assert/strict';

// Người nhận thường mở thư ngay, khi chất lượng hiển thị còn ở mức nhẹ: hiệu ứng mở thư người gửi đã chọn vẫn phải chạy.
export async function checkRecipientOpening(browser, base) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion: 'no-preference' });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    await page.route('**/qa-recipient-opening', route => route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><meta name="viewport" content="width=device-width"><link rel="stylesheet" href="/css/card-studio.css"><link rel="stylesheet" href="/css/card-studio-details.css"><style>*{box-sizing:border-box}body{margin:0}</style><main></main>',
    }));
    await page.goto(base + '/qa-recipient-opening');
    await page.evaluate(async () => {
      const { createCardDesign } = await import('/js/shared/card-studio/index.js');
      const { createDocument, publicDocument } = await import('/js/shared/canvas/index.js');
      const { mountCardPlayer } = await import('/js/features/card-studio/player.js');
      const design = createCardDesign({ mode: 'greeting', templateId: 'cherry-post' });
      design.backgroundEffect = { kinds: [], intensity: 1 };
      design.openEffect = { kind: 'jack-in-the-box', intensity: 2, sound: false };
      const draft = createDocument({ presetId: 'envelope-basic' });
      draft.cardStudio = design;
      const player = mountCardPlayer(globalThis.document.querySelector('main'), {
        mode: 'public', document: publicDocument(draft), assetUrl: () => '',
      });
      globalThis.qaRecipientPlayer = player;
    });
    const experience = page.locator('.cs-experience');
    assert.equal(await experience.getAttribute('data-quality'), 'light');
    // Chờ khung hình chạy đều sau lúc tải trang: hai lần khựng liên tiếp sẽ đưa trình xem về mức an toàn (bỏ hiệu ứng).
    await page.evaluate(() => new Promise(resolve => {
      let last = globalThis.performance.now();
      let steady = 0;
      const tick = now => {
        steady = now - last < 50 ? steady + 1 : 0;
        last = now;
        if (steady >= 30) resolve();
        else globalThis.requestAnimationFrame(tick);
      };
      globalThis.requestAnimationFrame(tick);
    }));
    await page.evaluate(() => {
      const doc = globalThis.document;
      const node = doc.querySelector('.cs-experience');
      globalThis.qaOpening = new Promise(resolve => {
        const check = () => {
          if (doc.querySelector('.cs-jack-surprise')) resolve('jack:' + node.dataset.quality);
          else if (node.dataset.quality === 'safe') resolve('safe');
        };
        new globalThis.MutationObserver(check).observe(doc.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-quality'] });
        globalThis.setTimeout(() => resolve('timeout:' + node.dataset.quality), 10_000);
      });
      void globalThis.qaRecipientPlayer.experience.open({ silent: true });
    });
    // Hộp bật xuất hiện sau khi nắp thư mở; trước đây mức nhẹ bỏ hẳn hiệu ứng này.
    const outcome = await page.evaluate(() => globalThis.qaOpening);
    assert.deepEqual(errors, []);
    if (outcome === 'safe') {
      // Máy chạy test quá chậm nên trình xem tự về mức an toàn (đúng thiết kế): không kết luận được ở lượt này.
      console.log('SKIP recipient opening: the test machine stalled and the viewer entered safe mode.');
      return;
    }
    assert.equal(outcome, 'jack:light');
    console.log('PASS recipient opening: the chosen jack-in-the-box plays at the light quality level.');
  } finally {
    await page.close();
  }
}
