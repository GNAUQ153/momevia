import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';

// A real profile restart keeps site storage but opens a fresh tab/session.
export async function runReplyAuthorBrowser({ base, ownerCookie, canvasSlug, ageReply }) {
  assert.match(base, /^http:\/\/(127\.0\.0\.1|localhost):\d+$/);
  const temp = await fs.realpath(os.tmpdir());
  const profiles = await fs.mkdtemp(path.join(temp, 'momevia-reply-profile-'));
  const channel = process.env.BROWSER_CHANNEL || (process.platform === 'win32' ? 'msedge' : undefined);
  let context, page, interaction = '', stage = 'preparing a private gift';
  async function openProfile(profile) {
    if (context) await context.close();
    context = await chromium.launchPersistentContext(path.join(profiles, profile), {
      channel, headless: true, viewport: { width: 390, height: 844 }, reducedMotion: 'reduce',
    });
    await context.route('**/*', r => new URL(r.request().url()).origin === base ? r.continue() : r.abort());
    const freshTab = await context.newPage();
    freshTab.setDefaultTimeout(15000);
    return freshTab;
  }
  async function openCanvas(page) {
    await page.goto(base + '/g/' + canvasSlug);
    await page.locator('.gift-runtime-envelope').click();
    await page.getByRole('button', { name: 'Đọc lời nhắn', exact: true }).click();
  }
  async function sendFromSheet(page, value) {
    await page.locator('.reply-step-launch:visible').click();
    const form = page.locator('dialog.reply-compose form');
    await form.locator('textarea[name=message]').fill(value);
    await form.locator('[type=submit]').click();
  }
  async function openOwn(page) {
    interaction = 'opening own replies';
    await page.locator('[data-own-replies-launch]:visible').click();
    const dialog = page.locator('[data-own-replies-dialog]');
    interaction = 'loading the stored reply';
    await dialog.locator('[data-own-reply-card]').first().waitFor();
    return dialog;
  }
  async function correct(page, original, replacement) {
    const dialog = await openOwn(page);
    const card = dialog.locator('[data-own-reply-card]');
    assert.equal(await card.count(), 1);
    await card.getByText(original, { exact: true }).waitFor();
    interaction = 'opening the edit form';
    await card.locator('[data-own-reply-edit]').click();
    await card.locator('textarea[name=message]').fill(replacement);
    interaction = 'saving the correction';
    await card.locator('[data-own-reply-save]').click();
    await dialog.getByText(replacement, { exact: true }).waitFor();
    return dialog;
  }
  async function ownerReplies(slug) {
    const res = await fetch(base + '/api/gifts/gifts/mine/' + slug + '/replies', { headers: { cookie: ownerCookie } });
    assert.equal(res.status, 200);
    return (await res.json()).replies;
  }
  try {
    const create = await fetch(base + '/api/gifts/gifts', {
      method: 'POST', headers: { origin: base, cookie: ownerCookie, 'content-type': 'application/json' },
      body: JSON.stringify({ templateId: 'sunny-wishes', recipientName: 'QA', senderName: 'QA', message: 'QA',
        idempotencyKey: randomUUID(), personalization: { version: 1, mode: 'self' },
        access: { open: 'link', send: 'link', read: 'sender' } }),
    });
    assert.equal(create.status, 201);
    const { gift } = await create.json();
    const url = base + '/g/' + gift.slug;
    const first = 'QA-1 ' + randomUUID(), updated = 'QA-2 ' + randomUUID();
    page = await openProfile('author');
    stage = 'submitting the private reply and dropping the acknowledgement';
    await page.goto(url);
    const gate = page.locator('[data-recipient-gate]');
    await gate.locator('input[name=cardName]').fill('QA');
    await gate.locator('button[type=submit]').click();
    await page.locator('[data-action=open-gift]').click();
    await page.locator('[data-action=reveal-gift]').click();
    const replyPath = '/api/gifts/gifts/' + gift.slug + '/replies';
    let committed;
    await page.route(u => u.pathname === replyPath, async route => {
      const result = await route.fetch();
      if (result.status() === 201) committed = (await result.json()).reply;
      await route.abort('failed');
    }, { times: 1 });
    const failed = page.waitForEvent('requestfailed', r => r.method() === 'POST' && new URL(r.url()).pathname === replyPath);
    await sendFromSheet(page, first);
    await failed;
    assert.ok(committed?.id, 'The original post must commit before the simulated network loss');
    assert.ok(await page.evaluate(() => Object.keys(globalThis.localStorage).some(k => k.startsWith('momevia:reply-self:'))),
      'The self-name receipt for the pending author proof must survive closing this tab');

    stage = 'recovering after closing the browser with a self-named recipient';
    page = await openProfile('author');
    await page.goto(url);
    interaction = 'waiting for the name gate';
    await page.locator('[data-recipient-gate]').waitFor();
    const dialog = await correct(page, first, updated);
    assert.ok(await page.locator('[data-recipient-gate]').isVisible(), 'Recovering a reply must leave guest identity unselected');
    const replies = await ownerReplies(gift.slug);
    assert.ok(replies.length === 1 && replies[0].id === committed.id && replies[0].createdAt === committed.createdAt &&
      replies[0].message === updated, 'Sender must see exactly the corrected, original reply');
    if (process.env.MOMEVIA_JOURNEY_EVIDENCE) {
      await fs.mkdir(process.env.MOMEVIA_JOURNEY_EVIDENCE, { recursive: true });
      await dialog.screenshot({ path: path.join(process.env.MOMEVIA_JOURNEY_EVIDENCE, 'reply-after-reopen.png'),
        mask: [dialog.locator('.own-reply-message')] });
    }

    stage = 'reading the private reply after the editing deadline';
    await ageReply(gift.id, committed.id);
    await page.reload();
    const expired = await openOwn(page);
    await expired.getByText(updated, { exact: true }).waitFor();
    assert.equal(await expired.locator('[data-own-reply-edit]').count(), 0);

    stage = 'recovering and correcting a Canvas reply after a browser restart';
    const canvasFirst = 'QA-C1 ' + randomUUID(), canvasUpdated = 'QA-C2 ' + randomUUID();
    await openCanvas(page);
    const delivered = page.waitForResponse(r => r.request().method() === 'POST' &&
      new URL(r.url()).pathname === '/api/gifts/gifts/' + canvasSlug + '/replies');
    await sendFromSheet(page, canvasFirst);
    assert.equal((await delivered).status(), 201);
    page = await openProfile('author');
    await openCanvas(page);
    await correct(page, canvasFirst, canvasUpdated);
    assert.equal((await ownerReplies(canvasSlug)).filter(reply => reply.message === canvasUpdated).length, 1);

    stage = 'clearing site data in the isolated author profile';
    await page.evaluate(() => globalThis.localStorage.clear());
    await page.goto(url);
    await page.locator('[data-recipient-gate]').waitFor();
    assert.equal(await page.locator('[data-own-replies-launch]').count(), 0);
    assert.ok((await ownerReplies(gift.slug)).some(reply => reply.id === committed.id && reply.message === updated));

    stage = 'opening the same link from a different browser profile';
    page = await openProfile('other');
    await page.goto(url);
    await page.locator('[data-recipient-gate]').waitFor();
    assert.equal(await page.locator('[data-own-replies-launch]').count(), 0);
    await page.locator('[data-recipient-gate] input[name=cardName]').fill('QA');
    await page.locator('[data-recipient-gate] button[type=submit]').click();
    await page.locator('[data-action=open-gift]').click();
    await page.locator('[data-action=reveal-gift]').click();
    const sent = page.waitForResponse(r => r.request().method() === 'POST' && new URL(r.url()).pathname === replyPath);
    await sendFromSheet(page, 'QA independent');
    assert.equal((await sent).status(), 201);
    const two = await ownerReplies(gift.slug);
    assert.ok(two.length === 2 && two.some(reply => reply.id === committed.id && reply.message === updated));
    console.log('PASS anonymous reply author: browser restart, lost acknowledgement, original Sender inbox, 24-hour read-only, cleared site data and independent same-name guest.');
  } catch (error) {
    // Report only booleans/counts. Browser errors and locators can contain the private link or message.
    const flags = await page?.evaluate(() => ({
      gate: !!globalThis.document.querySelector('[data-recipient-gate]'), launcher: !!globalThis.document.querySelector('[data-own-replies-launch]'),
      cards: globalThis.document.querySelectorAll('[data-own-reply-card]').length,
      proofs: Object.keys(globalThis.localStorage).filter(k => k.startsWith('momevia:reply-author:')).length,
      self: Object.keys(globalThis.localStorage).filter(k => k.startsWith('momevia:reply-self:')).length,
    })).catch(() => ({}));
    throw new Error(`Reply author browser check failed while ${stage}, ${interaction} (${error.name}). ${JSON.stringify(flags)}`);
  } finally {
    try { await context?.close(); }
    finally {
      if (path.dirname(await fs.realpath(profiles)) !== temp) throw new Error('Unexpected QA profile directory');
      await fs.rm(profiles, { recursive: true, force: true, maxRetries: 3 });
    }
  }
}
