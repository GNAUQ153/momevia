// Composition root của các engine Momevia. Đây là nơi duy nhất quyết định engine nào được dùng.
// Đổi engine mặc định: sửa defaultId. Thử engine khác khi QA: localStorage 'momevia:engine:<loại>' = '<id>'
// (chỉ nhận id đã đăng ký ở dưới, nên không thể ép trang tải module tùy ý).
import { MotionEngine, ParticleEngine, TransformEngine } from './engine-contracts.js';
import { EngineRegistry } from './engine-registry.js';
import { WebAnimationsMotionEngine } from './motion/web-animations-engine.js';
import { DomParticleEngine } from './particles/dom-particle-engine.js';

// Hạt nặng (giai đoạn 4): PixiJS vẽ bằng GPU, chỉ tải khi một hiệu ứng hạt bắt đầu.
// 'dom' không vẽ gì để hiệu ứng chạy bằng DOM như trước; QA: localStorage 'momevia:engine:particles' = 'dom'.
export const particleEngines = new EngineRegistry('particles', ParticleEngine, { defaultId: 'pixi' })
  .register('pixi', async () => (await import('./particles/pixi-particle-engine.js')).PixiParticleEngine)
  .provide(new DomParticleEngine());
export const particleEngine = () => particleEngines.resolve();

// Motion nhận engine hạt qua tham số, nên hiệu ứng không phải import thẳng PixiJS.
export const motionEngines = new EngineRegistry('motion', MotionEngine, { defaultId: 'web-animations' })
  .provide(new WebAnimationsMotionEngine({ particles: particleEngine }));

// HTML Studio: tay cầm của vùng thiết kế chính chạy bằng Moveable (giai đoạn 3).
export const transformEngines = new EngineRegistry('transform', TransformEngine, { defaultId: 'moveable' })
  .register('moveable', async () => (await import('./transform/moveable-transform-engine.js')).MoveableTransformEngine);

// Lối tắt cho nơi gọi.
export const motionEngine = () => motionEngines.current();
export const transformEngine = () => transformEngines.resolve();
