import { shadeHex } from './gift-volume.js';

export const STUDIO_ENVELOPE_CONSTRUCTION = 'studio-v2';
export const STUDIO_ENVELOPE_BOX = [31, 260, 328, 328 * 560 / 600];
// Item bounds start in the source SVG coordinate system. The flaps and every item share the same scale.
const itemBoxes = {
  card: [188, 152, 213, 310, 0],
  music: [382, 163, 180, 180, 0],
  album: [57, 215, 150, 74, -9],
  video: [310, 224, 151, 130, 5],
};

export function studioEnvelopeItemBox(item) {
  const [x, y, width, height, rotation] = itemBoxes[item];
  const [left, top, envelopeWidth] = STUDIO_ENVELOPE_BOX;
  const scale = envelopeWidth / 600;
  return [left + x * scale, top + y * scale, width * scale, height * scale, rotation];
}


const back = 'M35 237H565V517Q565 529 553 529H47Q35 529 35 517Z';
const lid = 'M35 237Q35 225 48 214L280 30Q300 13 320 30L552 214Q565 225 565 237Z';
const lining = 'M49 235Q49 229 58 222L287 43Q300 33 313 43L542 222Q551 229 551 235Z';
const sealShape = 'M-20-3Q-23-17-9-22Q0-25 9-20Q23-19 23-5Q26 8 16 18Q4 26-9 21Q-23 19-23 6Z';
const left = 'M35 237Q42 238 53 246L300 437L47 529Q35 529 35 517Z';
const right = 'M565 237Q558 238 547 246L300 437L553 529Q565 529 565 517Z';
const bottom = 'M38 520L270 351Q300 330 330 351L562 520Q559 529 553 529H47Q41 529 38 520Z';

export function studioEnvelopeSvg(props, prefix, { width, height, linerUrl, sealUrl }) {
  const base = props.color || '#F0E4CC', paper = props.paperColor || '#FFF6E2', wax = props.sealColor || '#AE1756';
  const light = '#' + [1,3,5].map(i => {
    const value = parseInt(base.slice(i, i + 2), 16);
    return Math.round(value + (255 - value) * .16).toString(16).padStart(2, '0');
  }).join('');
  const dark = shadeHex(base, -.13), shade = shadeHex(base, -.30);
  const edge = shadeHex(base, -.18), waxEdge = shadeHex(wax, -.34);
  const tone = name => 'url(#' + prefix + '-' + name + ')';
  const gradient = (name, x1, y1, x2, y2, stops) =>
    '<linearGradient id="' + prefix + '-' + name + '" x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '">' +
    stops.map(([offset, color]) => '<stop offset="' + offset + '" stop-color="' + color + '"/>').join('') + '</linearGradient>';
  const face = (d, fill, extra = '') => '<path d="' + d + '" fill="' + fill + '" ' + extra + '/>';
  const edgeStroke = 'stroke="' + edge + '" stroke-width=".8" stroke-linejoin="round"';
  const print = linerUrl ? tone('liner') : paper;
  const outside = sealUrl
    ? '<image x="255" y="399" width="90" height="64" href="' + sealUrl + '"/>'
    : props.stationerySeal === 'ribbon'
      ? '<path d="M300 429C242 373 223 419 258 430Q274 437 300 429C358 373 377 419 342 430Q325 437 300 429M300 432l-30 39m30-39 33 37" fill="none" stroke="' + wax + '" stroke-width="10" stroke-linecap="round"/>'
      : props.stationerySeal === 'tear'
        ? '<path d="M35 377H565V397H35Z" fill="' + wax + '"/><path d="M35 387H565" stroke="' + paper + '" stroke-dasharray="5 4"/>'
        : '<g transform="translate(300 434)">' +
          face(sealShape, waxEdge, 'transform="translate(1 3)" opacity=".56"') +
          face(sealShape, tone('wax'), 'stroke="' + waxEdge + '" stroke-width="1.5"') +
          '<circle r="16.5" fill="none" stroke="#FFFFFF" stroke-opacity=".45"/><circle r="14" fill="none" stroke="' + waxEdge + '" stroke-opacity=".60"/>' +
          '<text y="7" text-anchor="middle" font-family="Georgia,serif" font-style="italic" font-size="22" fill="#FFF2DF">M</text></g>';
  const opened = props.stationeryOpen === true;
  return `<svg xmlns="http://www.w3.org/2000/svg" class="gift-stationery-studio" width="${width}" height="${height}" viewBox="0 0 600 560" aria-hidden="true">
  <defs>
    ${gradient('back', 0, 0, .75, 1, [[0,light],[.6,base],[1,dark]])}
    ${gradient('left', 0, .08, 1, .8, [[0,light],[.62,base],[1,shade]])}
    ${gradient('right', 1, 0, 0, 1, [[0,base],[.62,dark],[1,shade]])}
    ${gradient('bottom', 0, 0, .3, 1, [[0,light],[.1,light],[.55,base],[1,dark]])}
    ${gradient('lid', 0, 0, .4, 1, [[0,light],[.65,base],[1,dark]])}
    <linearGradient id="${prefix}-liner-shade" x2=".2" y2="1"><stop stop-color="#FFF" stop-opacity=".02"/><stop offset="1" stop-color="#362717" stop-opacity=".18"/></linearGradient>
    <radialGradient id="${prefix}-wax" cx=".32" cy=".25" r=".8"><stop stop-color="#FFF" stop-opacity=".48"/><stop offset=".38" stop-color="${wax}"/><stop offset="1" stop-color="${waxEdge}"/></radialGradient>
    <filter id="${prefix}-fold" x="-15%" y="-20%" width="130%" height="145%"><feDropShadow dx="1" dy="-3" stdDeviation="3.8" flood-color="#332619" flood-opacity=".24"/></filter>
    ${linerUrl ? '<pattern id="' + prefix + '-liner" width="120" height="120" patternUnits="userSpaceOnUse"><image width="120" height="120" href="' + linerUrl + '"/></pattern>' : ''}
    <g id="${prefix}-pocket">
      ${face(left,tone('left'),edgeStroke)}
      ${face(right,tone('right'),edgeStroke)}
      ${face(bottom,tone('bottom'),edgeStroke + ' filter="' + tone('fold') + '"')}
      <path d="M40 517L270 350Q300 329 330 350L560 517M39 246V516Q39 525 48 525H551" fill="none" stroke="#FFF" stroke-opacity=".36" stroke-width="1.35"/>
      <path d="M565 253V516Q565 529 553 529H47" fill="none" stroke="${shade}" stroke-opacity=".55" stroke-width="1.7"/>
    </g>
  </defs>
  <g class="gift-stationery-studio-body">
    ${face(back,shade,'transform="translate(3 5)"')}
    ${face(back,tone('back'),edgeStroke)}
    ${face(back,print)}
    ${face(back,tone('liner-shade'))}
    <path d="M42 239H558" stroke="#493B28" stroke-opacity=".28" stroke-width="2.6"/>
    <path d="M45 242H555" stroke="#FFF" stroke-opacity=".45" stroke-width="1.3"/>
  </g>
  <g class="gift-stationery-open-flap" opacity="${opened ? 1 : 0}">
    ${face(lid,tone('back'),edgeStroke)}
    ${face(lining,print,'stroke="#CFC4B3" stroke-width=".8"')}
    ${face(lining,tone('liner-shade'))}
    <path d="M50 235H550" stroke="#635542" stroke-opacity=".22" stroke-width="1.3"/>
  </g>
  <use class="gift-stationery-studio-pocket" href="#${prefix}-pocket"/>
  <g class="gift-stationery-closed-flap" opacity="${opened ? 0 : 1}">
    <g transform="translate(0 474) scale(1 -1)">
      ${face(lid,tone('lid'),edgeStroke)}
      <path d="M40 234Q40 226 50 217L282 32Q300 16 318 32L550 217Q560 226 560 234" fill="none" stroke="#FFF" stroke-opacity=".38" stroke-width="1.4"/>
    </g>
    <g class="gift-stationery-seal">${outside}</g>
  </g>
  </svg>`;
}
