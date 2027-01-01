import { PACKAGING_OPENINGS } from '../../../shared/card-studio/packaging.js';
import { html } from './paint.js';

const cylinders = new WeakMap();
const facets = 24;
// Trục nằm ngang. Đường kính ban đầu bằng 12% chiều cao vùng gói 3:2.
const radius = 4;
const taper = .24;
const travel = PACKAGING_OPENINGS.scroll.travel * 200 / 3;

export function mountScrollDepth(art, parts) {
  const drum = html('span', 'cs-scroll-drum');
  const band = 2 * radius * Math.tan(Math.PI / facets);
  drum.setAttribute('aria-hidden', 'true');
  drum.style.setProperty('--scroll-radius', radius + 'cqw');
  drum.style.setProperty('--scroll-band', band + 'cqw');
  drum.style.setProperty('--scroll-wrap', facets * band + 'cqw');
  for (let i = 0; i < facets; i++) {
    const face = html('span', 'cs-scroll-facet');
    face.style.setProperty('--scroll-face', i / facets + 'turn');
    face.style.setProperty('--scroll-row', i * band + 'cqw');
    drum.append(face);
  }
  for (const edge of ['start', 'end']) drum.append(html('span', 'cs-scroll-cap cs-scroll-cap--' + edge));
  parts.roll.append(drum);
  art.setAttribute('data-scroll-depth', '');
  cylinders.set(parts, { drum, art });
}

export function paintScrollDepth(parts, progress) {
  const cylinder = cylinders.get(parts);
  if (!cylinder) return;
  const { drum, art } = cylinder;
  const p = Math.min(1, progress);
  const scale = 1 - taper * p;
  // Tích phân ds / r(s). Phần cuộn nhỏ dần khi nhả giấy nên góc quay tăng nhanh hơn.
  const turn = (travel - radius * taper) / (radius * taper) * Math.log(scale);
  drum.style.setProperty('--scroll-turn', turn + 'rad');
  // Mép giấy đi vào giữa trục, để cả hai phía của cuộn đều nổi trên giấy.
  // Phần tử cha đã thu theo chiều dọc. Thu cả chiều sâu để mặt cắt luôn tròn.
  drum.style.transform = `scaleZ(${scale}) rotateX(${turn}rad)`;
  parts.roll.style.setProperty('--scroll-front', radius * scale + 'cqw');
  art.toggleAttribute('data-scroll-closed', p === 0);
}
