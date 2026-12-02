import { TransformEngine } from '../engine-contracts.js';

// Tay cầm vùng thiết kế chính bằng Moveable (MIT). Thư viện chỉ tải khi trình thiết kế mở.
export class MoveableTransformEngine extends TransformEngine {
  static get id() {
    return 'moveable';
  }

  async attach(options) {
    const Moveable = (await import('../../vendor/moveable.mjs')).default;
    if (options.signal?.aborted) return null;
    const { MoveableControls } = await import('./moveable-controls.js');
    return new MoveableControls(Moveable, options);
  }
}
