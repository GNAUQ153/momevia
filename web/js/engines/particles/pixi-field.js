import { createRandom, spawnParticles, stepParticles } from './particle-system.js';

// Một canvas PixiJS (một WebGL context) cho mỗi cảnh, dùng lại cho mọi lượt hạt của cảnh đó.
// Trình duyệt chỉ cho khoảng 16 context cùng lúc, nên không tạo context mới cho từng lượt pháo hoa lặp lại.
const BASE = 32;
const IDLE_MS = 8000;
const SPRITE = { anchorX: .5, anchorY: .5, alpha: 0 };
function pixelRatio(width, height, budget) {
  const native = globalThis.devicePixelRatio || 1;
  if (!budget) return Math.min(native, 2);
  // Reserve color/depth buffers plus the small pooled particle textures.
  const drawable = (budget.pixels - 32_768) / 4;
  return Math.min(native, budget.dpr, Math.sqrt(drawable / ((width + 2) * (height + 2))));
}

// Hình hạt màu trắng cỡ BASE; màu thật tô bằng tint lúc vẽ.
function drawShape(Pixi, shape) {
  const art = new Pixi.Graphics();
  const half = BASE / 2;
  if (shape === 'confetti') art.rect(-half, -half * .55, BASE, BASE * .55).fill({ color: 0xFFFFFF });
  if (shape === 'petal') {
    art.moveTo(0, -half)
      .bezierCurveTo(half * .9, -half * .55, half * .7, half * .7, 0, half)
      .bezierCurveTo(-half * .7, half * .7, -half * .9, -half * .55, 0, -half)
      .fill({ color: 0xFFFFFF });
  }
  if (shape === 'heart') {
    art.moveTo(0, -8)
      .bezierCurveTo(-7, -19, -17, -13, -16, -4)
      .bezierCurveTo(-15, 4, -6, 10, 0, 15)
      .bezierCurveTo(6, 10, 15, 4, 16, -4)
      .bezierCurveTo(17, -13, 7, -19, 0, -8)
      .fill({ color: 0xFFFFFF });
  }
  if (shape === 'snowflake') {
    for (let arm = 0; arm < 6; arm++) {
      const angle = arm * Math.PI / 3;
      const x = Math.sin(angle), y = Math.cos(angle);
      art.moveTo(0, 0).lineTo(15 * x, 15 * y)
        .moveTo(12 * x - 4 * y, 12 * y + 4 * x).lineTo(8 * x, 8 * y).lineTo(12 * x + 4 * y, 12 * y - 4 * x);
    }
    art.stroke({ color: 0xFFFFFF, width: 2.4, cap: 'round', join: 'round' });
  }
  if (shape === 'star') {
    const points = [];
    for (let index = 0; index < 8; index++) {
      const radius = index % 2 ? half * .28 : half;
      const angle = index * Math.PI / 4 - Math.PI / 2;
      points.push(Math.cos(angle) * radius, Math.sin(angle) * radius);
    }
    art.poly(points).fill({ color: 0xFFFFFF });
  }
  if (shape === 'glow' || shape === 'spark') {
    // Quầng sáng mềm: các vòng đồng tâm mờ dần ra ngoài.
    const core = shape === 'spark' ? .34 : .3;
    for (const [radius, alpha] of [[1, .08], [.72, .14], [.5, .28], [core, 1]]) art.circle(0, 0, half * radius).fill({ color: 0xFFFFFF, alpha });
  }
  return art;
}

export class PixiParticleField {
  #Pixi;
  #renderer;
  #host;
  #layer;
  #scene;
  #containers = new Map();
  #textures = new Map();
  #plays = new Set();
  #raf = 0;
  #last = 0;
  #idle = 0;
  #resize = null;
  #options;
  #size = { width: 0, height: 0 };
  disposed = false;

  /** @returns {Promise<PixiParticleField|null>} null khi không khởi tạo được WebGL */
  static async create(Pixi, host, options) {
    const renderer = new Pixi.WebGLRenderer();
    const width = Math.max(1, host.clientWidth);
    const height = Math.max(1, host.clientHeight);
    try {
      await renderer.init({
        width,
        height,
        backgroundAlpha: 0,
        antialias: !options,
        autoDensity: true,
        resolution: pixelRatio(width, height, options?.budget),
        powerPreference: 'low-power',
      });
    } catch {
      renderer.destroy?.();
      return null;
    }
    if (!host.isConnected || options?.signal.aborted) {
      renderer.destroy();
      return null;
    }
    return new PixiParticleField(Pixi, renderer, host, options);
  }

  constructor(Pixi, renderer, host, options) {
    this.#Pixi = Pixi;
    this.#renderer = renderer;
    this.#host = host;
    this.#options = options;
    this.#scene = new Pixi.Container();
    const doc = host.ownerDocument;
    this.#layer = doc.createElement('span');
    this.#layer.className = 'gift-ambience gift-particle-field';
    this.#layer.setAttribute('aria-hidden', 'true');
    renderer.canvas.classList.add('gift-particle-canvas');
    renderer.canvas.addEventListener('webglcontextlost', () => this.#failed(), { once: true });
    options?.signal.addEventListener('abort', this.#dispose, { once: true });
    this.#layer.append(renderer.canvas);
    host.append(this.#layer);
    this.#size = { width: renderer.width, height: renderer.height };
    if (globalThis.ResizeObserver) {
      this.#resize = new ResizeObserver(() => this.#fit());
      this.#resize.observe(host);
    }
  }

  /**
   * Phát một plan; trả về Promise xong khi hạt cuối biến mất, khi hết duration hoặc khi signal huỷ.
   * @param {object} plan
   * @param {{ signal?: AbortSignal, paused?: () => boolean, seed?: number }} options
   */
  play(plan, { signal, paused, seed } = {}) {
    if (this.disposed || signal?.aborted) return Promise.resolve();
    clearTimeout(this.#idle);
    this.#fit();
    // Đưa canvas lên trên cùng các lớp hiệu ứng đã có, giống lớp DOM mới chèn.
    if (this.#layer !== this.#host.lastElementChild) this.#host.append(this.#layer);
    const states = spawnParticles(plan, this.#size, createRandom(seed ?? Math.random() * 2 ** 32));
    const sprites = states.map(state => {
      const sprite = new this.#Pixi.Particle({ ...SPRITE, texture: this.#texture(state.shape), tint: state.color });
      this.#container(state.shape).addParticle(sprite);
      return sprite;
    });
    return new Promise(resolve => {
      const play = { states, sprites, paused, elapsed: 0, duration: plan.duration ?? 6000 };
      play.finish = () => {
        if (!this.#plays.delete(play)) return;
        signal?.removeEventListener('abort', play.finish);
        for (const [shape, container] of this.#containers) {
          const own = sprites.filter((_, index) => states[index].shape === shape);
          if (own.length && !this.disposed) container.removeParticle(...own);
        }
        resolve();
        this.#settle();
      };
      signal?.addEventListener('abort', play.finish, { once: true });
      this.#plays.add(play);
      this.#start();
    });
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.#options?.signal.removeEventListener('abort', this.#dispose);
    cancelAnimationFrame(this.#raf);
    clearTimeout(this.#idle);
    this.#resize?.disconnect();
    for (const play of [...this.#plays]) play.finish();
    // Huỷ renderer trước: shader đang giữ texture, huỷ texture trước sẽ làm PixiJS cảnh báo.
    this.#scene.destroy({ children: true });
    this.#renderer.destroy({ removeView: true });
    for (const texture of this.#textures.values()) texture.destroy(true);
    this.#layer.remove();
  }

  #dispose = () => this.dispose();

  #failed() {
    try { this.dispose(); }
    finally { this.#options?.onFailure(); }
  }

  #draw() {
    try {
      this.#renderer.render(this.#scene);
      return true;
    } catch (error) {
      if (!this.#options) throw error;
      this.#failed();
      return false;
    }
  }

  #texture(shape) {
    if (!this.#textures.has(shape)) {
      const art = drawShape(this.#Pixi, shape);
      this.#textures.set(shape, this.#renderer.generateTexture({ target: art, resolution: 2, antialias: true }));
      art.destroy();
    }
    return this.#textures.get(shape);
  }

  // ParticleContainer chỉ vẽ một texture, nên mỗi hình hạt có một container riêng.
  #container(shape) {
    if (!this.#containers.has(shape)) {
      const container = new this.#Pixi.ParticleContainer({
        texture: this.#texture(shape),
        dynamicProperties: { position: true, rotation: true, vertex: true, color: true },
      });
      this.#containers.set(shape, container);
      this.#scene.addChild(container);
    }
    return this.#containers.get(shape);
  }

  #fit() {
    if (this.disposed) return;
    const width = Math.max(1, this.#host.clientWidth);
    const height = Math.max(1, this.#host.clientHeight);
    if (width === this.#size.width && height === this.#size.height) return;
    this.#size = { width, height };
    this.#renderer.resize(width, height, this.#options ? pixelRatio(width, height, this.#options.budget) : undefined);
  }

  #start() {
    if (this.#raf || this.disposed) return;
    this.#last = performance.now();
    this.#raf = requestAnimationFrame(this.#frame);
  }

  #frame = now => {
    this.#raf = 0;
    if (this.disposed) return;
    if (!this.#host.isConnected) return this.dispose();
    const elapsed = now - this.#last;
    this.#last = now;
    let moved = false;
    for (const play of [...this.#plays]) {
      if (play.paused?.()) continue;
      moved = true;
      play.elapsed += Math.min(elapsed, 50);
      const alive = stepParticles(play.states, elapsed);
      play.states.forEach((state, index) => {
        const sprite = play.sprites[index];
        sprite.x = state.x;
        sprite.y = state.y;
        sprite.rotation = state.rotation;
        sprite.scaleX = sprite.scaleY = state.size / BASE;
        sprite.alpha = state.alpha;
      });
      if (!alive || play.elapsed >= play.duration) play.finish();
    }
    if (this.disposed || (moved && !this.#draw())) return;
    if (this.#plays.size) this.#raf = requestAnimationFrame(this.#frame);
  };

  // Hết lượt phát: xoá khung cuối, rồi giải phóng WebGL context nếu cảnh nghỉ đủ lâu.
  #settle() {
    if (this.disposed || this.#plays.size) return;
    if (!this.#draw()) return;
    clearTimeout(this.#idle);
    this.#idle = setTimeout(() => this.dispose(), IDLE_MS);
  }
}
