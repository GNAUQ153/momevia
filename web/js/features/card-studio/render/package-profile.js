import { PACKAGING_OPENINGS } from '../../../shared/card-studio/packaging.js';
import { html } from './paint.js';

let flattened;

// Some software renderers accept preserve-3d but project nested faces onto
// the parent before turning it. Check the projection once, not the UA string.
function flattensFaces() {
  if (flattened !== undefined) return flattened;
  const side = html('span');
  const plane = html('div', '', side);
  plane.style.cssText = 'position:fixed;top:0;left:0;visibility:hidden;transform-style:preserve-3d;transform:rotateY(90deg)';
  side.style.cssText = 'display:block;width:12px;height:12px;transform:rotateY(-90deg)';
  document.body.append(plane);
  flattened = side.getBoundingClientRect().width < 1;
  plane.remove();
  return flattened;
}

const thickness = { drawer: .06, box: .078, book: .045, scroll: .08, gatefold: .012, parcel: .012 };

// Fold the two rotations into one transform on a sibling of the flattened
// object. The strip has no hit area, so handles keep their original targets.
export function packageProfile(kind, art, paper) {
  if (!flattensFaces()) return null;
  art?.setAttribute('data-flat-renderer', '');
  const side = html('span', 'cs-pack-profile');
  side.setAttribute('aria-hidden', 'true');
  side.dataset.kind = kind;
  if (art) {
    for (const name of ['--pack-paper', '--pack-shade']) side.style.setProperty(name, art.style.getPropertyValue(name));
  } else {
    side.style.setProperty('--pack-paper', paper);
    side.style.setProperty('--pack-shade', 'color-mix(in srgb, var(--pack-paper), black 28%)');
  }
  const { face, travel } = PACKAGING_OPENINGS[kind] ?? { face: [0, 0, 1, 1] };
  // The parcel's interaction target is just the flap. Its edge spans the pocket.
  const [left, top, width, height] = kind === 'parcel' ? [.11, .13, .78, .75] : face;
  const dimension = value => `calc(var(--env-width, min(540px, 82vw)) * ${value})`;
  return {
    remove: () => side.remove(),
    update(stage, { x, y }, progress) {
      const p = Math.min(1, progress);
      const right = y > 180;
      let u = left + (right ? width : 0) - .5;
      let v = top + height / 2 - .5;
      let depth = thickness[kind], h = height;
      if (kind === 'drawer' && right) u += travel * p;
      if (kind === 'book') {
        u = (u + .17) * (1 + .24 * p) - .17 + .19 * p;
        h *= 1 + .24 * p;
        depth *= 1 + .24 * p;
      }
      if (kind === 'scroll') {
        v += (travel - .0144) * p;
        depth *= 1 - .24 * p;
        h = depth * 1.5;
      }
      side.hidden = y % 180 === 0;
      if (side.hidden) return;
      if (side.parentNode !== stage) stage.append(side);
      side.style.width = art ? dimension(depth) : '6px';
      side.style.height = dimension(kind === 'red-packet' ? 1.8 : h * 2 / 3);
      side.style.transform = `rotateX(${x}deg) rotateY(${y}deg) translate3d(${dimension(u)}, ${dimension(v * 2 / 3)}, 3px) rotateY(${right ? 90 : -90}deg)`;
    },
  };
}
