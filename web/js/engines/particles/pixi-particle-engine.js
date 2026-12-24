import { ParticleEngine } from '../engine-contracts.js';

let gpu;

// Có WebGL thật (không phải bộ giả lập phần mềm) và người dùng không bật tiết kiệm dữ liệu.
// Kiểm tra trước khi tải PixiJS (~400 KB) để máy yếu không tải gói rồi mới phát hiện không chạy được.
export function particleGpuSupported(doc = globalThis.document) {
  if (gpu !== undefined) return gpu;
  if (!doc?.createElement) return false;
  if (globalThis.navigator?.connection?.saveData) return (gpu = false);
  try {
    const canvas = doc.createElement('canvas');
    const options = { failIfMajorPerformanceCaveat: true };
    const context = canvas.getContext('webgl2', options) ?? canvas.getContext('webgl', options);
    gpu = Boolean(context);
    context?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch {
    gpu = false;
  }
  return gpu;
}

// Animation Engine, lớp hạt nặng: PixiJS 8 (MIT) vẽ hạt bằng WebGL.
// PixiJS chỉ tải ở lần phát hạt đầu tiên; mỗi cảnh dùng chung một canvas cho tới khi nghỉ.
export class PixiParticleEngine extends ParticleEngine {
  static get id() {
    return 'pixi';
  }

  #fields = new WeakMap();

  async mount(host, options) {
    if (!host?.isConnected || options?.signal.aborted || !particleGpuSupported(host.ownerDocument)) return null;
    if (options) return this.#create(host, options);
    const pending = this.#fields.get(host);
    if (pending) {
      const field = await pending;
      // Lần trước không khởi tạo được: không thử lại liên tục; canvas đã nghỉ: tạo lại.
      if (!field || !field.disposed) return field;
    }
    const created = this.#create(host);
    this.#fields.set(host, created);
    return created;
  }

  async #create(host, options) {
    try {
      const [Pixi, { PixiParticleField }] = await Promise.all([import('../../vendor/pixi.mjs'), import('./pixi-field.js')]);
      if (options?.signal.aborted) return null;
      return await PixiParticleField.create(Pixi, host, options);
    } catch {
      // Không tải được gói (mạng, CSP) hoặc WebGL lỗi: nơi gọi dùng hiệu ứng DOM.
      return null;
    }
  }
}
