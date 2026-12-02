import { MotionEngine } from '../engine-contracts.js';
import {
  applySurface, createMotion, finishTypewriter, playAmbience, playCelebrations, playElement, playReaction, sceneTransition,
  useParticleEngine,
} from '../../features/gift-runtime/effects.js';

// Animation Engine hiện tại: Web Animations API của trình duyệt (không thư viện ngoài, không vướng giấy phép).
// Đồng bộ và nhẹ nên được cung cấp sẵn. Hạt nặng (pháo hoa, pháo giấy, cánh hoa, sao, đom đóm) giao cho
// ParticleEngine được truyền vào; thiếu engine hoặc thiết bị không hỗ trợ thì hiệu ứng chạy bằng DOM.
export class WebAnimationsMotionEngine extends MotionEngine {
  static get id() {
    return 'web-animations';
  }

  /** @param {{ particles?: () => Promise<import('../engine-contracts.js').ParticleEngine> }} options */
  constructor({ particles } = {}) {
    super();
    // Hiệu ứng là module dùng chung của trang, nên engine hạt được gắn một lần cho cả trang.
    if (particles) useParticleEngine(particles);
  }

  createMotion(isEnabled) {
    return createMotion(isEnabled);
  }

  applySurface(node, preset) {
    return applySurface(node, preset);
  }

  playElement(host, model, motion, signal, only, registerTypewriter) {
    return playElement(host, model, motion, signal, only, registerTypewriter);
  }

  finishTypewriter(node) {
    return finishTypewriter(node);
  }

  sceneTransition(stage, incoming, previous, preset, motion, signal, options) {
    return sceneTransition(stage, incoming, previous, preset, motion, signal, options);
  }

  playAmbience(stage, preset, motion, signal) {
    return playAmbience(stage, preset, motion, signal);
  }

  playReaction(control, preset, motion, signal, event) {
    return playReaction(control, preset, motion, signal, event);
  }

  playCelebrations(stage, settings, motion, signal) {
    return playCelebrations(stage, settings, motion, signal);
  }
}
