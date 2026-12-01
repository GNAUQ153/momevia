import { particlePlan } from './particle-plans.js';

// Cầu nối hiệu ứng ↔ engine hạt. Engine được composition root (engines/index.js) truyền vào qua
// WebAnimationsMotionEngine, nên mã hiệu ứng không import PixiJS và trang không có engine vẫn chạy bằng DOM.
let resolveEngine = null;

/** @param {(() => Promise<{ mount: Function }>)|null} resolve */
export function useParticleEngine(resolve) {
  resolveEngine = typeof resolve === 'function' ? resolve : null;
}

/**
 * Phát hiệu ứng bằng engine hạt nếu có plan và thiết bị hỗ trợ.
 * Lớp đánh dấu [data-gift-effect] có mặt suốt lượt phát, giống lớp DOM cũ (test và QA dựa vào nó).
 * @returns {Promise<boolean>} false khi engine không vẽ được: nơi gọi dùng hiệu ứng DOM
 */
export async function playHeavyParticles(stage, preset, motion, signal) {
  const plan = particlePlan(preset);
  if (!plan || !resolveEngine || !stage?.isConnected) return false;
  if (signal?.aborted || !motion.enabled()) return true;
  const marker = stage.ownerDocument.createElement('span');
  marker.className = 'gift-ambience gift-particle-marker';
  marker.dataset.giftEffect = preset.id;
  marker.setAttribute('aria-hidden', 'true');
  stage.append(marker);
  const stop = new AbortController();
  const abort = () => stop.abort();
  const untrack = motion.track(abort);
  signal?.addEventListener('abort', abort, { once: true });
  try {
    const field = await (await resolveEngine())?.mount(stage);
    if (!field) return false;
    if (!stop.signal.aborted && motion.enabled())
      await field.play(plan, { signal: stop.signal, paused: () => motion.paused?.() ?? false });
    return true;
  } catch {
    return false;
  } finally {
    signal?.removeEventListener('abort', abort);
    untrack();
    marker.remove();
  }
}

// Engine hạt nếu được, nếu không thì fallback() (hiệu ứng DOM). Không có plan/engine: gọi fallback ngay, đồng bộ như trước.
export function particlesOr(stage, preset, motion, signal, fallback) {
  if (!resolveEngine || !particlePlan(preset)) return fallback();
  return playHeavyParticles(stage, preset, motion, signal)
    .then(done => (done || signal?.aborted || !motion.enabled() ? undefined : fallback()));
}
