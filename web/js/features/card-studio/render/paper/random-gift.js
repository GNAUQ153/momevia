import { t } from '../../../../core/i18n.js';
import { drawPrize, GIFT_TOTAL, prizeGroups } from '../../../../shared/card-studio/random-gift.js';
import { html } from '../paint.js';

const colors = ['#e9a7a2', '#f4cf78', '#a9cbb1', '#bdb4dd', '#f3b996', '#a4cbd4'];
const label = key => t('cardStudio.randomGift.' + key);

const wrappedGift = '/assets/card-studio/reference-stickers/sheet-81-watercolor-gift-stack.webp';
const reduced = () => Boolean(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
const CONFETTI = ['#f4cf78', '#e9a7a2', '#a9cbb1', '#bdb4dd', '#f3b996', '#ffffff', '#d65b6f'];

/**
 * Pháo giấy bung từ một điểm trong `host` (toạ độ tính theo host), tự gỡ khi rơi xong.
 * Không chạy khi người xem bật giảm chuyển động.
 */
export function confettiBurst(host, { x = .5, y = .5, count = 44, colors = CONFETTI, spread = 1, signal } = {}) {
  if (!count || reduced() || signal?.aborted || !host.isConnected) return;
  const layer = html('span', 'cs-confetti');
  layer.setAttribute('aria-hidden', 'true');
  layer.style.setProperty('--burst-x', x * 100 + '%');
  layer.style.setProperty('--burst-y', y * 100 + '%');
  host.append(layer);
  const size = Math.min(host.clientWidth, host.clientHeight || host.clientWidth) * spread;
  const falls = [];
  for (let index = 0; index < count; index++) {
    const piece = html('span', 'cs-confetti__piece' + (index % 3 === 0 ? ' is-round' : ''));
    piece.style.background = colors[index % colors.length];
    layer.append(piece);
    const angle = (index / count) * Math.PI * 2 + Math.random() * .5;
    const distance = size * (.28 + Math.random() * .3);
    const dx = Math.cos(angle) * distance;
    const dy = Math.sin(angle) * distance - size * .12;
    const spin = (Math.random() < .5 ? -1 : 1) * (240 + Math.random() * 420);
    const move = (tx, ty, turn, scale = 1) => `translate(-50%, -50%) translate(${tx}px, ${ty}px) rotate(${turn}deg) scale(${scale})`;
    falls.push(piece.animate([
      { transform: move(0, 0, 0, .3), opacity: 1 },
      { transform: move(dx, dy, spin * .6), opacity: 1, offset: .55 },
      { transform: move(dx * 1.1, dy + size * .32, spin), opacity: 0 },
    ], { duration: 1150 + Math.random() * 650, easing: 'cubic-bezier(.16, .84, .3, 1)', fill: 'forwards' }));
  }
  const stop = () => {
    signal?.removeEventListener('abort', stop);
    for (const fall of falls) fall.cancel();
    layer.remove();
  };
  signal?.addEventListener('abort', stop, { once: true });
  return Promise.allSettled(falls.map(fall => fall.finished)).then(stop);
}

function prizeFace(prize, assetUrl, illustrated = false) {
  let image;
  if (prize.assetId || illustrated) {
    image = html('img');
    Object.assign(image, { src: prize.assetId ? assetUrl(prize.assetId) : wrappedGift, alt: '', draggable: false });
  }
  return html('span', 'cs-prize-face', image, html('span', '', prize.name));
}

function wheel(prizes, assetUrl) {
  const disk = html('div', 'cs-prize-wheel');
  const stops = [];
  const angles = new Map();
  let start = 0;
  for (const [index, prize] of prizes.entries()) {
    if (!prize.weight) continue;
    const size = 360 * prize.weight / GIFT_TOTAL;
    const mid = start + size / 2;
    angles.set(prize.id, mid);
    stops.push(colors[index % colors.length] + ' ' + start + 'deg ' + (start + size) + 'deg');
    if (size >= 28) {
      const face = prizeFace(prize, assetUrl);
      const radians = mid * Math.PI / 180;
      face.style.left = (50 + Math.sin(radians) * 29) + '%';
      face.style.top = (50 - Math.cos(radians) * 29) + '%';
      disk.append(face);
    }
    start += size;
  }
  if (stops.length) disk.style.background = 'conic-gradient(' + stops.join(',') + ')';
  let angle = 0;
  return { node: html('div', 'cs-prize-dial', disk), async spin(winner, motion) {
    const previous = angle;
    angle = (360 - angles.get(winner.id)) % 360;
    const end = angle + (angle <= previous ? 1080 : 720);
    const rotate = value => 'rotate(' + value + 'deg)';
    const timing = { duration: 1500, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' };
    // Giữ tên và ảnh quà thẳng khi vòng quay dừng ở bất kỳ góc nào.
    const upright = value => 'translate(-50%, -50%) ' + rotate(-value);
    for (const face of disk.children) {
      face.style.transform = upright(angle);
      if (motion) face.animate([{ transform: upright(previous) }, { transform: upright(end) }], timing);
    }
    disk.style.transform = rotate(angle);
    if (motion) await disk.animate([{ transform: rotate(previous) }, { transform: rotate(end) }], timing).finished;
  } };
}

function prizeSequence(prizes, assetUrl, mode, mystery) {
  const reel = mode === 'reel';
  const track = html('div', 'cs-prize-track');
  const face = prize => prizeFace(prize, assetUrl, true);
  let current = 0;
  // Hộp quà: thẻ quà úp (chưa lộ món nào) cho tới lượt quay đầu tiên.
  let hidden = mystery;
  const at = index => prizes[(index + prizes.length) % prizes.length];
  function rest() {
    if (hidden) {
      track.style.transform = '';
      track.replaceChildren(prizeFace({ name: label('mystery') }, assetUrl, true));
      return;
    }
    const cards = reel && prizes.length > 1 ? [at(current - 1), at(current), at(current + 1)] : [at(current)];
    track.style.transform = cards.length === 3 ? 'translateX(-100%)' : '';
    track.replaceChildren(...cards.map(face));
  }
  rest();
  return { node: html('div', 'cs-prize-window', track), async spin(winner, motion) {
    if (motion && prizes.length > 1) {
      const sequence = Array.from({ length: 7 }, (_, offset) => prizes[(current + offset) % prizes.length]);
      sequence.push(winner);
      const winnerIndex = prizes.indexOf(winner);
      if (reel) {
        sequence.unshift(at(current - 1));
        sequence.push(at(winnerIndex + 1));
      }
      track.replaceChildren(...sequence.map(face));
      const steps = reel ? sequence.length - 2 : sequence.length - 1;
      const transform = (reel ? 'translateX(' : 'translateY(') + (-100 * steps) + '%)';
      const animation = track.animate([{ transform: reel ? 'translateX(-100%)' : 'none' }, { transform }],
        { duration: 1350, easing: reel ? 'cubic-bezier(0.23, 1, 0.32, 1)' : 'steps(' + steps + ', end)', fill: 'forwards' });
      await animation.finished;
      animation.cancel();
    }
    current = prizes.indexOf(winner);
    hidden = false;
    rest();
    track.querySelectorAll('.cs-prize-face')[reel && prizes.length > 1 ? 1 : 0]?.classList.add('is-winner');
  } };
}

/**
 * Random Gift. `celebrate`: người nhận trúng quà thì pháo giấy bung và món trúng bật lên (khung xem, Hộp quà).
 * `mystery`: thẻ quà úp cho tới lượt quay đầu. `onWin(prize)`: gọi sau khi lộ món trúng.
 */
export function renderRandomGift(props, { interactive, editing, assetUrl, celebrate = false, mystery = false, onWin, recipientGift }) {
  const { mode } = props;
  const prizes = prizeGroups(props.prizes);
  const visual = prizes.length ? (mode === 'wheel' ? wheel(prizes, assetUrl) : prizeSequence(prizes, assetUrl, mode, mystery)) : null;
  const empty = visual ? null : prizeFace({ name: label('empty') }, assetUrl, true);
  const stage = html('div', 'cs-prize-stage', visual?.node ?? empty);
  stage.setAttribute('aria-hidden', 'true');
  const spinLabel = label(editing ? 'try' : 'spin');
  const trigger = html(interactive || editing ? 'button' : 'span', 'cs-prize-spin', spinLabel);
  const result = html('div', 'cs-prize-result');
  if (interactive || editing) {
    result.setAttribute('role', 'status');
    trigger.type = 'button';
    trigger.disabled = !prizes.length;
    trigger.addEventListener('click', async () => {
      if (trigger.disabled || trigger.getAttribute('aria-busy') === 'true') return;
      trigger.setAttribute('aria-busy', 'true');
      trigger.textContent = label('spinning');
      const winner = drawPrize(prizes);
      result.replaceChildren();
      try {
        const move = visual.spin(winner, !reduced() && (recipientGift?.motion() ?? true));
        if (recipientGift) {
          try { await recipientGift.wait(move); }
          catch {
            for (const animation of visual.node.getAnimations({ subtree: true })) animation.cancel();
            await visual.spin(winner, false);
          }
        } else await move;
      } finally {
        result.replaceChildren(html('span', 'cs-prize-result__label', label('winner')), prizeFace(winner, assetUrl));
        trigger.removeAttribute('aria-busy');
        trigger.textContent = spinLabel;
      }
      if (celebrate && !editing && (recipientGift?.motion() ?? true)) {
        root.classList.remove('is-won');
        void root.offsetWidth;
        root.classList.add('is-won');
        if (recipientGift) recipientGift.celebrate(root, { y: .42 });
        else void confettiBurst(root, { y: .42 });
      }
      onWin?.(winner);
    });
  }
  const heading = html('div', 'cs-prize-heading', html('span', '', label(mode)));
  const root = html('div', 'cs-random-gift cs-random-gift--' + mode, heading, stage, result, trigger);
  return root;
}
