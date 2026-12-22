import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { InkEditor } from '../../../../web/js/features/card-studio/studio/editing/ink-editor.js';
import { inkLayer, inkPath } from '../../../../web/js/features/card-studio/render/paper/ink.js';
import { INK_LIMITS } from '../../../../web/js/shared/card-studio/ink.js';
import { clipToPaper, createEraser } from '../../../../web/js/features/card-studio/studio/editing/ink-geometry.js';
import { inkSettings, selectInkTool } from '../../../../web/js/features/card-studio/studio/panels/ink-panel.js';
import { addBlankCardText } from '../../../../web/js/features/card-studio/studio/sending.js';
import { createCardDesign, validateCardStudio } from '../../../../web/js/shared/card-studio/index.js';
import { CARD_SIZE } from '../../../../web/js/shared/card-studio/model.js';

const stroke = points => ({ tool: 'brush', width: 10, opacity: 92, color: '#ca425d', points });

test('Two cuts in one drag keep the three fragments, their style and layer order', () => {
  const background = stroke([0, 5, 600, 5]);
  const line = stroke([0, 200, 600, 200]);
  const dot = stroke([570, 200]);
  const eraser = createEraser([background, line, dot], 12, false);
  assert.deepEqual(eraser.move([100, 50], [100, 350]), [1]);
  eraser.move([300, 350], [300, 50]);
  const result = eraser.result();
  assert.deepEqual(result, [background, stroke([0, 200, 83, 200]), stroke([117, 200, 283, 200]), stroke([317, 200, 600, 200]), dot]);
  assert.equal(result[0], background);
  assert.equal(result.at(-1), dot);
  assert.deepEqual(line.points, [0, 200, 600, 200]);
  const design = createCardDesign();
  design.card.ink = result;
  validateCardStudio(design);
});

test('The smoothed curve, not its control polygon, is the eraser target', () => {
  const curve = stroke([120, 546, 300, 269, 480, 546]);
  for (const whole of [false, true]) {
    const eraser = createEraser([curve], 12, whole);
    eraser.move([300, 269], [300, 269]);
    assert.equal(eraser.result(), null);
    eraser.move([320, 361], [320, 361]);
    const result = eraser.result();
    if (whole) assert.deepEqual(result, []);
    else {
      assert.equal(result.length, 2);
      assert.deepEqual(result[0].points.slice(0, 2), [120, 546]);
      assert.deepEqual(result[1].points.slice(-2), [480, 546]);
      assert(result[0].points.at(-2) < 320 && result[1].points[0] > 320);
    }
  }
});

test('Continuous cuts handle end caps, dots, crossings, reversals and repeated passes', () => {
  const line = stroke([0, 200, 300, 200, 600, 200]);
  const eraser = createEraser([line, stroke([120, 200]), stroke([300, 180, 300, 230])], 5, false);
  eraser.move([0, 200], [60, 200]);
  eraser.move([450, 200], [120, 200]);
  eraser.move([120, 200], [450, 200]);
  assert.deepEqual(eraser.result(), [stroke([70, 200, 110, 200]), stroke([460, 200, 600, 200]),
    stroke([300, 180, 300, 190]), stroke([300, 210, 300, 230])]);
  const whole = createEraser([line, stroke([90, 100])], 5, true);
  whole.move([100, 180], [100, 220]);
  assert.deepEqual(whole.result(), [stroke([90, 100])]);
});

test('Dragging outside the paper clips only the intersections, never a line along the margin', () => {
  assert.deepEqual(clipToPaper([40, 60], [-40, 100], CARD_SIZE), [[40, 60], [0, 80]]);
  assert.equal(clipToPaper([-40, 100], [-5, 200], CARD_SIZE), undefined);
  assert.deepEqual(clipToPaper([-5, 200], [20, 200], CARD_SIZE), [[0, 200], [20, 200]]);
  assert.deepEqual(clipToPaper([900, 500], [-50, 500], CARD_SIZE), [[600, 500], [0, 500]]);
});

test('Drawing before personalization leaves ink intact and adds the three bindings once', () => {
  const design = createCardDesign();
  const strokes = [stroke([0, 0, 500, 500])];
  design.card.ink = strokes;
  addBlankCardText(design, font => font);
  addBlankCardText(design, font => font);
  assert.equal(design.card.ink, strokes);
  assert.deepEqual(design.card.elements.map(el => el.props.binding), ['recipientName', 'message', 'senderName']);
  validateCardStudio(design);
});

test('Width and opacity are per tool and per editor, independent of eraser size', () => {
  const state = inkSettings();
  assert.equal(state.eraseMode, 'part');
  selectInkTool(state, 'marker');
  Object.assign(state, { width: 40, opacity: 5 });
  selectInkTool(state, 'eraser');
  state.eraseSize = 42;
  selectInkTool(state, 'pencil');
  assert.deepEqual([state.width, state.opacity], [2, 65]);
  selectInkTool(state, 'marker');
  assert.deepEqual([state.width, state.opacity, state.eraseSize], [40, 5, 42]);
  const other = inkSettings();
  selectInkTool(other, 'marker');
  assert.deepEqual([other.width, other.opacity], [19, 38]);
});

function editorFixture(t, strokes) {
  const previous = globalThis.document;
  const { window } = new JSDOM('<div class="cs-editor"><div id="card"></div></div>');
  const lifetime = new window.AbortController();
  t.after(() => {
    lifetime.abort();
    window.close();
    globalThis.document = previous;
  });
  globalThis.document = window.document;
  const card = window.document.querySelector('#card');
  const layer = inkLayer('cs-card__ink');
  layer.append(...strokes.map(inkPath));
  card.append(layer);
  const settings = inkSettings();
  selectInkTool(settings, 'eraser');
  const changes = [], warnings = [];
  const editor = new InkEditor(card, { signal: lifetime.signal, onChange: value => changes.push(value),
    onLimit: reason => warnings.push(reason) });
  editor.setMode(settings);
  editor.render(strokes);
  const surface = card.querySelector('.cs-card__ink-input');
  surface.getBoundingClientRect = () => ({ ...CARD_SIZE, left: 0, top: 0 });
  surface.setPointerCapture = () => {};
  surface.hasPointerCapture = () => false;
  function fire(type, x, y) {
    const event = new window.MouseEvent(type, { clientX: x, clientY: y, bubbles: true, cancelable: true });
    Object.defineProperties(event, { pointerId: { value: 1 }, isPrimary: { value: true } });
    surface.dispatchEvent(event);
  }
  return { changes, warnings, settings, fire, path: () => layer.firstChild.getAttribute('d') };
}

test('A canceled cut or a cut exceeding either page budget restores the exact stroke', t => {
  const original = stroke([10, 200, 500, 200]);
  const strokes = [original, ...Array.from({ length: INK_LIMITS.strokes - 1 }, () => stroke([20, 50]))];
  const { changes, warnings, settings, fire, path } = editorFixture(t, strokes);
  const initial = path();
  fire('pointerdown', 200, 200);
  assert.notEqual(path(), initial);
  fire('pointercancel', 200, 200);
  assert.equal(path(), initial);
  fire('pointerdown', 200, 200);
  fire('pointerup', 200, 200);
  assert.deepEqual(warnings, ['split']);
  assert.equal(changes.length, 0);
  assert.equal(path(), initial);
  settings.eraseMode = 'stroke';
  fire('pointerdown', 200, 200);
  fire('pointerup', 200, 200);
  assert.deepEqual(changes, [strokes.slice(1)]);
});

test('Point budget never silently deletes existing strokes to make room for a cut', t => {
  const filler = stroke(Array.from({ length: INK_LIMITS.points - 2 }, (_, i) => [i % 400, 650]).flat());
  const { changes, warnings, fire, path } = editorFixture(t, [stroke([10, 200, 500, 200]), filler]);
  const initial = path();
  fire('pointerdown', 200, 200);
  fire('pointerup', 200, 200);
  assert.equal(path(), initial);
  assert.deepEqual(warnings, ['split']);
  assert.deepEqual(changes, []);
});
