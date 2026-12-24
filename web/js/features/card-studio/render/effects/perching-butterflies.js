import { butterflySize, butterflyVarieties } from './butterfly-flight.js';
import { html } from '../paint.js';

const between = (min, max) => min + Math.random() * (max - min);
const clamp = value => Math.max(0, Math.min(1, value));
const wingColours = ['18-coral', '18-lilac', '18-turquoise', '18-apricot'];

function findPerch(layer, bounds, preferCard, reserved) {
  const scene = layer.parentElement;
  const viewer = scene.matches('.cs-viewer');
  const card = scene.querySelector(viewer ? '.cs-viewer__card' : '.cs-item__card');
  const marker = html('span', 'cs-butterfly-perch');
  marker.setAttribute('aria-hidden', 'true');
  const hasRoom = (x, y) => reserved.every(point => Math.hypot(x - point.x, y - point.y) >= 52);
  function onCard() {
    if (!card) return false;
    // Anchor to the actual paper so the feet follow its tilt, scroll and scale.
    card.append(marker);
    for (let attempt = 0; attempt < 8; attempt++) {
      marker.style.left = between(12, 88) + '%';
      marker.style.top = between(2, 8) + '%';
      const point = marker.getBoundingClientRect();
      if (point.x > bounds.left + 8 && point.x < bounds.right - 8 &&
          point.y > bounds.top + 8 && point.y < bounds.bottom - 8 && hasRoom(point.x, point.y)) return true;
    }
    marker.remove();
    return false;
  }
  if (preferCard && onCard()) return marker;
  const obstacles = [...scene.querySelectorAll(viewer
    ? '.cs-viewer__card,.cs-viewer__sheet,.cs-details,.cs-viewer__event,.cs-viewer__back,.cs-experience__corner,.cs-page-nav'
    : '.cs-env,.cs-insert,.cs-experience__corner')].map(node => node.getBoundingClientRect());
  for (let attempt = 0; attempt < 28; attempt++) {
    const x = between(.045, .955), y = between(.05, .93);
    const px = bounds.left + x * bounds.width, py = bounds.top + y * bounds.height;
    if (!hasRoom(px, py)) continue;
    if (obstacles.some(rect => px >= rect.left - 12 && px <= rect.right + 12 && py >= rect.top - 12 && py <= rect.bottom + 12)) continue;
    marker.style.left = x * 100 + '%';
    marker.style.top = y * 100 + '%';
    layer.append(marker);
    return marker;
  }
  return onCard() ? marker : null;
}

function flyAcross(actor, bounds, t) {
  const margin = actor.image.width;
  const distance = bounds.width + 2 * margin;
  const dx = -actor.side * distance;
  const x = (actor.side < 0 ? -margin : bounds.width + margin) + t * dx;
  const angle = 2 * Math.PI * t + actor.phase;
  const slope = actor.exitY - actor.entryY;
  const y = bounds.height * (actor.entryY + t * slope + actor.bend * Math.sin(angle));
  const dy = bounds.height * (slope + actor.bend * 2 * Math.PI * Math.cos(angle));
  const heading = Math.atan2(dx, -dy) * 180 / Math.PI;
  actor.image.style.transform = `translate(${x}px, ${y}px) translate(-50%, -54%) rotate(${heading}deg)`;
}

export function startPerchingButterflies(layer, intensity, limit = Infinity) {
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const golden = '18-golden';
  const passing = butterflyVarieties.filter(variety => variety !== golden);
  const first = Math.floor(between(0, passing.length));
  const firstColour = Math.floor(between(0, wingColours.length));
  const perchCount = 1 + Math.round(intensity);
  const count = Math.min(intensity < 2 ? 4 : 5, limit);
  const actors = Array.from({ length: count }, (_, index) => {
    const canPerch = index < perchCount;
    let variety = golden;
    if (index >= perchCount) variety = passing[(first + index - perchCount) % passing.length];
    else if (index > 0) variety = wingColours[(firstColour + index - 1) % wingColours.length];
    const url = '/assets/card-studio/butterfly-flight/' + variety + '-butterfly';
    const image = html('img', 'cs-perching-butterfly');
    image.alt = '';
    image.src = url + '.webp';
    image.width = image.height = butterflySize(between(45, 65));
    image.hidden = true;
    layer.append(image);
    return { image, url, canPerch, wait: between(150, 650) + index * between(250, 450), marker: null };
  });
  let request, previous = 0;

  function retire(actor) {
    actor.marker?.remove();
    actor.marker = null;
    actor.image.hidden = true;
    actor.wait = between(1800, 5200);
  }

  function draw(now) {
    const dt = previous ? Math.min(100, now - previous) : 0;
    previous = now;
    const bounds = layer.getBoundingClientRect();
    for (const actor of actors) {
      if (actor.image.hidden) {
        actor.wait -= dt;
        if (actor.wait > 0 || !bounds.width || !bounds.height) continue;
        if (actor.canPerch) {
          const reserved = actors.filter(other => other.marker?.isConnected).map(other => other.marker.getBoundingClientRect());
          actor.marker = findPerch(layer, bounds, Math.random() < .55, reserved);
          if (!actor.marker) { actor.wait = 800; continue; }
        }
        Object.assign(actor, {
          elapsed: 0, approach: between(2400, 3700), rest: between(3200, 7500), departure: between(2000, 3100),
          side: Math.random() < .5 ? -1 : 1, entryY: between(.08, .85), exitY: between(.02, .65),
          bend: between(-.12, .12), phase: between(0, 2 * Math.PI), resting: false,
        });
        actor.image.src = actor.url + '.webp';
        actor.image.hidden = false;
      }
      actor.elapsed += dt;
      if (!actor.canPerch) {
        const t = actor.elapsed / (actor.approach + actor.departure);
        if (t >= 1) retire(actor);
        else flyAcross(actor, bounds, t);
        continue;
      }
      if (!actor.marker.isConnected || !layer.parentElement.contains(actor.marker)) { retire(actor); continue; }
      const point = actor.marker.getBoundingClientRect();
      const x = point.x - bounds.left, y = point.y - bounds.top;
      const afterRest = actor.elapsed - actor.approach - actor.rest;
      if (afterRest >= actor.departure) { retire(actor); continue; }
      const resting = actor.elapsed >= actor.approach && afterRest < 0;
      if (actor.resting !== resting) {
        actor.resting = resting;
        actor.image.src = actor.url + (resting ? '-rest.webp' : '.webp');
      }
      // Both curves meet the perch with the same heading. Ease to a stop on approach and accelerate on departure.
      const outgoing = afterRest >= 0;
      const t = resting ? 0 : outgoing ? (afterRest / actor.departure) ** 1.6 : (1 - clamp(actor.elapsed / actor.approach)) ** 1.6;
      const margin = actor.image.width;
      const edge = (outgoing ? -actor.side : actor.side) < 0 ? -margin : bounds.width + margin;
      const edgeY = bounds.height * (outgoing ? actor.exitY : actor.entryY);
      const sign = outgoing ? 1 : -1;
      const tangentX = -actor.side * bounds.width * .16;
      const tangentY = -bounds.height * .10;
      const curveX = edge - x - sign * tangentX, curveY = edgeY - y - sign * tangentY;
      const lift = actor.bend * bounds.height;
      const arc = Math.sin(2 * Math.PI * t);
      const px = x + sign * tangentX * t + curveX * t * t;
      const py = y + sign * tangentY * t + curveY * t * t + lift * t * arc;
      const vx = tangentX + sign * 2 * curveX * t;
      const vy = tangentY + sign * (2 * curveY * t + lift * (arc + 2 * Math.PI * t * Math.cos(2 * Math.PI * t)));
      const angle = Math.atan2(vx, -vy) * 180 / Math.PI;
      actor.image.style.transform = `translate(${px}px, ${py}px) translate(-50%, -54%) rotate(${angle}deg)`;
    }
    request = requestAnimationFrame(draw);
  }

  function sync() {
    cancelAnimationFrame(request);
    previous = 0;
    const active = !motion.matches && !document.hidden && !layer.classList.contains('is-paused');
    if (active) request = requestAnimationFrame(draw);
  }
  motion.addEventListener('change', sync);
  document.addEventListener('visibilitychange', sync);
  sync();
  return {
    limit,
    sync,
    stop() {
      cancelAnimationFrame(request);
      motion.removeEventListener('change', sync);
      document.removeEventListener('visibilitychange', sync);
      for (const actor of actors) { actor.marker?.remove(); actor.image.remove(); }
    },
  };
}
