import { keepsakeBlocks } from './keepsake-blocks.js';

// Only the preset name is saved. Existing pages without one still use the main paper.
export const detailPalettes = Object.freeze({
  bloom: { paper: '#fff8e9', edge: '#ffb8ae', ink: '#55203f', accent: '#af2358', petal: '#fb547b', leaf: '#13766c', gold: '#ffb327', soft: '#ffe3dc' },
  lagoon: { paper: '#f4fff9', edge: '#8be0d0', ink: '#153e53', accent: '#00675f', petal: '#ff6859', leaf: '#007b81', gold: '#ffc738', soft: '#cff5eb' },
  iris: { paper: '#fff9ff', edge: '#cabbff', ink: '#382055', accent: '#6b38aa', petal: '#ae6aee', leaf: '#277676', gold: '#ffb331', soft: '#eee2ff' },
});

// Keep only the style references, never copy the main card's content, ink strokes or media.
export function mainCardStyle(card) {
  const text = card.elements.filter(item => item.type === 'text' && !item.hidden).map(item => item.props);
  const heading = text.reduce((best, props) => !best || props.size > best.size ? props : best, null);
  const body = text.find(props => props.binding === 'message') ?? text.find(props => props !== heading && !props.uppercase);
  return {
    title: { font: heading?.font ?? 'display', color: heading?.color ?? card.borderColor },
    body: { font: body?.font ?? 'sans', color: body?.color ?? heading?.color ?? card.borderColor },
    accent: { font: text.find(props => props.uppercase)?.font ?? 'sans', color: card.borderColor },
  };
}

export function detailLayers(elements, style, theme) {
  const tone = detailPalettes[theme];
  return elements.map(item => {
    if (!item.followFont && !item.followColor) return item;
    const props = { ...item.props };
    if (item.followFont && !tone) props.font = style[item.followFont].font;
    if (item.followColor) {
      const color = tone ? (item.followColor === 'accent' ? tone.accent : tone.ink) : style[item.followColor].color;
      props[item.type === 'shape' ? 'stroke' : 'color'] = color;
    }
    return { ...item, props };
  });
}

const parts = {
  calendar: ['month', 'weekdays', 'days', 'note'],
  countdown: ['title', 'numbers', 'units'],
  dateTime: ['weekday', 'time', 'date', 'note'],
  schedule: ['time', 'activity'],
  album: ['title', 'note'],
  map: ['address', 'button'],
  randomGift: ['title', 'prizes', 'button'],
  reply: ['title', 'labels', 'inputs', 'choices', 'button'],
};

export function fontParts(kind) {
  if (Object.hasOwn(keepsakeBlocks, kind)) return keepsakeBlocks[kind].copy.map((_, i) => 'line' + i);
  return parts[kind] ?? [];
}
