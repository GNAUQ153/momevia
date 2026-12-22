import assert from 'node:assert/strict';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import { countdownTarget, createCountdown } from '../../../../web/js/shared/card-studio/countdown.js';
import { createCardDesign, envelopeLayers, setEnvelopeLayers, validateCardStudio } from '../../../../web/js/shared/card-studio/index.js';
import { cardResourceUses } from '../../../../web/js/shared/card-studio/managed-resources.js';
import { countdownTicket } from '../../../../web/js/features/card-studio/render/inserts.js';
import { updateCardCountdowns } from '../../../../web/js/features/card-studio/render/paper/utilities.js';

const timer = { kind: 'countdown', dateTime: '2028-02-29T00:00', offset: '+05:30', font: 'display',
  color: '#582137', paper: '#fff3e3', title: 'Ngày hẹn', message: 'Mở quà nhé!' };

test('Countdown stores a single instant independent of the local time zone', () => {
  const now = Date.parse('2026-12-28T18:30Z');
  const item = createCountdown(now);
  assert.equal(item.dateTime, '2027-01-05T01:30');
  assert.equal(countdownTarget(item), now + 7 * 86400000);
  assert.equal(countdownTarget(timer), Date.parse('2028-02-28T18:30Z'));
  assert.equal(countdownTarget({ ...timer, offset: '-03:30' }), Date.parse('2028-02-29T03:30Z'));
});

test('Countdown survives the Card Studio round trip and participates in font and layer controls', () => {
  const design = createCardDesign();
  design.items.countdown = { ...timer, rotation: 10, x: 5, y: -3 };
  setEnvelopeLayers(design, ['countdown', 'card']);
  const saved = JSON.parse(JSON.stringify(design));
  validateCardStudio(saved);
  assert.deepEqual(saved.items.countdown, design.items.countdown);
  assert.equal(envelopeLayers(saved)[0].key, 'countdown');
  assert(cardResourceUses(saved).some(ref => ref.id === 'font-display' && ref.key === 'countdownFont'));
  for (const patch of [{ dateTime: '2027-02-29T00:00' }, { dateTime: '2027-03-01T24:00' }, { dateTime: '' },
    { offset: '+25:00' }, { offset: undefined }, { font: 'invisible' }, { paper: 'invalid' }, { message: 'a'.repeat(401) }]) {
    saved.items.countdown = { ...timer, ...patch };
    assert.throws(() => validateCardStudio(saved), /countdown/);
  }
  delete saved.items.countdown;
  saved.card.elements.push({ id: 'timer1', type: 'utility', x: 0, y: 0, width: 460, height: 210, rotation: 0,
    props: { kind: 'countdown', dateTime: timer.dateTime, color: timer.color, font: timer.font } });
  validateCardStudio(saved);
});

test('Countdown refreshes elapsed seconds from the target and finishes at zero', t => {
  const dom = new JSDOM('<html lang="vi"></html>');
  const previous = globalThis.document;
  globalThis.document = dom.window.document;
  t.after(() => { globalThis.document = previous; dom.window.close(); });
  const at = countdownTarget(timer);
  for (const compact of [true, false]) {
    const ticket = countdownTicket(timer, compact);
    const digits = () => [...ticket.querySelectorAll('[data-unit]')].map(node => node.textContent);
    assert.match(ticket.style.fontFamily, /Fraunces/);
    assert.equal(updateCardCountdowns(ticket, at - 93784000), true);
    assert.deepEqual(digits(), ['01', '02', '03', '04']);
    updateCardCountdowns(ticket, at - 1);
    assert.deepEqual(digits(), ['00', '00', '00', '01']);
    assert(!ticket.classList.contains('is-finished'));
    for (const now of [at, at + 5000]) {
      assert.equal(updateCardCountdowns(ticket, now), false);
      assert.deepEqual(digits(), ['00', '00', '00', '00']);
      assert(ticket.classList.contains('is-finished'));
      assert.equal(ticket.querySelector('.cs-timer__message').textContent, timer.message);
    }
  }
});
