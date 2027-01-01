import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { chromium } from 'playwright';
import { encodeWav } from '../../../web/js/shared/canvas/resources/audio-pcm.js';

export async function checkLiveEditor(base, account) {
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || undefined });
  try {
    const contexts = await Promise.all([browser.newContext(), browser.newContext({
      viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true,
    })]);
    const errors = [];
    const [a, b] = await Promise.all(contexts.map(async context => {
      const login = await context.request.post(base + '/api/auth/login', { data: account });
      assert.equal(login.status(), 200);
      const page = await context.newPage();
      page.setDefaultTimeout(10000);
      page.on('pageerror', error => errors.push(error.message));
      return page;
    }));
    const created = await a.request.post(base + '/api/designs/designs', { data: {
      source: { kind: 'blank' }, presetId: 'envelope-basic', editor: 'card', cardTemplate: 'cherry-post',
      title: 'Bản đầu', mutationId: randomUUID(),
    } });
    assert.equal(created.status(), 201);
    const { design } = await created.json();
    const path = base + '/api/designs/designs/' + design.id;
    const anonymous = await browser.newContext();
    assert.equal((await anonymous.request.get(path + '/changes?after=1')).status(), 401);
    await anonymous.close();
    const read = async () => (await (await a.request.get(path)).json()).design;
    const editor = base + '/design/' + design.id;
    const title = page => page.locator('.editor-title');
    const saved = page => page.locator('.editor-save-status[data-tone=saved]').waitFor();
    const waitTitle = (page, value) => page.waitForFunction(expected =>
      globalThis.document.querySelector('.editor-title')?.value === expected, value);
    const changes = [];
    b.on('response', async response => {
      if (response.url().includes('/changes?') && response.ok()) changes.push(await response.json().catch(() => null));
    });
    await Promise.all([a, b].map(async page => {
      await page.goto(editor);
      await waitTitle(page, design.title);
    }));
    await title(a).fill('Máy tính');
    await waitTitle(b, 'Máy tính');
    await title(b).fill('Điện thoại');
    await waitTitle(a, 'Điện thoại');
    assert(changes.some(change => change?.operations?.some(op => op.path[0] === 'title')));
    console.log('PASS Bidirectional live operations across two independent browser contexts');

    const text = 'Đang nhập liên tục trên máy tính';
    await title(a).selectText();
    const typing = title(a).pressSequentially(text, { delay: 75 });
    await b.waitForFunction(expected => {
      const value = globalThis.document.querySelector('.editor-title').value;
      return value.length > 1 && value !== expected && expected.startsWith(value);
    }, text);
    await typing;
    await waitTitle(b, text);
    console.log('PASS Changes arrive mid-typing without waiting for blur or a pause');

    await a.locator('.cs-rail__item[data-tab="card"]').click();
    await a.locator('.cs-editor .cs-el--text').first().click();
    const content = a.locator('.cs-panel textarea').first();
    await content.waitFor();
    const mirrored = b.locator('.cs-editor .cs-el--text').first();
    await b.locator('.cs-rail__item[data-tab="card"]').click();
    await mirrored.waitFor();
    // Hold the first write from each browser until both have been prepared
    // from the very same base revision. Neither client can see a prior ACK.
    const gate = Promise.withResolvers();
    const revisions = [];
    for (const page of [a, b]) {
      await page.route(path + '/save', async route => {
        revisions.push(route.request().postDataJSON().expectedRevision);
        if (revisions.length === 2) gate.resolve();
        await gate.promise;
        await route.continue();
      }, { times: 1 });
    }
    await Promise.all([content.fill('Cùng chỉnh sửa'), title(b).fill('Gửi từ điện thoại')]);
    await waitTitle(a, 'Gửi từ điện thoại');
    await b.locator('.cs-editor .cs-el--text').filter({ hasText: 'Cùng chỉnh sửa' }).first().waitFor();
    await Promise.all([saved(a), saved(b)]);
    assert.equal(revisions.length, 2);
    assert.equal(revisions[0], revisions[1]);
    const concurrent = await read();
    assert.equal(concurrent.title, 'Gửi từ điện thoại');
    assert(JSON.stringify(concurrent.document).includes('Cùng chỉnh sửa'));
    console.log('PASS Simultaneous writes from the same revision converge on both screens');

    await contexts[0].setOffline(true);
    await content.fill('Chúc bạn luôn vui!');
    await title(b).fill('Tên từ điện thoại');
    await saved(b);
    await contexts[0].setOffline(false);
    await waitTitle(a, 'Tên từ điện thoại');
    await saved(a);
    const combined = await read();
    assert.equal(combined.title, 'Tên từ điện thoại');
    assert(JSON.stringify(combined.document).includes('Chúc bạn luôn vui!'));
    console.log('PASS Offline text and concurrent title converge after reconnect');

    await contexts[1].setOffline(true);
    await title(b).fill('Bản B');
    await title(a).fill('Bản A');
    await saved(a);
    await contexts[1].setOffline(false);
    await b.locator('[data-editor-action="keep-local"]').click();
    await waitTitle(a, 'Bản B');
    assert.equal((await read()).title, 'Bản B');
    assert.deepEqual(errors, []);
    console.log('PASS Overlapping edits wait for an explicit choice and propagate it');

    // Đĩa than nằm cùng các món kèm theo trong nhóm Vật phẩm.
    await a.locator('.cs-rail__item[data-tab="enclosures"]').click();
    await a.locator('[data-sub-tab="sound"]').click();
    const audio = Buffer.from(encodeWav(new Float32Array(88200)));
    await a.locator('[data-packet-upload="record"]').setInputFiles({ name: 'recording.wav', mimeType: 'audio/wav', buffer: audio });
    await a.getByText('Đã kèm âm thanh của bạn.', { exact: true }).waitFor();
    const audioTitle = a.locator('.cs-panel').getByRole('textbox', { name: 'Tiêu đề', exact: true });
    const audioTitleSave = a.waitForResponse(response => response.url() === path + '/save' &&
      response.request().postDataJSON().document.cardStudio.items.record?.title === 'Bài của tụi mình');
    await audioTitle.fill('Bài của tụi mình');
    const audioAck = await audioTitleSave;
    assert.equal(audioAck.status(), 200, await audioAck.text());
    assert.equal((await read()).document.cardStudio.items.record.title, 'Bài của tụi mình');
    console.log('PASS Audio attachment title saves while live editing is enabled');
  } finally { await browser.close(); }
}
