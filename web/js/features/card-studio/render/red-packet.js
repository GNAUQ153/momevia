import { darken, html, lighten, svg } from './paint.js';
import { canvas, gradient, surface } from '../../../shared/card-studio/render/envelope-art.js';

const width = 600;
const height = 1080;
const bounds = { width, height };
const rectangle = 'M10 0H590Q600 0 600 10V1070Q600 1080 590 1080H10Q0 1080 0 1070V10Q0 0 10 0Z';
const lid = 'M0 0H600L562 145Q552 177 520 177H80Q48 177 38 145Z';

export function redPacketThumbnail(color) {
  return svg('svg', { viewBox: '0 0 600 1080', class: 'cs-choice__art', 'aria-hidden': 'true' },
    svg('path', { d: rectangle, fill: color }),
    svg('path', { d: lid, fill: lighten(color, .13), stroke: darken(color, .24), 'stroke-width': 12 }));
}

function paper(className, model, path, assetUrl) {
  const { root, defs } = canvas();
  root.setAttribute('viewBox', `0 0 ${width} ${height}`);
  const shade = gradient(defs, [0, 0, .9, 1], [
    [0, lighten(model.color, .20), .3], [.44, model.color, 0], [1, darken(model.color, .37), .4],
  ]);
  root.append(...surface(defs, svg('path', { d: path }), model, shade, undefined, bounds, assetUrl));
  return html('div', `cs-env__face ${className}`, root);
}

export function redPacketFaces(design, { recipient, assetUrl }) {
  const envelope = design.envelope;
  const front = paper('cs-env__back', envelope, rectangle, assetUrl);
  const label = envelope.packetTitle?.trim() || recipient;
  if (label) front.append(html('span', 'cs-red-packet__title', label));
  const inside = paper('cs-env__inside', design.liner, rectangle, assetUrl);
  const pocket = paper('cs-env__pocket', envelope, rectangle, assetUrl);
  pocket.firstElementChild.append(svg('path', {
    d: 'M300 167V971M1 1040L46 984Q56 971 76 971H524Q544 971 554 984L599 1040',
    fill: 'none', stroke: darken(envelope.color, .52), 'stroke-width': 2, 'stroke-opacity': .48,
  }));
  const outerLid = paper('cs-env__flap-out', envelope, lid, assetUrl);
  const innerLid = paper('cs-env__flap-in', design.liner, lid, assetUrl);
  return { front, inside, pocket, flap: html('div', 'cs-env__flap', outerLid, innerLid) };
}

export function redPacketControl(label, kind, activate) {
  const button = html('button', `cs-red-packet__control cs-red-packet__control--${kind}`);
  button.type = 'button';
  button.dataset.redPacketControl = kind;
  button.setAttribute('aria-label', label);
  button.title = label;
  button.addEventListener('click', event => {
    if (kind !== 'flip' || event.detail === 0) activate(event);
  });
  return button;
}

/* The closed card fits inside the mouth. The raised pose clears the top fold entirely. */
export function fitRedPacketInsert(node, well) {
  const [width, height] = getComputedStyle(node).aspectRatio.split('/').map(Number);
  if (width > 0 && height > 0) node.style.maxWidth = (well.clientHeight * .93 * width / height) + 'px';
  const travel = Math.max(0, well.offsetTop + node.offsetTop + node.offsetHeight + 6);
  node.style.setProperty('--packet-rise', travel + 'px');
  return travel;
}

export function slideRedPacketInsert(node, index, closing, compact = false) {
  const inside = 'translate(-50%, 0) rotate(0deg)';
  const outside = 'translate(-50%, calc(-1 * var(--packet-rise))) rotate(var(--item-angle))';
  const poses = closing ? [outside, inside] : [inside, outside];
  return node.animate(poses.map(transform => ({ transform })), {
    duration: closing ? 520 : compact ? 580 : 820,
    delay: index * 45, easing: 'cubic-bezier(.35,.08,.25,1)', fill: closing ? 'forwards' : 'backwards',
  });
}
