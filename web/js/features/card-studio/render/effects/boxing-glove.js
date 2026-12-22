import { html, svg } from '../paint.js';

const clamp = n => Math.max(0, Math.min(1, n));
const smooth = n => n * n * (3 - 2 * n);
const hitAt = 690;
// Extension reverses at compression, impact and each successively smaller rebound.
const travel = [[180, 0], [365, .16], [465, .075], [hitAt, 1], [765, 1],
  [865, .87], [950, .91], [1300, .045], [1390, .11], [1510, 0]];

function extension(ms) {
  for (let i = 1; i < travel.length; i++) {
    const [end, to] = travel[i];
    if (ms > end) continue;
    const [start, from] = travel[i - 1];
    return from + (to - from) * smooth(clamp((ms - start) / (end - start)));
  }
  return 0;
}

// A single shallow bow along the mouth-to-cuff axis. Each turn wraps around its local tangent.
function coilPath(x, y, cuffX, cuffY, radius, bow) {
  const dx = cuffX - x, dy = cuffY - y;
  const length = Math.hypot(dx, dy) || 1;
  const nx = -dy / length, ny = dx / length;
  const points = [];
  for (let i = 0; i <= 96; i++) {
    const t = i / 96, angle = 12 * Math.PI * t;
    const bend = 4 * t * (1 - t) * bow, slope = 4 * (1 - 2 * t) * bow;
    const tx = dx + nx * slope, ty = dy + ny * slope;
    const tangent = Math.hypot(tx, ty) || 1;
    const r = radius * Math.min(1, 18 * t, 18 * (1 - t)) * (.83 + .17 * t);
    const across = r * Math.sin(angle), depth = r * .75 * Math.cos(angle);
    const px = x + dx * t + nx * bend + (tx * depth - ty * across) / tangent;
    const py = y + dy * t + ny * bend + (ty * depth + tx * across) / tangent;
    points.push((i ? 'L' : 'M') + px.toFixed(2) + ' ' + py.toFixed(2));
  }
  return points.join('');
}

function crackedGlass() {
  // Short forks and a few connecting fractures keep the centre denser than the tips.
  const lines = [
    'M0 0L-5 -9 -3 -16 -14 -26 -17 -42 -28 -49 -34 -77 M-14 -26L-25 -29 -32 -38 M-17 -42L-10 -53 -11 -62',
    'M1 -1L9 -10 11 -22 23 -29 25 -43 40 -64 M11 -22L7 -31 10 -39 M25 -43L39 -46 45 -55',
    'M3 0L15 -4 24 -2 34 -10 48 -9 60 -15 88 -18 M34 -10L37 -22 49 -28',
    'M2 2L11 8 14 18 26 22 32 36 50 48 58 62 M26 22L40 20 52 27',
    'M0 2L-4 12 -1 21 -9 33 -8 48 -19 69 M-9 33L-22 41 -25 49',
    'M-2 1L-13 6 -20 16 -35 18 -48 31 -70 37 M-35 18L-43 13 -58 20',
    'M-2 -1L-14 -4 -25 -14 -37 -13 -57 -23 -76 -24 M-25 -14L-30 -24 -42 -29',
    'M-14 -4L-10 -10 -5 -9 M9 -10L15 -4 M11 8L4 12 -4 12 M-20 16L-15 22 -9 33',
  ].join(' ');
  return svg('svg', { viewBox: '-90 -85 180 170', fill: 'none', 'stroke-linejoin': 'round' },
    svg('path', { d: lines, stroke: '#354351', opacity: .72, 'stroke-width': .85 }),
    svg('path', { d: lines, stroke: '#fff', opacity: .92, 'stroke-width': .55, transform: 'translate(.45 -.4)' }));
}

function wristOffset(angle, aspect) {
  return {
    x: .34 * Math.cos(angle) + .35 * aspect * Math.sin(angle),
    y: .34 * Math.sin(angle) - .35 * aspect * Math.cos(angle),
  };
}

export function boxingGloveImage() {
  const image = html('img');
  image.src = '/assets/card-studio/boxing-glove.webp';
  image.alt = '';
  return image;
}

export async function playBoxingGlove(host, envelope, { intensity }, signal) {
  const motion = globalThis.matchMedia('(prefers-reduced-motion: reduce)');
  const glove = boxingGloveImage();
  try { await glove.decode(); } catch { return; }
  if (signal.aborted || motion.matches) return;

  const wire = svg('path', { stroke: '#35404b' });
  const shine = svg('path', { stroke: '#e2e7eb' });
  const spring = svg('svg', { width: '100%', height: '100%', fill: 'none', 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, wire, shine);
  const glass = crackedGlass();
  const layer = html('div', 'cs-paper-surprise', spring, glove, glass);
  layer.dataset.effect = 'boxing-glove';
  layer.setAttribute('aria-hidden', 'true');
  layer.style.visibility = 'hidden';
  host.append(layer);
  const bounds = layer.getBoundingClientRect();
  if (!bounds.width || !bounds.height) { layer.remove(); return; }
  const mouth = envelope.mouthBounds;
  const originX = (mouth.left - bounds.left) / bounds.width;
  const originY = (mouth.top - bounds.top) / bounds.height;
  const aspect = glove.naturalHeight / glove.naturalWidth;
  const impactWrist = wristOffset(67 * Math.PI / 180, aspect);
  const start = performance.now();
  await new Promise(resolve => {
    let frame;
    function finish() {
      cancelAnimationFrame(frame);
      signal.removeEventListener('abort', finish);
      motion.removeEventListener('change', finish);
      layer.remove();
      resolve();
    }
    function draw(now) {
      const ms = now - start;
      if (ms >= 1650) return finish();
      const { width, height } = layer.getBoundingClientRect();
      const unit = Math.min(width, height);
      const reach = extension(ms);
      const x = width * originX, y = height * originY;
      const widthAtImpact = unit * (.50 + .11 * intensity);
      const size = widthAtImpact * (.045 + .955 * reach ** 1.65);
      // Drive the wrist from the spring tip. The shaft emerges before the glove fills the foreground.
      const stretch = reach * (2 - reach);
      const throwX = unit * .16, throwY = -unit * .15;
      const endX = x + throwX * stretch, endY = y + throwY * stretch;
      const angle = (80 - 13 * reach) * Math.PI / 180;
      const wrist = wristOffset(angle, aspect);
      const gx = endX - size * wrist.x, gy = endY - size * wrist.y;
      const projectedLength = Math.hypot(endX - x, endY - y);
      const bow = projectedLength * (.18 + .20 * (1 - reach) + .14 * (extension(ms - 65) - reach));
      const radius = Math.min(unit * .026, projectedLength * .18);
      const d = coilPath(x, y, endX, endY, radius, bow);
      const alpha = String(clamp(reach * 19));
      wire.setAttribute('d', d);
      shine.setAttribute('d', d);
      wire.setAttribute('stroke-width', String(Math.max(1.6, radius * .27)));
      shine.setAttribute('stroke-width', String(Math.max(.7, radius * .12)));
      spring.style.opacity = glove.style.opacity = alpha;
      glove.style.width = size + 'px';
      glove.style.transform = `translate(${gx}px, ${gy}px) translate(-50%, -50%) rotate(${angle}rad)`;

      // The crack is fixed on the glass at the knuckles, even as the glove recoils.
      const crackAge = ms - hitAt;
      glass.style.width = unit * (.57 + intensity * .11) + 'px';
      const hitX = x + throwX - widthAtImpact * (impactWrist.x + .06);
      const hitY = y + throwY - widthAtImpact * (impactWrist.y + .10);
      glass.style.transform = `translate(${hitX}px, ${hitY}px) translate(-50%, -50%)`;
      glass.style.opacity = String(clamp((1650 - ms) / 370));
      glass.style.visibility = crackAge >= 0 ? 'visible' : 'hidden';
      glass.style.clipPath = `circle(${72 * smooth(clamp(crackAge / 105))}% at 50% 50%)`;
      layer.style.visibility = 'visible';
      frame = requestAnimationFrame(draw);
    }
    signal.addEventListener('abort', finish, { once: true });
    motion.addEventListener('change', finish, { once: true });
    frame = requestAnimationFrame(draw);
  });
}
