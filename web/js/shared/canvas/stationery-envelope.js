import { studioEnvelopeSvg, STUDIO_ENVELOPE_CONSTRUCTION } from './studio-envelope-art.js';
import { shadeHex } from './gift-volume.js';

export const STATIONERY_ENVELOPE = 'stationery-v1';
export const STATIONERY_SEALS = ['wax', 'ribbon', 'tear'];
export const STATIONERY_LINERS = ['plain', 'stripes', 'dots', 'gingham'];

const flap = 'M0 96H320L177 211Q160 223 143 211Z';
const face = 'M0 96H320V306H0Z';
const pocket = 'M0 306V96L143 205Q160 217 177 205L320 96V306Z';

export function stationeryEnvelopeSvg(props, id, { width = '100%', height = '100%', linerUrl, sealUrl } = {}) {
  const prefix = 'stationery-' + String(id).replace(/[^\w-]/g, '');
  if (props.stationeryConstruction === STUDIO_ENVELOPE_CONSTRUCTION)
    return studioEnvelopeSvg(props, prefix, { width, height, linerUrl, sealUrl });
  const body = props.color || '#B82253', paper = props.paperColor || '#FAE9D8';
  const seal = props.sealColor || shadeHex(body, -.16);
  const paint = String(props.stationeryLiner || 'plain');
  const lining = linerUrl
    ? '<image x="0" y="96" width="320" height="155" preserveAspectRatio="xMidYMid slice" href="' + linerUrl + '"/>'
    : '<rect x="0" y="96" width="320" height="155" fill="' + (paint === 'plain' ? paper : 'url(#' + prefix + '-liner)') + '"/>';
  const ornament = sealUrl
    ? '<image x="98" y="148" width="124" height="77" href="' + sealUrl + '"/>'
    : props.stationerySeal === 'ribbon'
      ? '<path d="M159 177C90 107 68 163 106 185Q122 194 159 177C228 107 250 163 212 185Q195 194 159 177M160 176L125 229M160 176L193 230" stroke="' + seal + '" stroke-width="12" fill="none" stroke-linecap="round"/><circle cx="160" cy="177" r="10" fill="' + shadeHex(seal, -.12) + '"/>'
      : props.stationerySeal === 'tear'
        ? '<path d="M0 172H320V190H0Z" fill="' + seal + '"/><path d="M0 181H320" stroke="' + paper + '" stroke-dasharray="4 3"/>'
        : '<path d="M160 159Q172 155 181 167Q184 173 182 181Q184 195 171 200Q162 207 151 201Q140 203 136 191Q127 186 135 175Q136 164 146 165Z" fill="' + seal + '" stroke="' + shadeHex(seal, -.23) + '" stroke-width="1.6"/><path d="M149 181Q148 173 159 180Q169 173 172 181Q172 188 160 194Q149 188 149 181Z" fill="none" stroke="' + shadeHex(seal, .3) + '" stroke-width="1.5"/>';
  const gradient = (name, stops) => '<linearGradient id="' + prefix + '-' + name + '" x2=".95" y2="1">' + stops.map(([offset, value]) =>
    '<stop offset="' + offset + '" stop-color="' + value + '"/>').join('') + '</linearGradient>';
  const tone = (name) => 'url(#' + prefix + '-' + name + ')';
  const pattern = paint === 'dots' ? '<circle cx="7" cy="7" r="2" fill="' + seal + '" opacity=".38"/>'
    : paint === 'gingham' ? '<path d="M0 4H14M4 0V14" stroke="' + seal + '" opacity=".3" stroke-width="6"/>'
      : '<path d="M2 0V14M8 0V14" stroke="' + seal + '" opacity=".28" stroke-width="2"/>';
  const isOpen = props.stationeryOpen;
  const insert = '<g class="gift-stationery-insert" transform="translate(0 ' + (isOpen ? '-74' : '0') + ')"><rect x="69" y="123" width="182" height="149" rx="4" fill="' + paper + '" stroke="' + shadeHex(paper, -.21) + '"/><rect x="76" y="130" width="168" height="132" rx="2" fill="none" stroke="' + shadeHex(paper, -.12) + '"/></g>';
  const liningFace = '<g class="gift-stationery-lining"><path d="' + flap + '" fill="' + paper + '"/><g clip-path="url(#' + prefix + '-flap)">' + lining + '</g><path d="' + flap + '" fill="none" stroke="' + shadeHex(body, -.19) + '"/></g>';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="-4 -4 328 318" aria-hidden="true">
  <defs>
    ${gradient('face', [[0, shadeHex(body, -.12)], [1, shadeHex(body, -.28)]])}
    ${gradient('pocket', [[0, shadeHex(body, .06)], [.53, body], [1, shadeHex(body, -.14)]])}
    ${gradient('flap-paint', [[0, shadeHex(body, .14)], [1, body]])}
    <pattern id="${prefix}-liner" width="14" height="14" patternUnits="userSpaceOnUse"><rect width="14" height="14" fill="${paper}"/>${pattern}</pattern>
    <clipPath id="${prefix}-flap"><path d="${flap}"/></clipPath>
  </defs>
  <path d="${face}" fill="${tone('face')}"/>
  <g class="gift-stationery-open-flap" transform="translate(0 192) scale(1 -1)" opacity="${isOpen ? 1 : 0}">${liningFace}</g>
  ${insert}
  <path d="${pocket}" fill="${tone('pocket')}" stroke="${shadeHex(body, -.16)}" stroke-width="1"/>
  <path d="M1 304L114 190M319 304L206 190" fill="none" stroke="${shadeHex(body, -.23)}" stroke-opacity=".65"/>
  <g class="gift-stationery-closed-flap" opacity="${isOpen ? 0 : 1}">
    <path d="${flap}" fill="${tone('flap-paint')}" stroke="${shadeHex(body, -.18)}" stroke-width="1"/>
    <path d="M7 98L145 207Q160 217 175 207L313 98" fill="none" stroke="${shadeHex(body, .18)}" stroke-width=".7"/>
    <g class="gift-stationery-seal">${ornament}</g>
  </g>
  </svg>`;
}
