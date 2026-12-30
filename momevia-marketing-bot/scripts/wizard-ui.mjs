import assert from 'node:assert/strict';

const groupOne = 'Nhóm thử nghiệm';
const groupTwo = 'Nhóm thử nghiệm thứ hai';
const draftText = 'Nhóm bạn họp lớp đã tốt nghiệp';
const discardedText = 'Nội dung chưa lưu của nhóm thứ nhất';
const endpoint = '/api/auth/admin/marketing/action';

export async function exerciseHandoff({ page, app, unlock, capture, calls, confirmInTelegram, loseFinalizeResponse, verifyIsolation }) {
  const field = id => page.locator('#' + id);
  const schedule = () => app.sql.prepare('SELECT active,scan,scan_minutes,rev FROM schedules').get();
  const ownDrafts = () => app.sql.prepare("SELECT field FROM settings_drafts WHERE user LIKE 'web:%' ORDER BY field").all().map(row => row.field);
  const step = number => page.locator(`#wizard-step[data-step="${number}"][aria-busy="false"]`).waitFor();
  const move = async (id, number) => { await field(id).click(); await step(number); };
  const receive = async (id, action) => {
    const [response] = await Promise.all([
      page.waitForResponse(response => response.url().endsWith(endpoint) && response.request().postDataJSON()?.action === action),
      field(id).click(),
    ]);
    assert.equal(response.status(), 200, action);
    return { input: response.request().postDataJSON(), output: await response.json() };
  };

  await unlock();
  await move('wizard-open', 1);
  for (const number of [2, 3, 4, 5]) await move('wizard-next', number);
  assert.equal(await field('sendEnabled').locator('option:checked').textContent(), 'Không');
  const rules = field('wizard-step').locator('details[data-more="schedule-rules"]');
  await rules.locator('summary').click();
  const daily = rules.locator('[data-field="dailyRule"]');
  await field('dailyRule').selectOption({ label: 'Chọn mốc' });
  const removeTimes = daily.getByRole('button', { name: /Bỏ giờ/ });
  while (await removeTimes.count() > 1) await removeTimes.last().click();
  await daily.getByLabel('Giờ địa phương 1', { exact: true }).fill('08:30');
  for (const day of await daily.getByRole('checkbox').all()) await day.uncheck();
  await move('wizard-next', 6);
  const incomplete = await receive('wizard-preview', 'preview');
  assert.equal(incomplete.output.items.find(item => item.key === 'dailyRule').status, 'invalid');
  assert.ok(!schedule());
  await move('wizard-back', 5);
  for (const day of ['Thứ Hai', 'Thứ Tư', 'Thứ Sáu']) await daily.getByLabel(day).check();
  await field('sendEnabled').selectOption({ label: 'Có' });
  await move('wizard-next', 6);
  const preview = await receive('wizard-preview', 'preview');
  assert.equal(preview.input.changes.find(change => change.key === 'dailyRule').value, '08:30 1,3,5');
  assert.equal(preview.output.impact.next.length, 3);
  for (const date of preview.output.impact.next) await field('wizard').getByText(new RegExp(date)).waitFor();
  await field('wizard').getByText(/phần tin chờ có thể phải hủy/i).waitFor();
  assert.ok(!schedule());
  await capture('wizard-schedule-preview-vi');
  await field('wizard').locator('input[data-choice="schedule:dailyRule"]').uncheck();
  await field('wizard').locator('input[data-choice="schedule:sendEnabled"]').uncheck();
  await move('wizard-back', 5);
  await field('scanEnabled').selectOption({ label: 'Có' });
  await field('scanMinutes').fill('20');
  await move('wizard-next', 6);
  await receive('wizard-preview', 'preview');
  await field('wizard').getByText(/cần xác nhận riêng/i).first().waitFor();
  assert.ok(await field('wizard-apply').isDisabled());
  assert.ok(!schedule());
  await receive('wizard-draft', 'draft');
  await field('wizard-handoff-schedule').waitFor();
  assert.deepEqual(ownDrafts(), ['scanEnabled', 'scanMinutes']);
  const { input: first } = await receive('wizard-handoff-schedule', 'handoff');
  assert.deepEqual(first.changes.map(item => item.key).sort(), ['scanEnabled', 'scanMinutes']);
  await field('wizard').getByText(/chờ quản trị xác nhận/i).waitFor();
  assert.ok(!(await page.content()).includes(first.operation));
  assert.ok(!schedule());
  await capture('wizard-handoff-pending-vi');
  await receive('wizard-handoff-cancel-schedule', 'cancel');
  await field('wizard').getByText(/đã hủy yêu cầu/i).waitFor();
  assert.deepEqual(ownDrafts(), ['scanEnabled', 'scanMinutes']);
  assert.ok(!schedule());
  const { input: request } = await receive('wizard-handoff-schedule', 'handoff');
  assert.notEqual(request.operation, first.operation);
  await field('wizard').getByText(/chờ quản trị xác nhận/i).waitFor();
  await confirmInTelegram(request.operation);
  assert.ok(!schedule());
  await receive('wizard-handoff-check-schedule', 'read');
  await field('wizard').getByText(/đã xác nhận trên Telegram/i).waitFor();
  await capture('wizard-handoff-confirmed-vi');
  loseFinalizeResponse();
  await field('wizard-finalize-schedule').evaluate(button => { button.click(); button.click(); });
  await field('wizard-result').waitFor();
  const applied = schedule();
  assert.equal(applied.active, 0);
  assert.equal(applied.scan, 1);
  assert.equal(applied.scan_minutes, 20);
  await receive('wizard-result', 'result');
  await field('wizard-operation').getByText(/đã áp dụng/i).first().waitFor();
  assert.deepEqual(schedule(), applied);
  assert.deepEqual(ownDrafts(), []);
  assert.equal(calls.filter(call => call.action === 'finalize').length, 1);
  await capture('wizard-handoff-done-vi');
  verifyIsolation();
  console.log('PASS · S43–47 Chromium · Biểu mẫu lịch, ba mốc xem trước, lưu nháp quét, hủy giữ nháp, xác nhận qua Telegram giả và đối soát mất ACK.');
}

export async function exerciseProbe({ page, app, unlock, capture, calls, probeCalls, loseProbeResponse, verifyIsolation }) {
  const field = id => page.locator('#' + id);
  const step = number => page.locator(`#wizard-step[data-step="${number}"][aria-busy="false"]`).waitFor();
  const move = async (id, number) => { await field(id).click(); await step(number); };
  const receive = (id, action) => Promise.all([
    page.waitForResponse(response => response.url().endsWith(endpoint) && response.request().postDataJSON()?.action === action),
    field(id).click(),
  ]).then(([response]) => response);
  const effects = () => Object.fromEntries(['ideas', 'ai_usage', 'trend_runs', 'schedules', 'settings_versions'].map(table =>
    [table, app.sql.prepare('SELECT count(*) n FROM ' + table).get().n]));
  const initial = effects();
  const external = probeCalls();
  await unlock();
  await move('wizard-open', 1);
  await move('wizard-next', 2);
  await move('wizard-next', 3);
  assert.equal(probeCalls(), external);
  assert.equal(calls.filter(call => call.action === 'probe').length, 0);
  await field('wizard').locator('details[data-more="missing"] summary').click();
  const missing = field('wizard').locator('details[data-more="missing"]');
  await missing.getByText(/chưa có hồ sơ|thiếu|chưa cho phép/i).first().waitFor();
  assert.equal(await missing.getByRole('button', { name: 'Thử kết nối đang lưu' }).count(), 0);
  await field('probe-rssMode').click();
  await field('wizard').getByText(/đúng vùng/i).first().waitFor();
  assert.equal(probeCalls(), external);
  await field('wizard').getByRole('button', { name: 'Hủy lượt thử' }).click();
  assert.equal(calls.filter(call => call.action === 'probe').length, 0);
  await field('probe-rssMode').click();
  loseProbeResponse();
  await field('wizard-probe-confirm').click();
  await field('wizard-result').waitFor();
  assert.equal(probeCalls(), external + 1);
  const receipt = await receive('wizard-result', 'result');
  assert.equal(receipt.status(), 200);
  await field('wizard-operation').getByText('Kết nối thành công, 0 mục').waitFor();
  assert.equal(await field('wizard-operation').getByText(/cần đối soát/i).count(), 0);
  assert.equal(probeCalls(), external + 1);
  assert.equal(calls.filter(call => call.action === 'probe').length, 1);
  await capture('wizard-source-empty-vi');
  await move('wizard-next', 4);
  await field('wizard-show-examples').click();
  const sample = field('wizard').locator('.wizard-sample');
  for (const channel of ['threads', 'facebook', 'instagram', 'carousel', 'reels', 'tiktok']) {
    assert.ok(await sample.locator(`[data-example="${channel}"]`).isVisible(), channel);
  }
  await sample.getByText(/chưa tạo nháp/i).waitFor();
  await sample.locator('details summary').click();
  await sample.getByText(/\/content Thiệp mời họp lớp/).waitFor();
  await sample.getByText(/\/ideas mine/).waitFor();
  const ai = field('wizard').locator('details[data-more="ai"]');
  await ai.locator('summary').click();
  await ai.getByText(/khóa AI|chưa kết nối Workers AI|mô hình|biểu giá|Google Trends RSS/i).last().waitFor();
  assert.equal(await ai.locator('#aiMode option[value="workers"]').count(), 0);
  assert.deepEqual(effects(), initial);
  assert.equal(probeCalls(), external + 1);
  await capture('wizard-compose-and-ai-vi');
  verifyIsolation();
  console.log('PASS · S33, S34, S40, S42 Chromium · Lý do nguồn/AI, thử RSS đúng đích và đối soát 0 mục, xem mẫu sáu định dạng và hướng dẫn tạo/mở nháp Telegram.');
}

export async function exerciseWizard({ page, app, unlock, capture, calls, versions,
  loseApplyResponse, setSecondGroup, verifyIsolation }) {
  const field = id => page.locator('#' + id);
  const inWizard = selector => field('wizard').locator(selector);
  const click = id => field(id).click();
  const selectGroup = label => field('groups').selectOption({ label });
  const step = number => page.locator(`#wizard-step[data-step="${number}"][aria-busy="false"]`).waitFor();
  const goal = name => inWizard(`[data-goal="${name}"]`).click();
  const advance = async number => { await click('wizard-next'); await step(number); };
  const back = async number => { await click('wizard-back'); await step(number); };
  const include = (section, key) => inWizard(`input[data-choice="${section}:${key}"]`);
  const writes = () => calls.filter(call => ['apply', 'draft'].includes(call.action));
  const drafts = () => app.sql.prepare('SELECT field,value FROM settings_drafts ORDER BY field,value').all()
    .map(row => ({ ...row }));
  const counts = () => app.sql.prepare("SELECT count(*) AS n FROM operations WHERE key LIKE 'web:%'").get().n;
  const respond = (id, action) => Promise.all([
    page.waitForResponse(response => response.url().endsWith(endpoint) && response.request().postDataJSON()?.action === action),
    click(id),
  ]).then(([response]) => response);

  async function open() {
    if (!await field('wizard').isVisible()) await click('wizard-open');
    await step(1);
  }

  async function reviewTelegram(value) {
    await goal('telegram');
    await field('telegramMode').selectOption(value);
    await advance(2);
    await advance(6);
  }

  async function preview(confirm = true) {
    assert.ok(await field('wizard-apply').isDisabled());
    const response = await respond('wizard-preview', 'preview');
    assert.equal(response.status(), 200);
    if (confirm) {
      await field('wizard-confirm').check();
      assert.equal(await field('wizard-apply').isEnabled(), true);
    }
    return { input: response.request().postDataJSON(), output: await response.json() };
  }

  function send(input) {
    return page.evaluate(async ({ endpoint, input }) => {
      const response = await fetch(endpoint, { method: 'POST', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) });
      return { status: response.status, output: await response.json() };
    }, { endpoint, input });
  }

  const base = versions();
  await unlock();
  assert.equal(await field('groups').isDisabled(), true);
  assert.ok(await field('groups').locator('option:checked').textContent() === groupOne);
  await open();
  await capture('wizard-telegram-vi');
  await goal('telegram');
  const callsBeforeTelegram = calls.length;
  await advance(2);
  await advance(6);
  assert.equal(await field('wizard-draft').count(), 0);
  assert.ok(calls.slice(callsBeforeTelegram).every(call => !['sources', 'ai', 'schedule'].includes(call.section)));
  assert.deepEqual(versions(), base);
  assert.equal(writes().length, 0);

  setSecondGroup(true);
  const afterSingle = calls.length;
  await unlock(true, true);
  assert.equal(await field('groups').isEnabled(), true);
  assert.equal(await field('groups').inputValue(), '');
  assert.equal(calls.slice(afterSingle).filter(call => call.action === 'read').length, 0);
  await selectGroup(groupOne);
  await open();
  await goal('content');
  const callsBeforeContent = calls.length;
  await advance(2);
  await advance(4);
  await field('audience').fill(discardedText);
  await selectGroup(groupTwo);
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Ở lại' }).click();
  assert.equal(await field('audience').inputValue(), discardedText);
  await selectGroup(groupTwo);
  await dialog.getByRole('button', { name: 'Bỏ phần sửa và rời đi' }).click();
  await open();
  assert.equal(await field('wizard').getByText(discardedText, { exact: true }).count(), 0);
  assert.equal(await field('audience').count(), 0);
  await field('wizard').getByText(/chưa được phép thay đổi/i).waitFor();
  await capture('wizard-missing-vi');
  assert.ok(calls.slice(callsBeforeContent).every(call => !['sources', 'ai', 'schedule'].includes(call.section)));
  assert.equal(writes().length, 0);
  assert.deepEqual(versions(), base);
  console.log('PASS · S26, S27 · Chọn một hoặc nhiều nhóm, giữ hoặc bỏ thay đổi khi đổi nhóm, đường ngắn Telegram và nội dung.');

  setSecondGroup(true, true);
  await unlock(true, true);
  await selectGroup(groupOne);
  await open();
  const beforeReadOnly = calls.length;
  await selectGroup(groupTwo);
  await page.locator('#view h2').filter({ hasText: groupTwo }).waitFor();
  assert.equal(await field('wizard-open').count(), 0);
  assert.equal(await field('wizard').count(), 0);
  assert.equal(await field('sections').locator('option[value="connections"]').count(), 0);
  assert.ok(calls.slice(beforeReadOnly).every(call => call.action !== 'read' || call.section === 'overview'));
  console.log('PASS · S23 Chromium · Nhóm chỉ theo dõi xem tổng quan. Nhóm có quyền hồ sơ vẫn vào hướng dẫn khi thiếu quyền Telegram.');

  await selectGroup(groupOne);
  await open();
  await goal('content');
  await advance(2);
  await advance(4);
  await field('audience').fill(draftText);
  await advance(6);
  assert.equal((await respond('wizard-draft', 'draft')).status(), 200);
  await field('wizard').getByText(/đã lưu nháp/i).first().waitFor();
  assert.deepEqual(drafts(), [{ field: 'audience', value: JSON.stringify(draftText) }]);
  assert.deepEqual(versions(), base);

  await unlock(true, true);
  await selectGroup(groupOne);
  await open();
  await goal('all');
  await advance(2);
  await advance(3);
  await click('wizard-skip');
  await step(4);
  assert.equal(await field('audience').inputValue(), '');
  await inWizard('[data-use="audience"]').click();
  assert.equal(await field('audience').inputValue(), draftText);
  await field('audience').fill('Chỉnh riêng trong phiên');
  await back(3);
  await advance(4);
  assert.equal(await field('audience').inputValue(), 'Chỉnh riêng trong phiên');
  await unlock(true, true);
  await selectGroup(groupOne);
  await open();
  await goal('content');
  await advance(2);
  await advance(4);
  assert.equal(await field('audience').inputValue(), '');
  await inWizard('[data-use="audience"]').click();
  assert.equal(await field('audience').inputValue(), draftText);
  assert.equal(writes().length, 1);
  assert.deepEqual(versions(), base);
  console.log('PASS · S28 · Bỏ qua và quay lại giữ lựa chọn trong phiên, xác thực lại khôi phục nháp đã lưu của đúng người.');

  await unlock(true, true);
  await selectGroup(groupOne);
  await open();
  await reviewTelegram('authorized');
  const first = await preview();
  await capture('wizard-preview-vi');
  await include('connections', 'telegramMode').uncheck();
  assert.equal(await field('wizard-confirm').count(), 0);
  assert.ok(await field('wizard-apply').isDisabled());
  await include('connections', 'telegramMode').check();
  await preview();
  await back(2);
  await back(1);
  await field('telegramMode').selectOption('preview');
  await advance(2);
  await advance(6);
  assert.equal(await field('wizard-confirm').count(), 0);
  assert.ok(await field('wizard-apply').isDisabled());
  const { input, output } = first;
  assert.notEqual(input.context, output.context);
  const prepare = changes => ({ ...input, action: 'apply', operation: crypto.randomUUID(), changes });
  assert.equal((await send(prepare(input.changes))).status, 409);
  const changed = input.changes.map(change => ({ ...change, value: 'preview' }));
  assert.equal((await send({ ...prepare(changed), context: output.context })).status, 409);
  assert.deepEqual(versions(), base);
  console.log('PASS · S29 · Sửa giá trị và bỏ chọn xóa xác nhận. Worker từ chối context đọc và nội dung đã đổi.');

  await unlock(true, true);
  await selectGroup(groupOne);
  await open();
  await goal('all');
  await advance(2);
  await advance(3);
  await advance(4);
  await inWizard('details[data-more="profile"] summary').click();
  const values = {
    audience: draftText, tone: 'Thân thiện', goal: 'Mời dự họp lớp', industry: 'Sự kiện nhỏ',
    brand: 'Thiệp họp lớp mẫu', resources: 'Điện thoại', templates: 'Gặp lại nhau',
    seconds: '15', people: '2', budgetVnd: '0', deadline: '2027-01-02', competitors: 'Thiệp đơn giản',
  };
  for (const [key, value] of Object.entries(values)) await field(key).fill(value);
  await field('face').selectOption({ label: 'Không' });
  await advance(5);
  await field('scanMinutes').fill('30');
  await advance(6);
  await field('wizard').getByText(/13\s*\/\s*12/).first().waitFor();
  assert.ok(await field('wizard-preview').isDisabled());
  assert.ok(await field('wizard-draft').isDisabled());
  await include('profile', 'competitors').uncheck();
  const batch = await preview();
  assert.equal(batch.input.section, 'profile');
  assert.equal(batch.input.changes.length, 12);
  assert.equal((await respond('wizard-apply', 'apply')).status(), 200);
  await field('wizard').getByText(/đã áp dụng/i).first().waitFor();
  assert.equal(versions().filter(row => Object.hasOwn(values, row.field) || row.field === 'face').length, 12);
  assert.equal(versions().some(row => ['competitors', 'scanMinutes'].includes(row.field)), false);
  await field('wizard').getByText(/cần xác nhận riêng/i).first().waitFor();
  await include('profile', 'competitors').waitFor();
  assert.ok(!(await include('profile', 'competitors').isChecked()));
  await field('wizard-batch').selectOption('schedule');
  assert.ok(await field('wizard-apply').isDisabled());
  assert.equal((await respond('wizard-draft', 'draft')).status(), 200);
  await field('wizard').getByText(/đã lưu nháp/i).first().waitFor();
  assert.ok(drafts().some(row => row.field === 'scanMinutes' && row.value === '30'));
  assert.equal(versions().some(row => row.field === 'scanMinutes'), false);
  console.log('PASS · S30 · Tối đa 12 thay đổi mỗi lô, nhóm trường chờ xác nhận riêng và phần chưa chọn vẫn hiện.');

  await unlock(true, true);
  await selectGroup(groupOne);
  await open();
  const beforeApply = writes().length;
  const expectedOperations = counts() + 1;
  await reviewTelegram('authorized');
  await preview();
  loseApplyResponse();
  await field('wizard-apply').evaluate(button => { button.click(); button.click(); });
  await field('wizard-result').waitFor();
  assert.equal(counts(), expectedOperations);
  const committed = versions();
  assert.equal((await respond('wizard-result', 'result')).status(), 200);
  await field('wizard').getByText(/đã áp dụng/i).first().waitFor();
  assert.deepEqual(versions(), committed);

  await unlock(true, true);
  await selectGroup(groupOne);
  await open();
  await reviewTelegram('preview');
  await preview();
  loseApplyResponse();
  await click('wizard-apply');
  await field('wizard-result').waitFor();
  await unlock(true, true);
  await selectGroup(groupOne);
  await open();
  assert.equal((await respond('wizard-result', 'result')).status(), 200);
  await field('wizard').getByText(/đã áp dụng/i).first().waitFor();
  assert.equal(counts(), expectedOperations + 1);
  assert.equal(writes().length - beforeApply, 2);
  assert.ok(drafts().some(row => row.field === 'scanMinutes'));
  await capture('wizard-done-vi');
  console.log('PASS · S31 · Hai lần bấm và mất ACK, đối soát cả trong phiên và sau xác thực lại, mỗi mã thao tác chỉ ghi một lần.');

  await unlock(true, true);
  await selectGroup(groupOne);
  await open();
  await goal('all');
  await advance(2);
  await advance(3);
  await advance(4);
  await field('tone').fill('Giữ lựa chọn khi đổi giao diện');
  for (const width of [320, 375, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    for (const lang of ['en', 'vi']) {
      await click('lang');
      assert.equal(await page.locator('html').getAttribute('lang'), lang);
      for (const theme of ['dark', 'light']) {
        if (await page.locator('html').getAttribute('data-theme') !== theme) await click('theme');
        assert.equal(await page.locator('html').getAttribute('data-theme'), theme);
        assert.equal(await field('tone').inputValue(), 'Giữ lựa chọn khi đổi giao diện');
        assert.match(await field('wizard-step').getByRole('heading', { level: 2 }).innerText(), lang === 'vi' ? /nội dung/i : /content/i);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        assert.ok(overflow <= 1, `${lang}/${theme}: tràn ${overflow} px ở ${width}`);
        await field('wizard-next').focus();
        await page.keyboard.press('Shift+Tab');
        assert.ok(await page.evaluate(() => document.activeElement.matches(':focus-visible') &&
          getComputedStyle(document.activeElement).outlineStyle !== 'none'));
        await page.keyboard.press('Tab');
        assert.equal(await field('wizard-next').evaluate(node => node === document.activeElement), true);
      }
      if (width === 375 && lang === 'en') await capture('wizard-content-en-mobile');
    }
  }
  await page.keyboard.press('Enter');
  await step(5);
  await field('wizard-next').focus();
  await page.keyboard.press('Enter');
  await step(6);
  await field('wizard').getByText(/Giữ lựa chọn khi đổi giao diện/).waitFor();
  assert.equal(writes().length - beforeApply, 2);
  verifyIsolation();
  console.log('PASS · S32 · VI/EN và sáng/tối ở 320/375/768/1280 px, có focus bằng bàn phím và giữ dữ liệu đang nhập.');
}
