// Blend six-digit RGB colours with the same rounding for materials and previews.
export function mix(hex, target, amount) {
  const parse = value => [1, 3, 5].map(index => Number.parseInt(value.slice(index, index + 2), 16));
  const [a, b] = [parse(hex), parse(target)];
  return '#' + a.map((channel, index) => Math.round(channel + (b[index] - channel) * amount).toString(16).padStart(2, '0')).join('');
}

export const lighten = (hex, amount) => mix(hex, '#ffffff', amount);
export const darken = (hex, amount) => mix(hex, '#000000', amount);
