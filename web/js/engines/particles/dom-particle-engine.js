import { ParticleEngine } from '../engine-contracts.js';

// Engine "không vẽ": luôn báo không hỗ trợ để hiệu ứng chạy bằng DOM + Web Animations như trước giai đoạn 4.
// Dùng khi QA so sánh hoặc khi cần tắt GPU: localStorage 'momevia:engine:particles' = 'dom'.
export class DomParticleEngine extends ParticleEngine {
  static get id() {
    return 'dom';
  }

  async mount() {
    return null;
  }
}
