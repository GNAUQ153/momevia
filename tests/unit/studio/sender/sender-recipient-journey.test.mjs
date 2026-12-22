import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createGiftViews } from '../../../../web/js/pages/gifts.js';
import { translate, vi } from '../../../../web/js/shared/locale.js';
import en from '../../../../web/assets/locales/en.json' with { type: 'json' };

const translated = (dictionary, locale, key) => translate(dictionary, locale, key);

function views() {
  return createGiftViews({ state: { user: null, favorites: new Set() }, buttonLink: (url, label) => `<a href="${url}">${label}</a>` });
}

test('Sender share guide displays three localized steps without replacing invite privacy rules', () => {
  const source = fs.readFileSync(new URL('../../../../web/js/pages/gifts.js', import.meta.url), 'utf8');
  assert.match(source, /gift\.share\.guide\.label/);
  const enSteps = ['preview', 'copy', 'send'].map(key => translated(en, 'en', `gift.share.guide.${key}`));
  assert.deepEqual(enSteps, ['Preview your gift', 'Copy the right link', 'Send it personally']);
  assert.match(translated(en, 'en', 'gift.share.guide.hint'), /invitation link/);
  assert.match(source, /primaryInvited \? gift\.inviteUrl : gift\.url/);
});

test('All recipient and share guide messages have equivalent Vietnamese/English keys', () => {
  for (const key of Object.keys(en).filter(key => key.startsWith('gift.share.guide.'))) {
    assert(Object.hasOwn(vi, key), `Missing Vietnamese locale: ${key}`);
    assert.notEqual(translated(en, 'en', key), key);
    assert.notEqual(translated(vi, 'vi', key), key);
  }
});


test('Sender Studio has accessible content sections and a dedicated recent-draft action', () => {
  const views = createGiftViews({
    state: { user: { name: 'Tester' }, favorites: new Set() },
    buttonLink: (url, label) => `<a href="${url}">${label}</a>`,
  });
  const studio = views.dashboard();
  for (const section of ['sender-drafts', 'sender-gifts', 'sender-plans']) {
    assert.match(studio, new RegExp(`id="${section}" aria-labelledby="${section}-heading"`));
  }
  assert.match(studio, /data-studio-next-title/);
  assert.match(studio, /data-studio-resume data-link hidden/);
  assert.match(studio, /href="\/design\/new" data-link/);
  assert.doesNotMatch(studio, /<script>/);
  // Dải sale nằm trong khung nội dung của phần đầu trang; admin không có dải sale.
  assert.doesNotMatch(studio, /data-home-sale/);
  assert.match(views.dashboard(false, false, { sale: true }),
    /<section class="studio-space__hero"><div class="container"><div class="landing-sale-host landing-sale-host--page" data-home-sale hidden>/);
});

test('Sender share screen renders a three-step guide and preserves invitation-first URL', () => {
  const html = views().successPage({
    slug: 'gift-private', status: 'active',
    access: { open: 'invite' },
    url: 'http://127.0.0.1:4100/g/gift-private',
    inviteUrl: 'http://127.0.0.1:4100/g/gift-private?invite=test-token',
  });
  assert.match(html, /class="sender-share-guide" role="group"/);
  assert.equal((html.match(/<li><span aria-hidden="true">0[1-3]<\/span>/g) || []).length, 3);
  assert.match(html, /gift\.share\.guide\.hint/);
  assert.match(html, /id="share-link" data-copy-value readonly value="http:\/\/127\.0\.0\.1:4100\/g\/gift-private\?invite=test-token"/);
  assert.match(html, /gift\.share\.inviteNotice/);
  assert.doesNotMatch(html, /data-action="(?:social|story)-share"/);
  assert.doesNotMatch(html, /facebook\.com\/sharer/);
});

test('Social posts only use a regular, active link and hide restricted artwork', () => {
  const gift = { id: 'demo', slug: 'demo', url: 'https://example.test/g/demo', status: 'active',
    access: { open: 'link', send: 'invite' }, deliveryMode: 'single', inviteUrl: 'https://example.test/g/demo?invite=private' };
  const button = changes => views().successPage({ ...gift, ...changes }).match(/data-action="social-share"[^>]+/)?.[0];
  const story = changes => views().successPage({ ...gift, ...changes }).match(/data-action="story-share"[^>]+/)?.[0];
  assert.match(story({}), /data-id="demo"\s+data-value="https:\/\/example.test\/g\/demo" data-share-format="story"/);
  assert.doesNotMatch(story({}), /private|data-protected/);
  assert.match(views().successPage(gift), /social\.inviteReplies/);
  assert.match(views().successPage({ ...gift, access: { open: 'link', read: 'invite', send: 'link' } }), /social\.regularLink/);
  assert.doesNotMatch(views().successPage({ ...gift, inviteUrl: null }), /social-link-note/);
  assert.match(button({}), /data-value="https:\/\/example.test\/g\/demo"/);
  assert.doesNotMatch(button({}), /private|data-protected/);
  for (const settings of [{ passwordProtected: true }, { recipientMode: 'self' }, { deliveryMode: 'roster', recipientMode: 'list' }]) {
    assert.match(button(settings), /data-protected/);
    assert.match(story(settings), /data-protected/);
  }
  for (const settings of [{ status: 'expired' }, { status: 'revoked' }, { recipientMode: 'list' }, { url: gift.url + '?r=private' }]) {
    assert.equal(button(settings), undefined);
    assert.equal(story(settings), undefined);
  }
});
