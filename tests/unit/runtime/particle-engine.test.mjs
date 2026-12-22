import test from 'node:test';
import assert from 'node:assert/strict';
import { createRandom, colorNumber, particleAlpha, PARTICLE_SHAPES, spawnParticles, stepParticles } from '../../../web/js/engines/particles/particle-system.js';
import { PixiParticleField } from '../../../web/js/engines/particles/pixi-field.js';
import { particleGpuSupported } from '../../../web/js/engines/particles/pixi-particle-engine.js';
import { surprisePlan } from '../../../web/js/features/card-studio/render/experience.js';
import { effectPalette } from '../../../web/js/features/card-studio/render/ambience.js';
import { luminance } from '../../../web/js/features/card-studio/render/paint.js';
import { HEAVY_PARTICLE_IDS, particlePlan } from '../../../web/js/engines/motion/runtime/particle-plans.js';
import { particlesOr, playHeavyParticles, useParticleEngine } from '../../../web/js/engines/motion/runtime/heavy-particles.js';

const size = { width: 400, height: 800 };
const burst = { duration: 2000, emitters: [{ count: 20, origin: { x: .5, y: .5 }, shape: 'spark', colors: ['#FF0000', '#00FF00'],
  speed: [100, 100], angle: [0, 360], gravity: 200, drag: 1, size: [8, 8], life: [600, 600] }] };

// DOM giả tối thiểu: phần tử có con, thuộc tính và trạng thái gắn vào trang.
function element(tag = 'span') {
  const node = {
    tag, className: '', dataset: {}, attributes: {}, children: [], parent: null, listeners: {},
    classList: { add: name => { node.className = `${node.className} ${name}`.trim(); } },
    setAttribute(name, value) { node.attributes[name] = value; },
    addEventListener(type, listener) { node.listeners[type] = listener; },
    append(...nodes) { for (const child of nodes) { child.parent?.children.splice(child.parent.children.indexOf(child), 1); child.parent = node; node.children.push(child); } },
    remove() { node.parent?.children.splice(node.parent.children.indexOf(node), 1); node.parent = null; },
    get lastElementChild() { return node.children.at(-1) ?? null; },
  };
  return node;
}
function stage() {
  const doc = { createElement: element };
  return Object.assign(element('div'), { ownerDocument: doc, isConnected: true, clientWidth: 400, clientHeight: 800 });
}
function motion({ enabled = true, paused = false } = {}) {
  const stops = new Set();
  return { stops, enabled: () => enabled, paused: () => paused, track: stop => { stops.add(stop); return () => stops.delete(stop); } };
}

test('Hạt sinh theo plan có hạt giống, giới hạn số lượng và bỏ hình lạ', () => {
  const first = spawnParticles(burst, size, createRandom(7));
  const again = spawnParticles(burst, size, createRandom(7));
  assert.equal(first.length, 20);
  assert.deepEqual(first, again);
  assert.deepEqual(new Set(first.map(particle => particle.color)), new Set([0xFF0000, 0x00FF00]));
  assert.equal(colorNumber('nope'), 0xFFFFFF);
  assert.equal(spawnParticles({ emitters: [{ ...burst.emitters[0], shape: 'skull' }] }, size).length, 0);
  assert.equal(spawnParticles({ emitters: [{ ...burst.emitters[0], count: 5000 }] }, size).length, 600);
  assert.deepEqual(PARTICLE_SHAPES, ['confetti', 'petal', 'star', 'glow', 'spark', 'heart', 'snowflake']);
});

test('Hiệu ứng mở thiệp dùng đúng hình, đúng hướng và không cắt lượt hạt cuối', () => {
  const design = { seal: {}, liner: {}, background: {} };
  for (const [kind, shape] of Object.entries({ confetti: 'confetti', sparkles: 'star', hearts: 'heart', snow: 'snowflake' })) {
    for (const intensity of [1, 2, 3]) {
      const plan = surprisePlan({ ...design, openEffect: { kind, intensity } });
      const particles = spawnParticles(plan, size, createRandom(42));
      assert.equal(particles.length, plan.emitters[0].count);
      assert(particles.every(p => p.shape === shape && p.life - p.age <= plan.duration));
      if (kind === 'hearts') assert(particles.every(p => p.vy < 0 && Math.abs(p.rotation) + Math.abs(p.spin) * p.life / 1000 < Math.PI / 4));
      if (kind === 'snow') assert(particles.every(p => p.vy > 0 && p.y < size.height * .15));
    }
  }
});

test('Hạt trên giấy sáng dùng màu đậm hơn và nền tối giữ bảng màu sáng ban đầu', () => {
  const paper = { color: '#fbf5ea' };
  for (const kind of ['hearts', 'sparkles', 'snow', 'fireflies', 'bubbles', 'gold-dust', 'stars', 'confetti']) {
    const light = effectPalette(kind, paper);
    const dark = effectPalette(kind, { color: '#161326' });
    assert.deepEqual(dark, effectPalette(kind));
    assert(light.every((color, index) => luminance(color) < luminance(dark[index])), kind);
    assert.deepEqual(effectPalette(kind, { color: '#ffffff', gradient: { end: '#fff4ee' } }), light);
  }
});

test('Hạt chịu trọng lực, lực cản, chờ delay rồi mờ dần và tắt hẳn', () => {
  const [particle] = spawnParticles({ emitters: [{ ...burst.emitters[0], count: 1, angle: [0, 0], delay: 100 }] }, size, createRandom(1));
  assert.equal(particle.age, -100);
  stepParticles([particle], 50);
  stepParticles([particle], 50);
  assert.equal(particle.x, 200, 'chưa tới lượt thì đứng yên');
  assert.equal(particleAlpha(particle), 0);
  for (let index = 0; index < 4; index++) stepParticles([particle], 50);
  assert(particle.x > 200, 'bay sang phải');
  assert(particle.vy > 0, 'trọng lực kéo xuống');
  assert(particle.vx < 100, 'lực cản làm chậm');
  assert(particle.alpha > 0 && particle.alpha <= 1);
  const before = particle.x;
  stepParticles([particle], 10_000);
  assert(particle.x - before < 6, 'bước dài bị giới hạn 50 ms');
  let alive = 1;
  for (let index = 0; index < 40 && alive; index++) alive = stepParticles([particle], 50);
  assert.equal(alive, 0);
  assert.equal(particle.alive, false);
});

test('Plan hạt nặng cho pháo giấy, cánh hoa, sao, đom đóm, pháo hoa; bong bóng, bướm, hoa vẫn là DOM', () => {
  assert.deepEqual(HEAVY_PARTICLE_IDS, ['B01', 'B02', 'B03', 'B04', 'B07']);
  for (const id of HEAVY_PARTICLE_IDS) {
    const plan = particlePlan({ id, speed: 'normal' });
    assert(plan.duration > 0, id);
    for (const emitter of plan.emitters) assert(PARTICLE_SHAPES.includes(emitter.shape), `${id} ${emitter.shape}`);
    // Không khí chỉ bay ở hai mép, không che giữa thiệp.
    if (id !== 'B07') for (const emitter of plan.emitters) assert(emitter.origin.x < .2 || emitter.origin.x > .8, id);
  }
  for (const id of ['B05', 'B06', 'B08', 'X99']) assert.equal(particlePlan({ id }), null);
  assert.equal(particlePlan(null), null);
  const count = density => particlePlan({ id: 'B07', density }).emitters[0].count;
  assert(count('sparse') < count('normal') && count('normal') < count('dense'));
  assert(particlePlan({ id: 'B02', speed: 'slow' }).duration > particlePlan({ id: 'B02', speed: 'fast' }).duration);
  // Pháo hoa: ba chùm nối tiếp theo nhịp tốc độ.
  assert.deepEqual(particlePlan({ id: 'B07', speed: 'fast' }).emitters.map(emitter => emitter.delay), [0, 180, 360]);
});

test('Engine hạt phát plan với lớp đánh dấu; không vẽ được thì dùng DOM; huỷ thì không chạy DOM', async () => {
  const host = stage();
  const played = [];
  let field = { play: async (plan, options) => { played.push([plan, options]); assert.equal(host.children[0].dataset.giftEffect, 'B07'); } };
  useParticleEngine(async () => ({ mount: async () => field }));
  try {
    const fx = motion();
    assert.equal(await playHeavyParticles(host, { id: 'B07' }, fx, undefined), true);
    assert.equal(played.length, 1);
    assert.equal(played[0][1].paused(), false);
    assert.equal(host.children.length, 0, 'lớp đánh dấu được gỡ');
    assert.equal(fx.stops.size, 0, 'không còn đăng ký với motion');

    let fallback = 0;
    field = null;
    assert.equal(await particlesOr(host, { id: 'B07' }, fx, undefined, () => ++fallback), 1);
    assert.equal(particlesOr(host, { id: 'B05' }, fx, undefined, () => 'dom'), 'dom', 'không có plan: DOM ngay, đồng bộ');

    const lifecycle = new AbortController();
    lifecycle.abort();
    assert.equal(await particlesOr(host, { id: 'B02' }, fx, lifecycle.signal, () => ++fallback), undefined);
    assert.equal(fallback, 1);

    // Motion huỷ giữa chừng (giảm chuyển động): lượt phát nhận signal huỷ.
    let seen;
    field = { play: (plan, options) => new Promise(resolve => { seen = options.signal; options.signal.addEventListener('abort', resolve); }) };
    const pending = playHeavyParticles(host, { id: 'B04' }, fx, undefined);
    await new Promise(resolve => setTimeout(resolve, 0));
    for (const stop of fx.stops) stop();
    assert.equal(await pending, true);
    assert.equal(seen.aborted, true);
  } finally {
    useParticleEngine(null);
  }
  assert.equal(particlesOr(stage(), { id: 'B07' }, motion(), undefined, () => 'dom'), 'dom', 'trang không có engine hạt');
});

test('Không có WebGL hoặc bật tiết kiệm dữ liệu thì không tải PixiJS', () => {
  assert.equal(particleGpuSupported(undefined), false);
});

// PixiJS giả: đủ API mà PixiParticleField dùng.
function fakePixi() {
  const log = { renders: 0, destroyed: [], textures: 0, containers: [] };
  class Graphics { constructor() { for (const name of ['rect', 'moveTo', 'lineTo', 'stroke', 'bezierCurveTo', 'poly', 'circle', 'fill']) this[name] = () => this; } destroy() {} }
  class Container { children = []; addChild(child) { this.children.push(child); } destroy() { log.destroyed.push('scene'); } }
  class Particle { constructor(options) { Object.assign(this, options); } }
  class ParticleContainer {
    particleChildren = [];
    constructor(options) { this.options = options; log.containers.push(this); }
    addParticle(...items) { this.particleChildren.push(...items); }
    removeParticle(...items) { this.particleChildren = this.particleChildren.filter(item => !items.includes(item)); }
  }
  class WebGLRenderer {
    async init(options) { Object.assign(this, { width: options.width, height: options.height, canvas: element('canvas') }); }
    resize(width, height) { Object.assign(this, { width, height }); }
    render() { log.renders++; }
    generateTexture() { log.textures++; return { destroy: () => log.destroyed.push('texture') }; }
    destroy() { log.destroyed.push('renderer'); }
  }
  return { log, Pixi: { Graphics, Container, Particle, ParticleContainer, WebGLRenderer } };
}

test('Canvas PixiJS dùng lại cho nhiều lượt, dừng khi huỷ hoặc tạm dừng, giải phóng khi dispose', async () => {
  const frames = [];
  const previous = { raf: globalThis.requestAnimationFrame, cancel: globalThis.cancelAnimationFrame };
  globalThis.requestAnimationFrame = callback => frames.push(callback);
  globalThis.cancelAnimationFrame = () => {};
  let now = performance.now();
  const tick = (count = 1) => { for (let index = 0; index < count && frames.length; index++) frames.shift()((now += 16)); };
  try {
    const host = stage();
    const { Pixi, log } = fakePixi();
    const field = await PixiParticleField.create(Pixi, host);
    assert.equal(host.lastElementChild.className, 'gift-ambience gift-particle-field');
    assert.equal(host.lastElementChild.attributes['aria-hidden'], 'true');

    let paused = true;
    const done = field.play(burst, { seed: 3, paused: () => paused });
    tick(5);
    assert.equal(log.renders, 0, 'đang tạm dừng: không vẽ');
    paused = false;
    let finished = false;
    void done.then(() => { finished = true; });
    for (let index = 0; index < 80 && !finished; index++) { tick(); await null; }
    assert(finished, 'hết đời hạt thì lượt phát kết thúc');
    assert(log.renders > 10);
    assert.equal(log.textures, 1, 'texture theo hình hạt, tạo một lần');
    assert.equal(log.containers.length, 1);
    assert.equal(log.containers[0].particleChildren.length, 0, 'hạt của lượt đã xong được gỡ');

    const lifecycle = new AbortController();
    const second = field.play(burst, { signal: lifecycle.signal });
    tick(2);
    assert.equal(log.containers[0].particleChildren.length, 20);
    lifecycle.abort();
    await second;
    assert.equal(log.containers[0].particleChildren.length, 0);
    assert.equal(log.textures, 1, 'lượt sau dùng lại texture và canvas');

    field.dispose();
    field.dispose();
    assert.deepEqual(log.destroyed, ['scene', 'renderer', 'texture']);
    assert.equal(host.children.length, 0);
    await field.play(burst);
  } finally {
    globalThis.requestAnimationFrame = previous.raf;
    globalThis.cancelAnimationFrame = previous.cancel;
  }
});
