// SVGs loaded as images cannot inherit the page's font faces. Inline only the
// local subsets the browser selected for the glyphs on this cover.
const clean = value => value.replace(/["']/g, '').trim().toLowerCase();
const ranges = value => clean(value).replace(/\s+/g, '').replace(/(u\+|-)(0+)(?=[\da-f])/g, '$1');
const weight = value => (value || 'normal').replace('normal', '400').replace('bold', '700');
function fontRules(rules, result) {
  for (const rule of rules) {
    if (rule.type === CSSRule.FONT_FACE_RULE) result.push(rule.style);
    else if (rule.type === CSSRule.IMPORT_RULE) fontRules(rule.styleSheet.cssRules, result);
    else if (rule.cssRules) fontRules(rule.cssRules, result);
  }
}

export function dataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export async function decoded(source) {
  const image = new Image();
  // SVG decode can finish before its embedded fonts load. Drawing at that point
  // can permanently omit text from the first PNG in a fresh browser session.
  await new Promise((resolve, reject) => {
    image.onload = resolve;
    image.onerror = () => reject(new Error('IMAGE_UNAVAILABLE'));
    image.src = source;
  });
  await image.decode();
  if (!image.naturalWidth || !image.naturalHeight) throw new Error('IMAGE_UNAVAILABLE');
  return image;
}

export async function embedCoverFonts(svg) {
  const xml = new DOMParser().parseFromString(svg, 'image/svg+xml');
  const samples = new Map();
  for (const text of xml.querySelectorAll('text')) {
    const family = text.getAttribute('font-family') || 'Inter';
    const font = ['Plus Jakarta Sans','Lora','Inter','Bricolage Grotesque','Be Vietnam Pro'].includes(family)
      ? family : /Georgia|^serif$/.test(family) ? 'Lora' : 'Inter';
    text.setAttribute('font-family', font + ', ' + (font === 'Lora' ? 'serif' : 'sans-serif'));
    const descriptor = `${text.getAttribute('font-style') || 'normal'} ${text.getAttribute('font-weight') || '400'} 16px "${font}"`;
    samples.set(descriptor, (samples.get(descriptor) || '') + text.textContent);
  }
  await inlineFonts(xml, samples);
  return new XMLSerializer().serializeToString(xml);
}

export async function inlineFonts(xml, samples, { systemFonts = false } = {}) {
  const used = new Set();
  for (const [descriptor, chars] of samples) {
    if (!chars.trim()) continue;
    const faces = await document.fonts.load(descriptor, 'A' + chars);
    if ((!systemFonts && !faces.length) || faces.some(face => face.status !== 'loaded')) throw new Error('FONT_UNAVAILABLE');
    for (const face of faces) used.add(face);
  }
  const rules = [];
  for (const sheet of document.styleSheets) {
    if (!sheet.href || new URL(sheet.href, location.href).origin === location.origin) fontRules(sheet.cssRules, rules);
  }
  const css = await Promise.all([...used].map(async face => {
    const rule = rules.find(r => clean(r.getPropertyValue('font-family')) === clean(face.family) &&
      (r.getPropertyValue('font-style') || 'normal') === face.style && weight(r.getPropertyValue('font-weight')) === weight(face.weight) &&
      (!r.getPropertyValue('unicode-range') || ranges(r.getPropertyValue('unicode-range')) === ranges(face.unicodeRange)));
    const source = rule && /url\(["']?([^)'"]+)["']?\)/.exec(rule.getPropertyValue('src'))?.[1];
    if (!source) throw new Error('FONT_UNAVAILABLE');
    const path = new URL(source, location.href);
    if (path.origin !== location.origin || !/^\/assets\/fonts\/[\w./-]+\.woff2$/.test(path.pathname)) throw new Error('FONT_UNAVAILABLE');
    const response = await fetch(path.href, { credentials: 'same-origin' });
    if (!response.ok) throw new Error('FONT_UNAVAILABLE');
    const url = await dataUrl(new Blob([await response.arrayBuffer()], { type: 'font/woff2' }));
    return `@font-face{font-family:${rule.getPropertyValue('font-family')};font-style:${face.style};font-weight:${face.weight};unicode-range:${face.unicodeRange};src:url("${url}") format("woff2")}`;
  }));
  const style = xml.createElementNS('http://www.w3.org/2000/svg', 'style');
  style.textContent = css.join('\n');
  xml.documentElement.prepend(style);
}
