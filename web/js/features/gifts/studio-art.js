import { EnvelopeView } from '../card-studio/render/envelope.js';
import { applyBackground, fitSurfaceImage } from '../card-studio/render/paint.js';
import { dataUrl, decoded, inlineFonts } from './cover-fonts.js';

const properties = ('display position top left width height box-sizing overflow clip-path border border-radius ' +
  'transform transform-origin opacity z-index isolation filter object-fit object-position background-color background-image ' +
  'background-size background-position box-shadow padding margin flex-direction align-items justify-content gap ' +
  'mask-image mask-position mask-size mask-repeat ' +
  'font-family font-size font-style font-weight line-height color text-align white-space text-transform text-decoration ' +
  'letter-spacing overflow-wrap word-break text-shadow').split(' ');

// Rasterize a fixed-size Studio layer once. SVG images cannot load external resources,
// so inline local photos, illustrations and the font subsets used by this layer.
export async function raster(layer, height, signal) {
  Object.assign(layer.style, { position: 'relative', width: '600px', height: height + 'px' });
  const host = document.createElement('div');
  host.inert = true;
  Object.assign(host.style, { position: 'fixed', left: '-2000px', top: '0' });
  host.append(layer);
  document.body.append(host);
  try {
    const files = new Map();
    async function embed(path) {
      if (path.startsWith('data:image/')) return path;
      const url = new URL(path, location.href);
      if (url.origin !== location.origin) throw new Error('IMAGE_ORIGIN');
      if (!files.has(url.href)) files.set(url.href, fetch(url, { signal, cache: 'no-store' }).then(response => {
        if (!response.ok || !response.headers.get('content-type')?.startsWith('image/')) throw new Error('IMAGE_UNAVAILABLE');
        return response.blob().then(dataUrl);
      }));
      return files.get(url.href);
    }
    await Promise.all([...layer.querySelectorAll('image, img')].map(async node => {
      const attr = node.localName === 'img' ? 'src' : 'href';
      const path = node.getAttribute(attr);
      if (!path) return;
      const embedded = await embed(path);
      node.setAttribute(attr, embedded);
      if (node.hasAttribute('data-surface-crop')) fitSurfaceImage(node, await decoded(embedded));
      if (attr !== 'src') return;
      // Safari vẽ <img decoding="async"> trong ảnh SVG sau khi ảnh SVG đã báo sẵn sàng, nên lần vẽ
      // lên canvas bị thiếu ảnh (ví dụ ảnh trong khung vòm của thiệp). Ép giải mã đồng bộ khi chụp.
      node.decoding = 'sync';
      await node.decode();
    }));
    const samples = new Map();
    const styles = [];
    for (const node of [layer, ...layer.querySelectorAll('*')]) {
      const isSvg = node instanceof SVGElement;
      if (isSvg && !['svg', 'text', 'tspan'].includes(node.localName)) continue;
      const style = getComputedStyle(node);
      if ([...node.childNodes].some(child => child.nodeType === 3 && child.textContent.trim())) {
        const font = style.fontStyle + ' ' + style.fontWeight + ' 16px ' + style.fontFamily;
        samples.set(font, (samples.get(font) || '') + node.textContent);
      }
      const props = isSvg && node.localName !== 'svg' ? properties.filter(key => key.startsWith('font-')) : properties;
      styles.push([node, props.map(key => key + ':' + style.getPropertyValue(key)).join(';')]);
    }
    await Promise.all(styles.map(async ([node, css]) => {
      for (const [whole, path] of css.matchAll(/url\("([^"]+)"\)/g)) {
        if (!path.startsWith('#')) css = css.replace(whole, 'url("' + await embed(path) + '")');
      }
      node.style.cssText = css;
    }));
    // Phóng gấp đôi bằng CSS transform bên trong foreignObject: Safari/WebKit không co giãn nội dung HTML
    // theo viewBox, nếu dùng viewBox thì lớp chỉ phủ 1/4 ảnh (phong thư nhỏ một nửa và lệch trái).
    const xml = new DOMParser().parseFromString(
      `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="${2 * height}"><foreignObject width="1200" height="${2 * height}"/></svg>`,
      'image/svg+xml');
    const scaled = document.createElement('div');
    Object.assign(scaled.style, { width: '600px', height: height + 'px', transform: 'scale(2)', transformOrigin: '0 0' });
    scaled.append(layer);
    xml.documentElement.firstChild.append(scaled);
    await inlineFonts(xml, samples, { systemFonts: true });
    signal.throwIfAborted();
    const svg = new XMLSerializer().serializeToString(xml);
    const image = await decoded('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg));
    const surface = document.createElement('canvas');
    surface.width = 1200;
    surface.height = height * 2;
    surface.getContext('2d').drawImage(image, 0, 0);
    return surface;
  } finally { host.remove(); }
}

export async function envelopeArt(design, assetUrl, signal) {
  const view = new EnvelopeView({ signal });
  view.render(design, { assetUrl });
  const part = (...classes) => {
    const layer = document.createElement('div');
    layer.className = 'cs-env';
    for (const name of classes) {
      const source = view.body.querySelector(name);
      if (source) layer.append(source.cloneNode(true));
    }
    return raster(layer, 400, signal);
  };
  const [inside, pocket, flap, seal] = await Promise.all([
    part('.cs-env__inside'), part('.cs-env__pocket', ':scope > .cs-env__stickers'),
    part('.cs-env__flap-out'), part('.cs-env__seal'),
  ]);
  return { inside, pocket, flap, seal };
}

// A plain cover preserves the published aspect ratio and the sealed envelope.
// Only social posters add a QR, a headline and a selectable background.
export async function studioCover(doc, endpoint) {
  const design = doc.cardStudio;
  const { width, height } = doc.artboard.baseSize;
  const assetUrl = id => endpoint + '/assets/' + encodeURIComponent(id);
  const controller = new AbortController();
  try {
    const background = document.createElement('div');
    applyBackground(background, design.background, assetUrl);
    const [surface, art] = await Promise.all([
      raster(background, Math.round(600 * height / width), controller.signal),
      envelopeArt(design, assetUrl, controller.signal),
    ]);
    const ctx = surface.getContext('2d');
    const w = Math.min(surface.width * .86, surface.height * 1.2);
    const h = w * 2 / 3;
    ctx.shadowColor = '#210c2940';
    ctx.shadowBlur = 32;
    ctx.shadowOffsetY = 20;
    for (const layer of [art.inside, art.pocket, art.flap, art.seal]) {
      ctx.drawImage(layer, (surface.width - w) / 2, (surface.height - h) / 2, w, h);
      ctx.shadowColor = 'transparent';
    }
    return { image: surface, width, height, background: design.background.color };
  } finally { controller.abort(); }
}
