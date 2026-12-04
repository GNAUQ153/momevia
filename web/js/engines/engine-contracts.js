// Hợp đồng chung cho các engine của Momevia.
// Mọi engine đọc và ghi qua Canvas document (schema v2) - nguồn dữ liệu duy nhất; engine không lưu định dạng riêng.
// Thêm engine mới: kế thừa lớp tương ứng, cài các phương thức, rồi đăng ký vào web/js/engines/index.js.

class AbstractEngine {
  constructor() {
    if (new.target === AbstractEngine || Object.values(EngineKinds).includes(new.target))
      throw new TypeError(`${new.target.name} là lớp trừu tượng.`);
  }

  // Mã engine, ví dụ 'fabric' hoặc 'konva'; dùng khi chọn engine và trong log.
  static get id() {
    throw new TypeError('Engine phải khai báo static id.');
  }

  get id() {
    return this.constructor.id;
  }

  unsupported(method) {
    return new TypeError(`${this.constructor.name} chưa cài ${method}().`);
  }
}

// Animation Engine: hiệu ứng phần tử, chuyển cảnh, không khí và phản hồi chạm.
export class MotionEngine extends AbstractEngine {
  createMotion(_isEnabled) { throw this.unsupported('createMotion'); }
  applySurface(_node, _preset) { throw this.unsupported('applySurface'); }
  playElement(_host, _model, _motion, _signal, _only, _registerTypewriter) { throw this.unsupported('playElement'); }
  finishTypewriter(_node) { throw this.unsupported('finishTypewriter'); }
  sceneTransition(_stage, _incoming, _previous, _preset, _motion, _signal, _options) { throw this.unsupported('sceneTransition'); }
  playAmbience(_stage, _preset, _motion, _signal) { throw this.unsupported('playAmbience'); }
  playReaction(_control, _preset, _motion, _signal, _event) { throw this.unsupported('playReaction'); }
  /** @returns {() => void} hàm dừng mọi hiệu ứng mừng đang lặp */
  playCelebrations(_stage, _settings, _motion, _signal) { throw this.unsupported('playCelebrations'); }
}

// Animation Engine, lớp hạt nặng: vẽ nhiều hạt (pháo hoa, pháo giấy, cánh hoa) bằng GPU trên một canvas phủ cảnh.
// Hạt mô tả bằng "plan" độc lập engine (xem engines/particles/particle-system.js); engine chỉ lo vẽ.
export class ParticleEngine extends AbstractEngine {
  /**
   * @param {HTMLElement} host cảnh chứa hiệu ứng (canvas phủ kín host)
   * @returns {Promise<{ play: (plan: object, options?: { signal?: AbortSignal, paused?: () => boolean, seed?: number }) => Promise<void>,
   *   dispose: () => void } | null>} null khi thiết bị không vẽ được; nơi gọi dùng hiệu ứng DOM
   */
  async mount(_host, _options) { throw this.unsupported('mount'); }
}

// HTML Studio: tay cầm chọn, kéo, đổi cỡ và xoay trên vùng thiết kế chính (DOM).
// Engine chỉ báo hộp mới theo toạ độ logic của artboard { x, y, width, height, rotation };
// vùng thiết kế tự tính lại bố cục, vẽ và lưu qua store, nên engine không chạm vào Canvas document.
export class TransformEngine extends AbstractEngine {
  /**
   * @param {{ container: HTMLElement, signal: AbortSignal,
   *   onStart: (mode: 'move'|'resize'|'rotate') => boolean|void,
   *   onChange: (mode: string, box: object) => void,
   *   onEnd: (changed: boolean) => void }} options
   * @returns {Promise<{ setTarget: (proxy: HTMLElement|null, options?: object) => void, dragStart: (event: Event) => boolean,
   *   update: () => void, stop: () => void, dispose: () => void }>}
   */
  async attach(_options) { throw this.unsupported('attach'); }
}

export const EngineKinds = Object.freeze({
  motion: MotionEngine, particles: ParticleEngine, transform: TransformEngine,
});
