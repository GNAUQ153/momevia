import { svg, uid } from '../paint.js';

function arcPath(width, height, fontSize, curve) {
  const strength = Math.abs(curve) / 100;
  const direction = Math.sign(curve);
  const angle = Math.PI * strength;
  const inset = fontSize * (.22 + .66 * strength);
  const spanX = 2 * Math.sin(Math.min(angle, Math.PI / 2));
  const spanY = 1 - Math.cos(angle);
  const radius = Math.max(1, Math.min((width - 2 * inset) / spanX, (height - 2 * inset) / spanY));
  const centerY = height / 2 + direction * radius * (1 + Math.cos(angle)) / 2 + fontSize * .26 * (1 - strength);
  const x = width / 2;
  const y = centerY - direction * radius * Math.cos(angle);
  const dx = radius * Math.sin(angle);
  const sweep = direction > 0 ? 1 : 0;
  const arc = `A${radius} ${radius} 0 0 ${sweep}`;
  return `M${x - dx} ${y} ${arc} ${x} ${centerY - direction * radius} ${arc} ${x + dx} ${y}`;
}

export function curvedText(model, label) {
  const { width, height, props } = model;
  const { align, curve, emphasis, size, uppercase } = props;
  const strength = Math.abs(curve) / 100;
  const circle = strength === 1;
  const fontSize = Math.min(size, Math.min(width, height) * (.24 + .9 * (1 - strength)));
  const textLabel = value => uppercase ? value.toLocaleUpperCase() : value;
  const summary = textLabel(label.replace(/\s+/g, ' ').trim());
  const highlight = textLabel(emphasis?.trim() ?? '');
  const match = highlight ? summary.indexOf(highlight) : -1;
  const id = uid('curved-text');
  const path = svg('path', { id, d: arcPath(width, height, fontSize, curve) });
  const anchor = { left: 'start', right: 'end' }[align] ?? 'middle';
  const offset = { start: '2%', end: '98%', middle: '50%' }[anchor];
  const track = svg('textPath', { href: '#' + id, startOffset: offset });
  if (match < 0) track.textContent = summary;
  else track.append(summary.slice(0, match), svg('tspan', { 'font-style': 'italic' }, highlight),
    summary.slice(match + highlight.length));
  const text = svg('text', { fill: 'currentColor', 'text-anchor': anchor }, track);
  if (fontSize !== size) text.style.fontSize = fontSize + 'px';
  const art = svg('svg', { class: 'cs-curved-text', viewBox: `0 0 ${width} ${height}` }, svg('defs', {}, path), text);

  const fit = () => {
    if (!art.isConnected) return;
    text.removeAttribute('textLength');
    const length = text.getComputedTextLength();
    const available = path.getTotalLength() * .96;
    if (!length || (length <= available && (!circle || Array.from(summary).length < 2))) return;
    // Khép vòng với chữ ngắn bằng khoảng cách giữa các ký tự.
    text.setAttribute('lengthAdjust', length > available ? 'spacingAndGlyphs' : 'spacing');
    text.setAttribute('textLength', String(available));
  };
  requestAnimationFrame(() => {
    fit();
    if (art.isConnected && document.fonts?.status === 'loading') void document.fonts.ready.then(fit);
  });
  return art;
}
