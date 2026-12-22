import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import vi from '../../../../web/assets/locales/vi.json' with { type: 'json' };
import en from '../../../../web/assets/locales/en.json' with { type: 'json' };
import { createCardDesign, detailPageElements, pageViewCard, validateCardStudio } from '../../../../web/js/shared/card-studio/index.js';
import { cardResourceUses } from '../../../../web/js/shared/card-studio/managed-resources.js';
import { CardView, readableInk } from '../../../../web/js/features/card-studio/render/card.js';
import { keepsakeBlocks } from '../../../../web/js/shared/card-studio/details/keepsake-blocks.js';
import { renderUtility } from '../../../../web/js/features/card-studio/render/paper/utilities.js';
import { editDetailElement } from '../../../../web/js/shared/card-studio/layout/detail-pages.js';

function setup(t) {
  const dom = new JSDOM('<html lang="vi"></html>');
  const previous = globalThis.document;
  globalThis.document = dom.window.document;
  t.after(() => { globalThis.document = previous; dom.window.close(); });
}

test('Both languages keep a field and a sample for each editable keepsake slot', () => {
  for (const locale of [vi, en]) {
    for (const [kind, block] of Object.entries(keepsakeBlocks)) {
      for (const section of ['fields', 'sample']) {
        const lines = locale['cardStudio.keepsake.' + section + '.' + kind].split('\n');
        assert.equal(lines.length, block.copy.length, kind);
        assert(lines.every(line => line.trim()));
      }
    }
  }
});

test('Detail paper and part fonts survive a round trip without changing the original paper', t => {
  setup(t);
  const design = createCardDesign({ mode: 'invitation' });
  const original = structuredClone(design.card);
  const elements = detailPageElements('date', { design, copy: key => vi[key] });
  const timer = elements.find(item => item.props.kind === 'countdown').props;
  timer.font = 'sans';
  timer.partFonts = { title: 'display', numbers: 'arial', units: 'grotesk' };
  design.pages = [{ id: 'main', title: '' }, { id: 'dates', title: 'Dates', card: { ...design.card, elements }, detailTheme: 'iris' }];
  design.replyCard = { partFonts: { labels: 'georgia' } };
  const saved = JSON.parse(JSON.stringify(design));
  validateCardStudio(saved);
  const card = pageViewCard(saved, 'dates');
  assert.equal(card.detailTheme, 'iris');
  assert.deepEqual(saved.card, original);
  const fonts = cardResourceUses(saved).map(ref => ref.id);
  for (const token of ['display', 'arial', 'grotesk', 'georgia']) assert(fonts.includes('font-' + token));
  const view = new CardView({ text: element => element.props.text, editing: true });
  const sheet = view.render({ ...saved, card });
  assert(sheet.querySelector('.cs-detail-paper'));
  assert(!sheet.querySelector('[data-countdown-at]'));
  assert.match(sheet.querySelector('.cs-utility__count').style.fontFamily, /Arial/);
  assert.match(sheet.querySelector('.cs-utility__cell small').style.fontFamily, /Bricolage/);
  assert.match(sheet.querySelector('.cs-utility--countdown strong').style.fontFamily, /Fraunces/);
  delete saved.pages[1].detailTheme;
  assert.equal(pageViewCard(saved, 'dates').paper, original.paper);
  view.render(saved);
  assert(!sheet.hasAttribute('data-detail-theme'));
  assert(!sheet.querySelector('.cs-detail-paper'));
  timer.partFonts.numbers = 'invalid';
  assert.throws(() => validateCardStudio(design), /partFonts.numbers/);
  timer.partFonts = { month: 'arial' };
  assert.throws(() => validateCardStudio(design), /partFonts.month/);
  delete timer.partFonts;
  design.pages[0].detailTheme = 'iris';
  assert.throws(() => validateCardStudio(design), /detailTheme/);
});

test('Linked pages track main paper and typography while individual overrides stay local', () => {
  const design = createCardDesign({ templateId: 'editorial-noir', mode: 'invitation', copy: key => vi[key] ?? '' });
  const elements = detailPageElements('invitation', { design, copy: key => vi[key] });
  const page = { id: 'linked', title: 'Test', detailTheme: 'main', card: { ...design.card, elements } };
  design.pages = [{ id: 'main', title: '' }, page];
  const heading = design.card.elements.find(item => item.props.binding === 'recipientName');
  const body = design.card.elements.find(item => item.props.binding === 'message');
  const view = () => pageViewCard(design, page.id);
  Object.assign(design.card, { paper: '#352049', gradient: { end: '#574050', angle: 45 },
    texture: 'grain', material: 'linen', border: 'fine', pattern: 'dots', borderColor: '#ded487' });
  Object.assign(heading.props, { font: 'georgia', color: '#edd891' });
  body.props.font = 'arial';
  for (const key of ['paper', 'gradient', 'texture', 'material', 'pattern', 'border', 'borderColor'])
    assert.deepEqual(view()[key], design.card[key]);
  const [, title, divider, note] = view().elements;
  assert.equal(title.props.font, 'georgia');
  assert.equal(title.props.color, '#edd891');
  assert.equal(divider.props.stroke, '#ded487');
  assert.equal(note.props.font, 'arial');
  editDetailElement(elements[1], item => { item.props.font = 'grotesk'; }, 'font');
  editDetailElement(elements[3], item => { item.props.color = '#874553'; }, 'color');
  Object.assign(heading.props, { font: 'sans', color: '#efeabc' });
  body.props.font = 'display';
  assert.equal(view().elements[1].props.font, 'grotesk');
  assert.equal(view().elements[1].props.color, '#efeabc');
  assert.equal(view().elements[3].props.color, '#874553');
  assert.equal(view().elements[3].props.font, 'display');
  assert.equal(view().elements[5].followEvent, true);
  page.detailTheme = 'iris';
  assert.notEqual(view().paper, design.card.paper);
  assert.equal(view().elements[3].props.color, '#874553');
  page.detailTheme = 'main';
  validateCardStudio(JSON.parse(JSON.stringify(design)));
  elements[2].followFont = 'title';
  assert.throws(() => validateCardStudio(design), /followFont/);
});

test('Response labels keep readable ink on light, dark and intermediate papers', () => {
  const light = hex => [.2126, .7152, .0722].reduce((sum, factor, index) => {
    const v = parseInt(hex.slice(1 + index * 2, 3 + index * 2), 16) / 255;
    return sum + factor * (v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
  }, .05);
  for (const paper of ['#302a45', '#ffffff', '#777777', '#ff66cc', '#fff8e9']) {
    for (const ink of ['#4d4555', '#fff7ee', paper]) {
      const fg = light(readableInk(ink, paper)), bg = light(paper);
      assert(Math.max(fg, bg) / Math.min(fg, bg) >= 4.5);
    }
  }
  assert.equal(readableInk('#ffeedd', '#302a45'), '#ffeedd');
});

test('Custom quiz answer and messages round trip while malformed options and other utility types are rejected', t => {
  setup(t);
  const design = createCardDesign({ mode: 'invitation' });
  const props = { kind: 'four-choice-quiz', correctAnswer: '0', correctText: 'Bravo!', retryText: 'Try again' };
  design.card.elements.push({ id: 'quiz1', type: 'utility', x: 20, y: 20, width: 540, height: 490, rotation: 0, props });
  validateCardStudio(JSON.parse(JSON.stringify(design)));
  const root = renderUtility(props, { interactive: true }).shadowRoot;
  for (const [index, message] of [[3, 'Try again'], [0, 'Bravo!']]) {
    root.querySelector('[data-q="' + index + '"]').click();
    assert.equal(root.querySelector('#result').textContent, message);
  }
  props.correctAnswer = '4';
  assert.throws(() => validateCardStudio(design), /correctAnswer/);
  props.kind = 'calendar';
  props.correctAnswer = '1';
  assert.throws(() => validateCardStudio(design), /correctAnswer/);
});

test('Schedule lines, local times, map actions and RSVP use the same utility renderer', t => {
  setup(t);
  const options = { interactive: true, event: { date: '2030-12-24', time: '18:00', place: 'Room A' } };
  const schedule = renderUtility({ kind: 'schedule', text: '17:30 · Welcome\n\nDinner' }, options);
  assert.equal(schedule.querySelectorAll('li').length, 2);
  assert.equal(schedule.querySelector('li strong').textContent, '17:30');
  assert.equal(schedule.querySelector('li:last-child').textContent, 'Dinner');
  const clock = renderUtility({ kind: 'countdown' }, options);
  assert.equal(clock.querySelector('time').dateTime, '2030-12-24T11:00:00.000Z');
  const map = renderUtility({ kind: 'map', display: 'button' }, options);
  assert.equal(new URL(map.querySelector('a').href).searchParams.get('query'), 'Room A');
  let opened = false;
  const rsvp = renderUtility({ kind: 'rsvp', text: 'Join' }, { ...options, onRsvp: () => { opened = true; } });
  rsvp.querySelector('button').click();
  assert(opened);
});
