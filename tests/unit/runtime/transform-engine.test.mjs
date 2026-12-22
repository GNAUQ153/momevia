import test from 'node:test';
import assert from 'node:assert/strict';
import { MoveableControls, movedBox, normalizeRotation, resizedBox, rotatedBox } from '../../../web/js/engines/transform/moveable-controls.js';

// Moveable giả: ghi lại state, phát sự kiện như thư viện thật.
class FakeMoveable {
  static last = null;
  constructor(container, props) {
    this.container = container;
    this.props = { ...props };
    this.handlers = new Map();
    this.rects = 0;
    this.destroyed = false;
    this.stopped = 0;
    FakeMoveable.last = this;
  }
  on(name, handler) { this.handlers.set(name, handler); }
  emit(name, event = {}) { this.handlers.get(name)?.(event); }
  setState(state, callback) { Object.assign(this.props, state); callback?.(); }
  updateRect() { this.rects += 1; }
  dragStart(event) { this.started = event; this.emit('dragStart', {}); }
  stopDrag() { this.stopped += 1; }
  destroy() { this.destroyed = true; }
  getControlBoxElement() { return { setAttribute: (name, value) => { this.hidden = [name, value]; } }; }
}

function harness({ snap = () => true } = {}) {
  const calls = [];
  const lifecycle = new AbortController();
  const listeners = new Map();
  const previous = { add: globalThis.addEventListener };
  globalThis.addEventListener = (type, listener) => listeners.set(type, listener);
  try {
    const controls = new MoveableControls(FakeMoveable, {
      container: {}, signal: lifecycle.signal, snap,
      onStart: mode => calls.push(['start', mode]),
      onChange: (mode, box) => calls.push(['change', mode, box]),
      onEnd: changed => calls.push(['end', changed]),
    });
    return { controls, moveable: FakeMoveable.last, calls, lifecycle, key: event => listeners.get('keydown')(event) };
  } finally {
    globalThis.addEventListener = previous.add;
  }
}

const proxy = { isConnected: true };
const box = { x: 40, y: 60, width: 120, height: 80, rotation: 10 };

test('Góc xoay được đưa về (-180, 180] và làm tròn gọn', () => {
  assert.equal(normalizeRotation(190), -170);
  assert.equal(normalizeRotation(-180), 180);
  assert.equal(normalizeRotation(540), 180);
  assert.equal(normalizeRotation(-0.001), 0);
  assert.equal(normalizeRotation(12.3456), 12.35);
  assert.deepEqual(movedBox(box, [5, -7]), { ...box, x: 45, y: 53 });
  assert.deepEqual(resizedBox(box, { width: 150, height: 90, drag: { beforeDist: [-30, 0] } }), { ...box, x: 10, width: 150, height: 90 });
  assert.equal(rotatedBox(box, 23).rotation, 33);
  assert.equal(rotatedBox(box, 23, 15).rotation, 30);
});

test('Tay cầm Moveable báo hộp theo toạ độ artboard và chỉ kết thúc một lần', () => {
  const { controls, moveable, calls } = harness();
  controls.setTarget(proxy, { resizable: true, rotatable: true, ratio: 'free', box, min: [24, 24], max: [500, 500], guides: ['g'] });
  assert.equal(moveable.props.target, proxy);
  assert.equal(moveable.props.resizable, true);
  assert.equal(moveable.props.snappable, true);
  assert.deepEqual(moveable.props.elementGuidelines, ['g']);
  assert.equal(moveable.props.renderDirections.length, 8);
  assert.equal(moveable.rects, 1);
  assert.deepEqual(moveable.hidden, ['aria-hidden', 'true']);

  assert.equal(controls.dragStart({ target: {}, altKey: false, shiftKey: false }), true);
  moveable.emit('drag', { beforeDist: [12, 4] });
  // Trong lúc kéo, vẽ lại không được đổi đích của Moveable.
  controls.setTarget(null);
  assert.equal(moveable.props.target, proxy);
  moveable.emit('dragEnd', {});
  moveable.emit('dragEnd', {});
  assert.deepEqual(calls, [['start', 'move'], ['change', 'move', { ...box, x: 52, y: 64 }], ['end', true]]);

  calls.length = 0;
  let limits;
  moveable.emit('resizeStart', { setMin: value => { limits = ['min', value]; }, setMax: () => {} });
  assert.deepEqual(limits, ['min', [24, 24]]);
  moveable.emit('resizeEnd', {});
  assert.deepEqual(calls, [['start', 'resize'], ['end', false]]);
});

test('Alt tắt bắt dính, Shift đổi khoá tỉ lệ ảnh và xoay theo bước 15°', () => {
  const { controls, moveable, calls, key } = harness();
  controls.setTarget(proxy, { resizable: true, rotatable: true, ratio: 'prefer', box });
  assert.equal(moveable.props.keepRatio, true);
  key({ altKey: true, shiftKey: true });
  assert.equal(moveable.props.snappable, false);
  assert.equal(moveable.props.keepRatio, false);
  moveable.emit('rotateStart', {});
  moveable.emit('rotate', { beforeDist: 22 });
  assert.equal(calls.at(-1)[2].rotation, 30);
  key({ altKey: false, shiftKey: false });
  assert.equal(moveable.props.snappable, true);
  controls.setTarget(proxy, { resizable: true, rotatable: true, ratio: 'lock', box });
  assert.equal(moveable.props.renderDirections.length, 8, 'Đích không đổi khi đang xoay');
});

test('Tắt bắt dính trong thanh công cụ; huỷ giữa chừng không lưu; gỡ theo signal', () => {
  const { controls, moveable, calls, lifecycle } = harness({ snap: () => false });
  controls.setTarget(proxy, { resizable: false, rotatable: false, ratio: 'lock', box });
  assert.equal(moveable.props.snappable, false);
  assert.equal(moveable.props.resizable, false);
  assert.equal(moveable.props.renderDirections.length, 4);
  assert.equal(controls.dragStart({ target: {} }), true);
  controls.stop();
  moveable.emit('dragEnd', {});
  assert.equal(moveable.stopped, 1);
  assert.deepEqual(calls, [['start', 'move'], ['end', false]]);
  assert.equal(controls.dragStart({ target: {} }), true);
  controls.stop();
  lifecycle.abort();
  assert.equal(moveable.destroyed, true);
  assert.equal(controls.dragStart({ target: {} }), false);
  controls.setTarget(proxy, { box });
  controls.update();
});

