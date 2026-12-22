import { message, setAttr, t } from '../../core/i18n.js';
import { designSetUrl } from '../../core/design-set-url.js';
import { occasionPhotoUrl } from '../../shared/card-studio/media/occasion-photos.js';
import { mountOccasionMotion } from './occasion-motion.js';

const showcasePhoto = name => '/assets/occasion-showcase/' + name + '.webp';
const christmasArt = name => '/assets/card-studio/christmas-stickers/christmas-' + name + '.png';
const sample = (templateId, ...photos) => ({ templateId, photos });
// A preview can use a Studio layout with copy and artwork for a different occasion.
const themedSample = (templateId, photos, stickers) => ({ templateId, photos, stickers, themed: true });

const themedHeadlines = {
  birthday: 'cardStudio.template.y2k-starlight.kicker',
  graduation: 'cardStudio.template.grad-tassel.headline',
  christmas: 'cardStudio.template.christmas-snowglobe.headline',
  meetup: 'cardStudio.template.editorial-noir.headline',
  anniversary: 'cardStudio.template.valentine-post.headline',
};

const samplesByOccasion = {
  birthday: [
    sample('y2k-starlight', '/assets/event-cards/birthday-album-5190e92b69f2.webp'),
    themedSample('cherry-post', ['/assets/event-cards/birthday-859492553d0a.webp']),
    themedSample('grad-yearbook', [showcasePhoto('birthday-cupcakes'), showcasePhoto('birthday-gifts')], ['washi', 'balloon']),
    themedSample('new-year-ticket', ['/assets/envelope-studio/original-seven/disco-birthday/disco-photo.png'], ['disco', 'balloon', 'sparkle']),
    themedSample('wedding-postdate', [showcasePhoto('birthday-balloons'), '/assets/event-cards/natural-v4/confetti-49ba23ce1802.webp'], ['postmark', 'sparkle']),
    themedSample('editorial-noir', [showcasePhoto('birthday-portrait')], ['balloon']),
    themedSample('march-bouquet', ['/assets/envelope-studio/original-seven/birthday-dinner/dinner-scene.png'], ['cutout-sheet-77-kraft-tulips-horizontal', 'daisy']),
    themedSample('grad-front-row', ['/assets/event-cards/realistic-v3/cake-unlit-d1cda2f68ec2.webp'], ['balloon', 'sparkle']),
  ],
  graduation: [
    sample('grad-tassel', occasionPhotoUrl('graduationClass')),
    sample('grad-yearbook', showcasePhoto('graduation-campus'), occasionPhotoUrl('graduationPortrait')),
    themedSample('editorial-noir', [showcasePhoto('graduation-diploma')]),
    sample('grad-compass', '/assets/card-studio/reference-stickers/sheet-grad-graduation-cap-on-books.webp'),
    sample('grad-family', showcasePhoto('graduation-family')),
    sample('grad-front-row', occasionPhotoUrl('graduationCap')),
    sample('grad-afterparty', showcasePhoto('graduation-toast')),
    themedSample('teachers-keepsake', ['/assets/card-studio/reference-stickers/sheet-grad-gold-tassel-graduation-cap.webp']),
  ],
  christmas: [
    sample('christmas-classic', occasionPhotoUrl('christmas')),
    sample('christmas-snowglobe', '/assets/event-cards/natural-v4/winter-wishes-2026-6ce403848a79.webp'),
    themedSample('cherry-post', [christmasArt('ribbon-tree')], ['christmas-holly-bells', 'christmas-ruby-bauble']),
    themedSample('editorial-noir', [christmasArt('framed-sleigh')], ['christmas-berry-sprig']),
    themedSample('grad-yearbook', [christmasArt('carousel'), christmasArt('north-pole-letters')], ['christmas-velvet-bow', 'christmas-crest-wax-seal']),
    themedSample('wedding-garden', [christmasArt('santa-with-tree')], ['christmas-toile-stocking', 'christmas-berry-sprig', 'christmas-holly-bells']),
    themedSample('y2k-starlight', [christmasArt('sweater-bear')], ['christmas-striped-bauble', 'christmas-striped-candy-cane', 'sparkle']),
    themedSample('new-year-ticket', [christmasArt('tree-car')], ['christmas-gingerbread', 'christmas-carol-book', 'christmas-ruby-bauble']),
  ],
  meetup: [
    sample('editorial-noir', showcasePhoto('meetup-dinner')),
    sample('mid-autumn-table', occasionPhotoUrl('midAutumn')),
    sample('cherry-post', showcasePhoto('meetup-picnic')),
    sample('new-year-ticket', occasionPhotoUrl('newYear')),
    sample('tet-homecoming', occasionPhotoUrl('tet')),
    themedSample('wedding-garden', [showcasePhoto('meetup-rooftop')]),
    themedSample('grad-afterparty', [showcasePhoto('meetup-coffee')]),
    themedSample('grad-yearbook', [showcasePhoto('garden-dinner'), '/assets/event-cards/realistic-v3/porch-8bd7199b4353.webp'], ['washi', 'porcelain-tea-set']),
  ],
  anniversary: [
    themedSample('ivory-romance', [occasionPhotoUrl('weddingPortrait')]),
    themedSample('wedding-postdate', [occasionPhotoUrl('weddingLetter'), showcasePhoto('anniversary-rings')]),
    sample('valentine-post', occasionPhotoUrl('valentine')),
    themedSample('wedding-garden', [showcasePhoto('anniversary-couple')]),
    themedSample('wedding-swans', [showcasePhoto('anniversary-swans')]),
    themedSample('wedding-evening', ['/assets/event-cards/correspondence-v1/postcard-b588bb797a1d.webp']),
    themedSample('wedding-vermilion', ['/assets/event-cards/natural-v4/velvet-valentine-2027-open-d71222ef7654.webp']),
    themedSample('wedding-tea', ['/assets/event-cards/realistic-v3/film-box-21a90d4bb329.webp']),
  ],
  other: [
    sample('tet-homecoming', '/assets/event-cards/natural-v4/spring-blessing-2027-5a605ee775c7.webp'),
    sample('march-bouquet', occasionPhotoUrl('womensDay')),
    sample('october-flower-cart', occasionPhotoUrl('vietnameseWomensDay')),
    sample('teachers-keepsake', occasionPhotoUrl('teachersDay')),
    sample('new-year-ticket', '/assets/event-cards/natural-v4/new-year-spark-2027-open-fb3b06cc91cb.webp'),
    sample('mid-autumn-table', '/assets/event-cards/natural-v4/element-3d-moon-645323c35d51.webp'),
    sample('valentine-post', '/assets/event-cards/natural-v4/love-letter-425ee37a4cc2.webp'),
    sample('cherry-post', '/assets/event-cards/natural-v4/peachy-day-888ab8292e7e.webp'),
  ],
};

const recipientGroups = [
  ['Phương Linh', 'Gia Huy', 'Khánh Vy', 'Đức Anh'],
  ['Bảo Ngọc', 'Tuấn Kiệt', 'Thanh Hà', 'Hoài An'],
];

const previewLayout = {
  'editorial-noir': { recipient: { x: 24, width: 552 } },
  'y2k-starlight': {
    recipient: { y: 114, height: 210 },
    photo: { x: 182, y: 336, width: 236, height: 236 },
  },
};

function previewDesign(createCardDesign, { templateId, photos, stickers, themed }, occasion) {
  const copyOverrides = themed ? {
    kicker: 'home.landing.occasion.' + occasion,
    headline: themedHeadlines[occasion],
  } : {};
  const design = createCardDesign({
    templateId,
    copy: key => t(copyOverrides[key.split('.').at(-1)] ?? key),
  });
  const layout = previewLayout[templateId];
  let photoIndex = 0;
  let stickerIndex = 0;
  for (const element of design.card.elements) {
    if (element.type === 'text' && element.props.binding === 'recipientName') {
      element.props.size *= 1.3;
      Object.assign(element, layout?.recipient);
    }
    if (element.type === 'image') {
      const index = photoIndex++;
      Object.assign(element, layout?.photo);
      Object.assign(element.props, { assetId: String(index), focusX: .5, focusY: .5 });
    }
    if (element.type === 'sticker' && stickers) {
      Object.assign(element.props, { sticker: stickers[stickerIndex++], animate: false });
    }
  }
  return design;
}

export function mountOccasionCards(root, signal) {
  const section = root.querySelector('[data-occasions]');
  if (!section) return;
  const compact = matchMedia('(max-width: 720px), (hover: none), (pointer: coarse)');
  const refreshMotion = mountOccasionMotion(section.querySelector('.landing-occasions__list'), compact, signal);
  let modules;
  async function render(row) {
    const art = row.querySelector('.landing-occasion__art');
    const occasion = row.dataset.occasion;
    const samples = samplesByOccasion[occasion];
    if (!art || !samples || art.dataset.cardPreview) return;
    art.dataset.cardPreview = 'loading';
    try {
      modules ??= Promise.all([
        import('../../shared/card-studio/index.js'),
        import('../card-studio/render/card.js'),
      ]);
      const [{ createCardDesign }, { CardView }] = await modules;
      if (signal.aborted) return;
      const copy = {
        senderName: t('cardStudio.sample.sender'),
        message: t('cardStudio.sample.message'),
      };
      const groups = recipientGroups.map((recipients, side) => {
        const group = document.createElement('span');
        group.className = 'landing-occasion__side';
        for (const [index, recipientName] of recipients.entries()) {
          const sample = samples[side * recipients.length + index];
          const holder = document.createElement('a');
          holder.className = 'occasion-card';
          holder.href = designSetUrl(sample.templateId);
          holder.dataset.link = '';
          setAttr(holder, 'aria-label', message(`cardStudio.template.${sample.templateId}.name`));
          const sampleCopy = { ...copy, recipientName };
          const view = new CardView({
            assetUrl: index => sample.photos[index] ?? '',
            text: element => sampleCopy[element.props.binding] ?? element.props.text,
          });
          const face = view.render(previewDesign(createCardDesign, sample, occasion));
          face.setAttribute('aria-hidden', 'true');
          holder.append(face);
          group.append(holder);
        }
        return group;
      });
      art.replaceChildren(...groups);
      art.toggleAttribute('inert', compact.matches);
      art.removeAttribute('aria-hidden');
      art.dataset.cardPreview = 'ready';
      refreshMotion();
    } catch {
      delete art.dataset.cardPreview;
    }
  }
  const activate = event => {
    if (compact.matches && !event.target.closest('.landing-occasion__preview')) return;
    const row = event.target.closest('[data-occasion]');
    if (!row) return;
    if (event.type === 'pointerover' && event.target.closest('.landing-occasion') && !row.hasAttribute('data-occasion-focus')) {
      section.querySelector('[data-occasion-focus]')?.removeAttribute('data-occasion-focus');
    }
    void render(row);
  };
  // occasionselect: dịp được chọn tự động khi lướt trang trên mobile/tablet.
  for (const type of ['pointerover', 'click', 'occasionselect']) section.addEventListener(type, activate, { signal });
  section.addEventListener('focusin', event => {
    const row = event.target.closest('[data-occasion]');
    if (row && !compact.matches && event.target.matches(':focus-visible')) row.setAttribute('data-occasion-focus', '');
    activate(event);
  }, { signal });
  section.addEventListener('focusout', event => {
    const row = event.target.closest('[data-occasion]');
    const next = event.relatedTarget;
    // Keep the card focusable for the create dialog's focus restoration on close.
    if (row && !row.contains(next) && !next?.closest?.('dialog.create-dialog')) {
      row.removeAttribute('data-occasion-focus');
    }
  }, { signal });
  const syncCompactPreview = () => {
    for (const art of section.querySelectorAll('.landing-occasion__art[data-card-preview="ready"]')) {
      art.toggleAttribute('inert', compact.matches);
    }
    if (!compact.matches) return;
    section.querySelector('[data-occasion-focus]')?.removeAttribute('data-occasion-focus');
    const row = section.querySelector('.landing-occasion__preview[aria-pressed="true"]')?.parentElement;
    if (row) void render(row);
  };
  compact.addEventListener('change', syncCompactPreview, { signal });
  syncCompactPreview();
}
