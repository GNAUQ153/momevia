import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';

const trialPath = '/create/confetti?mode=trial';
const designsPath = '/api/designs/designs';

export async function runExploreGuestTrial(base, { owner, other }) {
  const origin = new URL(base).origin;
  assert.match(origin, /^http:\/\/(?:127\.0\.0\.1|localhost):\d+$/, 'Use a local synthetic fixture');
  assert(owner?.id && other?.id && owner.id !== other.id && [owner, other].every(actor => actor.email?.endsWith('@example.test')),
    'Use two existing synthetic fixture accounts');
  const channel = process.env.BROWSER_CHANNEL || (process.platform === 'win32' ? 'msedge' : undefined);
  const browser = await chromium.launch({ headless: true, channel });
  let phase = 'reading the existing fixture accounts';
  try {
    const password = 'SyntheticOnly123';
    const context = await browser.newContext({ viewport: { width: 1280, height: 960 }, reducedMotion: 'reduce' });
    await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    const page = await context.newPage();
    const askIdentity = async email => {
      const response = await context.request.post(base + '/api/auth/login', { headers: { origin }, data: { email, password } });
      assert.equal(response.status(), 200, 'Synthetic account switch must succeed');
    };
    const designs = async () => {
      const response = await context.request.get(base + designsPath + '?limit=1000');
      assert.equal(response.status(), 200, 'The active account must be able to list its drafts');
      const { designs, nextOffset } = await response.json();
      assert.equal(nextOffset, null, 'The fixture should fit in one result page');
      return new Set(designs.map(design => design.id));
    };
    const equalIds = (left, right) => left.size === right.size && [...left].every(id => right.has(id));
    await askIdentity(other.email);
    const otherBefore = await designs();
    await context.clearCookies();
    const matches = (url, route) => url.pathname + url.search === route;
    const field = key => page.locator(`[data-trial-binding="${key}"]`);
    const trial = page.locator('.guest-trial-content');
    const action = trial.locator('.guest-trial-actions .btn--dark');
    const savedFields = { recipientName: 'QA-R7', senderName: 'QA-S7', message: 'QA-M7 — ă â ê ô ơ ư đ' };
    async function confirm(click) {
      const accepted = page.waitForEvent('dialog').then(async dialog => {
        const intendedAccount = dialog.type() === 'confirm' && dialog.message().includes(owner.email);
        await dialog.accept();
        assert(intendedAccount, 'Confirmation must show the intended active account');
      });
      await Promise.all([click(), accepted]);
    }

    phase = 'discovering Confetti as a guest';
    await page.goto(base + '/explore');
    const offer = page.locator('[data-explore-trial] a');
    await offer.waitFor();
    assert((await offer.getAttribute('href')) === trialPath, 'Explore must point to the supported trial');
    const evidence = process.env.MOMEVIA_JOURNEY_EVIDENCE;
    if (evidence) {
      await mkdir(evidence, { recursive: true });
      await offer.screenshot({ path: path.join(evidence, 'trial-explore-button.png') });
    }
    await offer.click();
    await page.waitForURL(url => matches(url, trialPath));

    phase = 'editing and checking the three preview fields';
    await action.waitFor();
    assert.equal(await trial.locator('[data-trial-binding]').count(), 3);
    assert.equal(await trial.locator('input[type=file]').count(), 0);
    const scene = page.locator('.gift-runtime-scene-select');
    await scene.selectOption('scene-surprise');
    for (const [key, value] of Object.entries(savedFields)) await field(key).fill(value);
    await page.waitForFunction(values => {
      const stage = globalThis.document.querySelector('.gift-runtime-stage');
      return globalThis.document.querySelector('.gift-runtime-scene-select')?.value === 'scene-surprise' &&
        values.every(value => stage?.textContent.includes(value));
    }, Object.values(savedFields));
    if (evidence) await trial.screenshot({ path: path.join(evidence, 'trial-three-fields.png'),
      mask: Object.keys(savedFields).map(field) });

    phase = 'following the real sign-in and return';
    await action.click();
    const login = page.locator('#email-login-form');
    await login.locator('[name=email]').fill(owner.email);
    await login.locator('[name=password]').fill(password);
    await login.locator('[type=submit]').click();
    await page.waitForURL(url => matches(url, trialPath));
    await action.waitFor();
    const authenticated = await (await context.request.get(base + '/api/auth/me')).json();
    assert(authenticated.user?.id === owner.id, 'The editor must return in the intended account');
    for (const [key, value] of Object.entries(savedFields)) {
      assert((await field(key).inputValue()) === value, 'Sign-in must preserve the edited fields');
    }
    const ownerBefore = await designs();

    phase = 'dropping the successful create response';
    let first;
    const intercepted = '**' + designsPath;
    await page.route(intercepted, async route => {
      if (route.request().method() !== 'POST' || first) return route.continue();
      const payload = route.request().postDataJSON();
      const response = await route.fetch({ maxRedirects: 0 });
      const result = await response.json();
      first = { payload, status: response.status(), id: result.design?.id };
      await route.abort('connectionfailed');
    });
    const failedResponse = page.waitForEvent('requestfailed', {
      predicate: request => request.method() === 'POST' && new URL(request.url()).pathname === designsPath,
    });
    await confirm(() => action.click());
    await failedResponse;
    assert(first?.status === 201 && first.id, 'The create must commit before its response is dropped');
    const committed = await designs();
    const expected = new Set([...ownerBefore, first.id]);
    assert(expected.size === ownerBefore.size + 1 && equalIds(committed, expected), 'The server must add one confirmed draft');

    phase = 'checking the wrong account against the pending save';
    await askIdentity(other.email);
    await page.reload();
    await trial.locator('a[href="/studio"]').waitFor();
    assert.equal(await trial.locator('[data-trial-binding], button').count(), 0, 'The trial must remain locked for the other account');
    const denied = await context.request.post(base + designsPath, { headers: { origin }, data: first.payload });
    assert.equal(denied.status(), 409, 'The server must reject a pending save from the wrong account');
    assert.equal((await context.request.get(base + designsPath + '/' + first.id)).status(), 404);
    assert(equalIds(await designs(), otherBefore), 'The other account must keep exactly its existing drafts');

    phase = 'retrying and verifying the persisted draft';
    await askIdentity(owner.email);
    await page.reload();
    const retried = page.waitForRequest(request => request.method() === 'POST' && new URL(request.url()).pathname === designsPath);
    await confirm(() => trial.locator('button').click());
    assert(JSON.stringify((await retried).postDataJSON()) === JSON.stringify(first.payload), 'Retry must retain the same mutation and body');
    await page.waitForURL(url => matches(url, '/design/' + first.id + '?mode=quick'));
    await page.locator('.editor-workspace.is-quick').waitFor();
    assert(equalIds(await designs(), expected), 'Retry must reuse the same draft and preserve the existing drafts');
    const response = await context.request.get(base + designsPath + '/' + first.id);
    assert.equal(response.status(), 200);
    const { design } = await response.json();
    assert(design.source.templateId === 'confetti' && Object.entries(savedFields).every(([key, value]) =>
      design.document.bindings[key].value === value), 'The sole persisted draft must retain all reviewed fields');
  } catch (error) {
    if (error instanceof assert.AssertionError) throw error;
    throw new Error(`Guest trial browser check failed while ${phase} (${error.name}).`);
  } finally {
    await browser.close();
  }
  console.log('PASS guest trial browser: Explore, three fields, sign-in return, wrong-account denial and one committed draft across retry.');
}
