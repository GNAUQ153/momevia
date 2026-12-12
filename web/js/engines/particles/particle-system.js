// Mô phỏng hạt độc lập engine vẽ: chỉ tính vị trí, góc, cỡ, độ trong theo thời gian.
// Engine (PixiJS hoặc engine khác sau này) đọc trạng thái này để vẽ, nên phần vật lý được unit test riêng.
//
// Plan (dữ liệu, không chứa hàm):
// { duration: ms tối đa, emitters: [{
//     delay, stagger: ms; count; origin: { x, y } và spread: { x, y } theo tỉ lệ 0..1 của cảnh;
//     shape: một trong PARTICLE_SHAPES; colors: ['#rrggbb'];
//     speed: [px/s]; angle: [độ, 0 = sang phải, 90 = xuống]; gravity: px/s²; drag: hệ số cản mỗi giây;
//     spin: [độ/s]; size: [px]; life: [ms]; sway: px lắc ngang; twinkle: nhấp nháy }] }

export const PARTICLE_SHAPES = Object.freeze(['confetti', 'petal', 'star', 'glow', 'spark', 'heart', 'snowflake']);
const MAX_PARTICLES = 600;
const FADE_IN = .12;
const FADE_OUT = .35;

// Số ngẫu nhiên có hạt giống (mulberry32): cùng seed cho cùng màn pháo hoa, tiện cho test.
export function createRandom(seed = Date.now()) {
  let state = seed >>> 0;
  return () => {
    state = state + 0x6D2B79F5 >>> 0;
    let value = Math.imul(state ^ state >>> 15, 1 | state);
    value = value + Math.imul(value ^ value >>> 7, 61 | value) ^ value;
    return ((value ^ value >>> 14) >>> 0) / 4294967296;
  };
}

export function colorNumber(hex) {
  const value = /^#([0-9a-f]{6})$/i.exec(hex ?? '')?.[1];
  return value ? Number.parseInt(value, 16) : 0xFFFFFF;
}

const between = (random, [min, max] = [0, 0]) => min + (max - min) * random();
const radians = degrees => degrees * Math.PI / 180;

/**
 * Sinh toàn bộ hạt của plan cho cảnh rộng width × height (px). Hạt có delay thì age âm cho tới lúc xuất hiện.
 * @returns {object[]}
 */
export function spawnParticles(plan, { width, height }, random = createRandom()) {
  const particles = [];
  for (const emitter of plan?.emitters ?? []) {
    if (!PARTICLE_SHAPES.includes(emitter.shape)) continue;
    const colors = (emitter.colors?.length ? emitter.colors : ['#FFFFFF']).map(colorNumber);
    const count = Math.min(Math.max(0, Math.round(emitter.count ?? 0)), MAX_PARTICLES - particles.length);
    for (let index = 0; index < count; index++) {
      const angle = radians(between(random, emitter.angle ?? [0, 360]));
      const speed = between(random, emitter.speed);
      const x = ((emitter.origin?.x ?? .5) + ((random() - .5) * (emitter.spread?.x ?? 0))) * width;
      const y = ((emitter.origin?.y ?? .5) + ((random() - .5) * (emitter.spread?.y ?? 0))) * height;
      particles.push({
        shape: emitter.shape,
        color: colors[index % colors.length],
        x, y, originX: x,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        gravity: emitter.gravity ?? 0,
        drag: emitter.drag ?? 0,
        rotation: emitter.shape === 'heart' ? radians(between(random, [-14, 14])) : random() * Math.PI * 2,
        spin: radians(between(random, emitter.spin)) * (random() < .5 ? -1 : 1),
        size: Math.max(1, between(random, emitter.size ?? [6, 6])),
        life: Math.max(1, between(random, emitter.life ?? [1000, 1000])),
        age: -((emitter.delay ?? 0) + index * (emitter.stagger ?? 0)),
        sway: emitter.sway ?? 0,
        swayRate: 1.5 + random() * 2,
        phase: random() * Math.PI * 2,
        twinkle: Boolean(emitter.twinkle),
        alpha: 0,
        alive: true,
      });
    }
    if (particles.length >= MAX_PARTICLES) break;
  }
  return particles;
}

// Độ trong theo tuổi: hiện dần, giữ, rồi mờ dần; nhấp nháy nhân thêm một sóng sin.
export function particleAlpha(particle) {
  if (particle.age < 0) return 0;
  const t = Math.min(1, particle.age / particle.life);
  let alpha = t < FADE_IN ? t / FADE_IN : t > 1 - FADE_OUT ? (1 - t) / FADE_OUT : 1;
  if (particle.twinkle) alpha *= .55 + .45 * Math.sin(particle.age / 140 + particle.phase);
  return Math.max(0, Math.min(1, alpha));
}

/**
 * Tiến thời gian elapsed ms (đã giới hạn để tab quay lại không làm hạt nhảy xa).
 * @returns {number} số hạt còn sống (kể cả hạt chưa tới lượt xuất hiện)
 */
export function stepParticles(particles, elapsed) {
  const ms = Math.min(Math.max(0, elapsed), 50);
  let alive = 0;
  for (const particle of particles) {
    if (!particle.alive) continue;
    particle.age += ms;
    if (particle.age >= particle.life) {
      particle.alive = false;
      particle.alpha = 0;
      continue;
    }
    alive++;
    if (particle.age <= 0) continue;
    // Bước đầu tiên chỉ tính phần thời gian sau khi hạt xuất hiện.
    const seconds = Math.min(ms, particle.age) / 1000;
    const keep = Math.exp(-particle.drag * seconds);
    particle.vx *= keep;
    particle.vy = particle.vy * keep + particle.gravity * seconds;
    particle.originX += particle.vx * seconds;
    particle.y += particle.vy * seconds;
    particle.x = particle.originX + Math.sin(particle.age / 1000 * particle.swayRate + particle.phase) * particle.sway;
    particle.rotation += particle.spin * seconds;
    particle.alpha = particleAlpha(particle);
  }
  return alive;
}
