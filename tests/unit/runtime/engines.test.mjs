import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, posix, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { MotionEngine, ParticleEngine, TransformEngine } from '../../../web/js/engines/engine-contracts.js';
import { EngineRegistry } from '../../../web/js/engines/engine-registry.js';
import { motionEngine, motionEngines, particleEngines, transformEngines } from '../../../web/js/engines/index.js';
import { WebAnimationsMotionEngine } from '../../../web/js/engines/motion/web-animations-engine.js';

const root = fileURLToPath(new URL('../../../', import.meta.url));
class FakeTransform extends TransformEngine {
  static get id() { return 'fake'; }
  async attach(options) { return { options }; }
}
const memory = value => ({ getItem: () => value });

test('Lớp hợp đồng là trừu tượng; engine thiếu phương thức báo lỗi rõ ràng', async () => {
  for (const Base of [MotionEngine, ParticleEngine, TransformEngine]) assert.throws(() => new Base(), /trừu tượng/);
  class NoMount extends ParticleEngine { static get id() { return 'none'; } }
  await assert.rejects(new NoMount().mount({}), /chưa cài mount/);
  class NoAttach extends TransformEngine { static get id() { return 'none'; } }
  await assert.rejects(new NoAttach().attach({}), /chưa cài attach/);
  class NoId extends MotionEngine {}
  assert.throws(() => new NoId().id, /static id/);
});

test('Sổ đăng ký tải lười, lưu lại instance và kiểm tra loại engine', async () => {
  let loads = 0;
  const registry = new EngineRegistry('transform', TransformEngine, { defaultId: 'fake', storage: memory(null) })
    .register('fake', async () => { loads++; return FakeTransform; });
  const first = await registry.resolve();
  assert.equal(first, await registry.resolve());
  assert.equal(loads, 1);
  assert.deepEqual(await first.attach({ a: 1 }), { options: { a: 1 } });
  assert.throws(() => registry.register('fake', async () => FakeTransform), /đã được đăng ký/);
  assert.throws(() => registry.register('../evil', async () => FakeTransform), /không hợp lệ/);
  const wrong = new EngineRegistry('particles', ParticleEngine, { defaultId: 'fake', storage: memory(null) }).register('fake', async () => FakeTransform);
  await assert.rejects(wrong.resolve(), /phải kế thừa ParticleEngine/);
  const mismatch = new EngineRegistry('transform', TransformEngine, { defaultId: 'other', storage: memory(null) }).register('other', async () => FakeTransform);
  await assert.rejects(mismatch.resolve(), /sai mã/);
});

test('Lựa chọn QA trong localStorage chỉ nhận engine đã đăng ký', () => {
  const make = value => new EngineRegistry('transform', TransformEngine, { defaultId: 'fake', storage: memory(value) })
    .register('fake', async () => FakeTransform).register('moveable', async () => FakeTransform);
  assert.equal(make('moveable').preferred(), 'moveable');
  assert.equal(make('https://evil.example/x.js').preferred(), 'fake');
  assert.equal(make(null).preferred(), 'fake');
  const throwing = new EngineRegistry('transform', TransformEngine, { defaultId: 'fake', storage: { getItem() { throw new Error('blocked'); } } });
  assert.equal(throwing.preferred(), 'fake');
});

test('Engine mặc định: Web Animations cho Motion, PixiJS cho hạt, Moveable cho Transform', async () => {
  assert.deepEqual(motionEngines.ids, ['web-animations']);
  assert.deepEqual(particleEngines.ids, ['pixi', 'dom']);
  assert.equal(particleEngines.preferred(), 'pixi');
  // Node không có DOM/WebGL: engine hạt báo không vẽ được, hiệu ứng dùng DOM.
  assert.equal(await (await particleEngines.resolve('pixi')).mount({ isConnected: true }), null);
  assert.equal(await (await particleEngines.resolve('dom')).mount({ isConnected: true }), null);
  assert.deepEqual(transformEngines.ids, ['moveable']);
  assert.equal(transformEngines.preferred(), 'moveable');
  assert(motionEngine() instanceof WebAnimationsMotionEngine);
  for (const method of Object.getOwnPropertyNames(MotionEngine.prototype).filter(name => name !== 'constructor'))
    assert(Object.hasOwn(WebAnimationsMotionEngine.prototype, method), method);
});

// Ranh giới kiến trúc: chỉ engine được chạm trực tiếp vào thư viện/runtime của chính nó.
// "pending" dành cho điểm gọi tạm thời chưa chuyển; từ giai đoạn 5 không còn điểm nào.
const BOUNDARIES = [
  { target: 'engines/motion/runtime/effects.js', owners: ['engines/motion/web-animations-engine.js'], pending: [] },
  { target: 'engines/motion/runtime/celebrations.js', owners: ['engines/motion/runtime/effects.js'], pending: [] },
  { target: 'engines/motion/runtime/heavy-particles.js', owners: ['engines/motion/runtime/effects.js', 'engines/motion/runtime/celebrations.js'], pending: [] },
  { target: 'vendor/pixi.mjs', owners: ['engines/particles/pixi-particle-engine.js'], pending: [] },
  { target: 'engines/particles/pixi-field.js', owners: ['engines/particles/pixi-particle-engine.js'], pending: [] },
  { target: 'vendor/moveable.mjs', owners: ['engines/transform/moveable-transform-engine.js'], pending: [] },
  { target: 'engines/transform/moveable-controls.js', owners: ['engines/transform/moveable-transform-engine.js'], pending: [] },
];

function sources(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === 'vendor' ? [] : sources(full);
    return entry.name.endsWith('.js') ? [full] : [];
  });
}

test('Chỉ engine được import trực tiếp Moveable, PixiJS và hiệu ứng', () => {
  const web = join(root, 'web/js');
  const files = sources(web);
  for (const { target, owners, pending } of BOUNDARIES) {
    const importers = files.filter(file => {
      const text = readFileSync(file, 'utf8');
      return [...text.matchAll(/(?:from\s*|import\()\s*['"](\.[^'"]+)['"]/g)].some(([, spec]) =>
        posix.normalize(posix.join(posix.dirname(relative(web, file).replaceAll('\\', '/')), spec)) === target);
    }).map(file => relative(web, file).replaceAll('\\', '/'));
    const allowed = new Set([...owners, ...pending, target]);
    assert.deepEqual(importers.filter(file => !allowed.has(file)), [], target);
    for (const owner of owners) assert(importers.includes(owner), `${owner} phải bọc ${target}`);
  }
});
