import { CardView } from '../../card-studio/render/card.js';
import { cardText } from '../../card-studio/card-text.js';
import { decoded } from '../cover-fonts.js';
import { publishedPicture } from '../published-cover.js';
import { envelopeArt, raster } from '../studio-art.js';
import { giftQrDataUrl } from '../qr.js';

export function createSocialArt(cover, endpoint, url, signal) {
  const doc = cover.document;
  const design = doc?.cardStudio;
  const assetUrl = id => endpoint + '/assets/' + encodeURIComponent(id);
  const cache = new Map();
  function once(key, load) {
    if (!cache.has(key)) cache.set(key, load().catch(error => { cache.delete(key); throw error; }));
    return cache.get(key);
  }
  return async options => {
    const { format, name, message } = options;
    // Every exported file must contain the regular gift URL, even if it is a video.
    const art = { qr: await once('qr', () => decoded(giftQrDataUrl(url))) };
    if (!design) {
      art.picture = await once('picture', async () => cover.limited
        ? decoded(cover.preview) : (await publishedPicture(cover, endpoint)).image);
      return art;
    }
    if (format !== 'card') Object.assign(art, await once('envelope', () => envelopeArt(design, assetUrl, signal)));
    if (format !== 'envelope') {
      art.card = await once('card-' + name + '-' + message, () => {
        const text = element => {
          const binding = element.props.binding;
          if ((!name && binding === 'recipientName') || (!message && binding === 'message')) return '';
          return cardText(doc, element);
        };
        return raster(new CardView({ assetUrl, text, thumbnail: true }).render(design), 840, signal);
      });
    }
    if (name) art.name = doc.bindings?.recipientName?.value;
    return art;
  };
}
