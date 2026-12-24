import assert from 'node:assert/strict';
import test from 'node:test';
import { createCardDesign } from '../../../web/js/shared/card-studio/index.js';
import { frameWindow, RecipientQuality, recipientRenderCost, waitForOpeningMotion } from '../../../web/js/features/card-studio/render/recipient-quality.js';
import { interruptedOpenings, recipientRecovery } from '../../../web/js/features/card-studio/render/recipient-recovery.js';

function instrumentation() {
  let now = 0;
  let nextFrame = 0;
  const frames = new Map();
  const motion = Object.assign(new EventTarget(), { matches: false });
  const connection = Object.assign(new EventTarget(), { saveData: false });
  const document = Object.assign(new EventTarget(), { visibilityState: 'visible' });
  document.defaultView = {
    navigator: { connection },
    matchMedia: () => motion,
    performance: { now: () => now },
    requestAnimationFrame(callback) {
      frames.set(++nextFrame, callback);
      return nextFrame;
    },
    cancelAnimationFrame(id) { frames.delete(id); },
    setTimeout,
    clearTimeout,
  };
  const advance = (interval, count) => {
    for (let frame = 0; frame < count; frame++) {
      now += interval;
      const callbacks = [...frames.values()];
      frames.clear();
      for (const callback of callbacks) callback(now);
    }
  };
  return { document, motion, connection, advance, frames };
}

test('recipient quality begins light, promotes with stable frames and respects user preferences', () => {
  const { document, motion, advance, frames } = instrumentation();
  const lifetime = new AbortController();
  const changes = [];
  const quality = new RecipientQuality(document, { signal: lifetime.signal, onChange: budget => changes.push(budget.name) });
  assert.equal(quality.budget.name, 'light');
  quality.observe(24_000, () => true);
  advance(16, 530);
  assert.deepEqual(changes, ['balanced']);
  advance(16, 280);
  assert.equal(quality.budget.name, 'balanced');
  advance(16, 440);
  assert.deepEqual(changes, ['balanced', 'full']);
  quality.setSceneLoad(17_000_000, 5, 4);
  assert.equal(quality.budget.name, 'light');
  motion.matches = true;
  motion.dispatchEvent(new Event('change'));
  assert.equal(quality.budget.name, 'safe');
  motion.matches = false;
  motion.dispatchEvent(new Event('change'));
  assert.equal(quality.budget.name, 'light');
  lifetime.abort();
  assert.equal(frames.size, 0);
});

test('two poor frame windows reduce quality and a hidden tab does not add a stalled frame', () => {
  const { document, advance, frames } = instrumentation();
  const lifetime = new AbortController();
  const quality = new RecipientQuality(document, { signal: lifetime.signal, onChange() {} });
  quality.observe(20_000, () => false);
  advance(70, 63);
  assert.equal(quality.budget.name, 'safe');
  document.visibilityState = 'hidden';
  document.dispatchEvent(new Event('visibilitychange'));
  advance(5000, 1);
  assert.equal(frames.size, 0);
  lifetime.abort();
  assert.equal(frameWindow([16, 16, 600]).stalled, true);
  assert.equal(frameWindow([]).stable, false);
});

test('one late startup frame keeps the light budget but consecutive stalls enter safe mode', () => {
  const { document, advance } = instrumentation();
  const lifetime = new AbortController();
  const quality = new RecipientQuality(document, { signal: lifetime.signal, onChange() {} });
  quality.observe(10_000);
  advance(16, 3);
  advance(600, 1);
  assert.equal(quality.budget.name, 'light');
  advance(600, 1);
  assert.equal(quality.budget.name, 'safe');
  lifetime.abort();
});

test('counts legacy ambient effects and authored elements without modifying the snapshot', () => {
  const design = createCardDesign();
  const baseline = recipientRenderCost(design);
  design.openEffect = { kind: 'petals-spiral', kinds: ['petals-spiral'], intensity: 2, sound: false };
  const snapshot = structuredClone(design);
  assert.ok(recipientRenderCost(design) > baseline);
  assert.deepEqual(design, snapshot);
});

test('motion wait expires and is cancellable even if animation never settles', async () => {
  const signal = new AbortController();
  const never = new Promise(() => {});
  await assert.rejects(waitForOpeningMotion(never, 5, signal.signal), /timed out/);
  const pending = waitForOpeningMotion(never, 1000, signal.signal);
  signal.abort();
  await assert.rejects(pending, { name: 'AbortError' });
});

test('recovery counts only recent interrupted gestures on the same history entry', () => {
  const record = { entry: 'abc', started: 100, attempts: 2 };
  assert.equal(interruptedOpenings(record, 'abc', 120), 2);
  assert.equal(interruptedOpenings(record, 'abc', 60_100), 0);
  assert.equal(interruptedOpenings(record, 'another', 120), 0);
  assert.equal(interruptedOpenings(record, 'abc', 50), 0);

  const store = new Map();
  const browser = Object.assign(new EventTarget(), {
    history: { state: { other: true }, replaceState(state) { this.state = state; } },
    sessionStorage: { getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value), removeItem: key => store.delete(key) },
    performance: { getEntriesByType: () => [], mark() {}, clearMarks() {} },
    crypto: { randomUUID: () => 'opaque-entry' },
    setTimeout, clearTimeout,
  });
  const lifetime = new AbortController();
  const recovery = recipientRecovery(browser, lifetime.signal);
  assert.equal(recovery.safe, false);
  assert.equal(store.size, 0);
  recovery.begin();
  assert.equal(browser.history.state.other, true);
  assert.deepEqual(Object.keys(JSON.parse([...store.values()][0])).sort(), ['attempts', 'entry', 'started']);
  browser.dispatchEvent(new Event('pagehide'));
  assert.equal(store.size, 0);
  lifetime.abort();
});
