export const STATIONERY_APPEARANCE = 'stationery-v2';
export const STICKER_PEEK_APPEARANCE = 'stationery-stickers-v3';
export const POPUP_ICONS = Object.freeze({
  letter: [
    'M8 18h48v31a2 2 0 0 1-2 2H10a2 2 0 0 1-2-2Z',
    'm8 20 24 18 24-18M9 49l16-16m14 0 16 16'
  ],
  calendar: [
    'M11 17h39a3 3 0 0 1 3 3v27a3 3 0 0 1-3 3H11a3 3 0 0 1-3-3V20a3 3 0 0 1 3-3Z',
    'M8 26h45M19 13v9m23-9v9M16 34h5m-5 8h5m5 0h4',
    'M44 35a5 5 0 0 1 5 5c0 4-5 8-5 8s-5-4-5-8a5 5 0 0 1 5-5Z'
  ],
  gift: [
    'M12 31h40v20H12zm-3-8h46v8H9zm23 0v28',
    'M32 23c-4-13-16-13-16-6 0 4 6 6 16 6Zm0 0c4-13 16-13 16-6 0 4-6 6-16 6Z',
    'm28 22-6 11m14-11 6 11'
  ],
  attire: [
    'M29 17a4 4 0 1 1 7 3l-4 3v3m0 0L9 41a2 2 0 0 0 1 4h44a2 2 0 0 0 1-4L32 26Z',
    'm20 45 3 6h18l3-6'
  ],
  party: [
    'm12 53 9-28 19 19-28 9Zm9-28c7 1 18 10 19 19M17 40l9 9',
    'M36 28c4-3 4-7 3-11m5 19c3-5 8-7 13-7M27 20c1-4 0-7-2-10m32 29 3 2m-7-24 3-3m-8 7 3-1'
  ],
  star: [
    'M32 10l6 15 16 1-12 10 4 16-14-9-14 9 4-16-12-10 16-1Z',
    'M11 12v8m-4-4h8m40 27v8m-4-4h8'
  ],
});
export const DEFAULT_POPUP_ICONS = Object.freeze(['letter', 'calendar', 'gift', 'star']);
export const popupIconAt = (entry, index) => entry.icon || DEFAULT_POPUP_ICONS[index];
export const supportsStationery = props => props.kind === 'popup-card' && [STATIONERY_APPEARANCE, STICKER_PEEK_APPEARANCE].includes(props.appearance);

// The closed view is used by the cover, Canvas and the live player. Keeping a
// separate hinged flap lets the body remain in the same position during play.
export function stationeryCoverSvg(width, height, { appearance, color, accentColor = '#352752', detailColor = '#E1AC70' }) {
  if (appearance === STICKER_PEEK_APPEARANCE) {
    return '<g transform="scale(' + (width / 300) + ' ' + (height / 234) + ')">' +
      '<rect x="5" y="103" width="290" height="126" rx="7" fill="' + accentColor + '" opacity=".22"/>' +
      '<rect x="3" y="96" width="294" height="128" rx="7" fill="' + color + '" stroke="' + accentColor + '" stroke-opacity=".35"/>' +
      '<path d="M5 222 137 147M295 222 163 147" fill="none" stroke="' + accentColor + '" opacity=".22"/>' +
      '<path d="M5 97H295L165 174Q150 184 135 174Z" fill="' + detailColor + '" opacity=".24"/>' +
      '<path d="M5 98H295L165 175Q150 185 135 175Z" fill="none" stroke="' + accentColor + '" opacity=".25"/>' +
      '<circle cx="150" cy="167" r="12" fill="' + accentColor + '"/>' +
      '<path d="M150 161l2 4 4 2-4 2-2 4-2-4-4-2 4-2Z" fill="' + color + '"/>' +
      '</g>';
  }
  return '<g transform="scale(' + (width / 300) + ' ' + (height / 234) + ')">' +
    '<rect x="7" y="119" width="286" height="109" rx="6" fill="#201523" opacity=".18"/>' +
    '<rect x="6" y="115" width="288" height="109" rx="6" fill="' + color + '" stroke="' + accentColor + '"/>' +
    '<path d="M7 223 133 181M293 223 167 181" fill="none" stroke="' + accentColor + '" opacity=".21"/>' +
    '<path d="M7 115H293L162 190Q150 200 138 190Z" fill="' + detailColor + '" opacity=".30"/>' +
    '<path d="M7 116H293L162 191Q150 201 138 191Z" fill="none" stroke="' + accentColor + '" opacity=".22"/>' +
    '<circle cx="150" cy="176" r="13" fill="' + accentColor + '" stroke="' + detailColor + '"/>' +
    '<path d="M150 169l2 5 5 2-5 2-2 5-2-5-5-2 5-2Z" fill="none" stroke="' + color + '" stroke-width="1.2"/>' +
    '</g>';
}
