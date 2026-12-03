import { t } from '../../../core/i18n.js';
import { drawPrize, GIFT_TOTAL, prizeGroups } from '../../../shared/card-studio/random-gift.js';
import { html } from './paint.js';

const colors = ['#e9a7a2', '#f4cf78', '#a9cbb1', '#bdb4dd', '#f3b996', '#a4cbd4'];
const label = key => t('cardStudio.randomGift.' + key);

const wrappedGift = '/assets/card-studio/reference-stickers/sheet-81-watercolor-gift-stack.webp';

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
    disk.style.transform = rotate(angle);
    if (motion) await disk.animate([{ transform: rotate(previous) }, { transform: rotate(end) }],
      { duration: 1500, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' }).finished;
  } };
}

function prizeSequence(prizes, assetUrl, mode) {
  const reel = mode === 'reel';
  const track = html('div', 'cs-prize-track');
  const face = prize => prizeFace(prize, assetUrl, true);
  let current = 0;
  const at = index => prizes[(index + prizes.length) % prizes.length];
  function rest() {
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
    rest();
  } };
}

export function renderRandomGift(props, { interactive, editing, assetUrl }) {
  const { mode } = props;
  const prizes = prizeGroups(props.prizes);
  const visual = prizes.length ? (mode === 'wheel' ? wheel(prizes, assetUrl) : prizeSequence(prizes, assetUrl, mode)) : null;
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
        await visual.spin(winner, !globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches);
      } finally {
        result.replaceChildren(html('span', 'cs-prize-result__label', label('winner')), prizeFace(winner, assetUrl));
        trigger.removeAttribute('aria-busy');
        trigger.textContent = spinLabel;
      }
    });
  }
  const heading = html('div', 'cs-prize-heading', html('span', '', label(mode)));
  return html('div', 'cs-random-gift cs-random-gift--' + mode, heading, stage, result, trigger);
}
