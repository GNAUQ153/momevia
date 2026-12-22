import { effectSpeed } from '../../../shared/canvas/resources/effects.js';

// Hiệu ứng hạt nặng: mô tả bằng plan dữ liệu (engines/particles/particle-system.js) để engine hạt vẽ bằng GPU.
// Hiệu ứng không có plan (bong bóng, bướm, hoa: dùng hình SVG) vẫn chạy bằng DOM.
// Hạt không khí chỉ bay ở hai dải mép như bản DOM, để không che chữ giữa thiệp.

const AMBIENCE_MS = Object.freeze({ fast: 2300, normal: 3000, slow: 3800 });
const DENSITY = Object.freeze({ sparse: .6, normal: 1, dense: 1.4 });
const AMBIENCE_COLORS = Object.freeze(['#A876D0', '#E299AC', '#CD942A', '#679B81']);
const FIREWORK_COLORS = Object.freeze(['#FFD056', '#F56C60', '#79CEEF', '#F4C9C4']);
const FIREWORK_BURSTS = Object.freeze([{ x: .12, y: .24 }, { x: .87, y: .48 }, { x: .78, y: .1 }]);

const scaled = (count, preset) => Math.round(count * (DENSITY[preset.density] ?? 1));

// Hai dải mép trái/phải; mirror đổi hướng bay cho dải phải.
function sides(emitter, { mirror = false } = {}) {
  const flip = ([from, to]) => [180 - to, 180 - from];
  return [
    emitter,
    { ...emitter, origin: { ...emitter.origin, x: 1 - emitter.origin.x }, angle: mirror ? flip(emitter.angle) : emitter.angle },
  ];
}

const builders = {
  // Pháo giấy một lượt: bắn từ hai góc trên vào trong rồi rơi xuống.
  B01(preset, ms) {
    return {
      duration: ms + 600,
      emitters: sides({
        count: scaled(36, preset), origin: { x: .04, y: -.02 }, spread: { x: .08, y: 0 }, stagger: 6,
        shape: 'confetti', colors: [...AMBIENCE_COLORS, '#FFD056'], speed: [220, 460], angle: [20, 85],
        gravity: 420, drag: 1.5, spin: [180, 540], size: [7, 11], life: [ms * .7, ms], sway: 6,
      }, { mirror: true }),
    };
  },
  // Cánh hoa rơi chậm, lắc nhẹ.
  B02(preset, ms) {
    const count = scaled(14, preset);
    return {
      duration: ms * 1.4 + 600,
      emitters: sides({
        count, origin: { x: .09, y: .35 }, spread: { x: .16, y: .8 }, stagger: ms * .5 / count,
        shape: 'petal', colors: ['#F4C9C4', '#E998AD', '#F7D9DE', '#E299AC'], speed: [25, 55], angle: [80, 100],
        gravity: 14, drag: .2, spin: [30, 120], size: [9, 14], life: [ms * .9, ms * 1.3], sway: 14,
      }),
    };
  },
  // Sao trôi chéo, nhấp nháy.
  B03(preset, ms) {
    const count = scaled(14, preset);
    return {
      duration: ms * 1.3 + 600,
      emitters: sides({
        count, origin: { x: .08, y: .45 }, spread: { x: .14, y: .85 }, stagger: ms * .4 / count,
        shape: 'star', colors: [...AMBIENCE_COLORS, '#FFD056'], speed: [12, 30], angle: [30, 60],
        gravity: 0, drag: 0, spin: [20, 60], size: [8, 14], life: [ms * .8, ms * 1.2], twinkle: true,
      }, { mirror: true }),
    };
  },
  // Đom đóm bay lên, chập chờn.
  B04(preset, ms) {
    const count = scaled(12, preset);
    return {
      duration: ms * 1.4 + 600,
      emitters: sides({
        count, origin: { x: .08, y: .55 }, spread: { x: .14, y: .8 }, stagger: ms * .4 / count,
        shape: 'glow', colors: ['#FFD34D', '#F8C537', '#FFE680'], speed: [8, 22], angle: [250, 290],
        gravity: 0, drag: 0, spin: [0, 0], size: [14, 22], life: [ms, ms * 1.3], sway: 10, twinkle: true,
      }),
    };
  },
  // Pháo hoa: ba chùm nổ nối tiếp ở ba điểm như bản DOM, hạt rơi nhẹ theo trọng lực.
  B07(preset) {
    const beat = effectSpeed[preset.speed || 'normal'];
    const count = scaled(44, preset);
    return {
      duration: beat * 2 + beat * 3.4 + 400,
      emitters: FIREWORK_BURSTS.map((origin, burst) => ({
        count, origin, spread: { x: .01, y: .01 }, delay: burst * beat,
        shape: 'spark', colors: FIREWORK_COLORS.map((_, index) => FIREWORK_COLORS[(index + burst) % FIREWORK_COLORS.length]),
        speed: [90, 210], angle: [0, 360], gravity: 90, drag: 1.6, spin: [0, 0], size: [8, 13], life: [beat * 2.2, beat * 3.4],
      })),
    };
  },
};

export const HEAVY_PARTICLE_IDS = Object.freeze(Object.keys(builders));

/** @returns {object|null} plan cho engine hạt, hoặc null khi hiệu ứng này vẫn chạy bằng DOM */
export function particlePlan(preset) {
  const build = builders[preset?.id];
  return build ? build(preset, AMBIENCE_MS[preset.speed || 'normal'] ?? AMBIENCE_MS.normal) : null;
}
