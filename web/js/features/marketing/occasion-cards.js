import { t } from '../../core/i18n.js';
import { occasionPhotoUrl } from '../../shared/card-studio/occasion-photos.js';

const birthdayCake = '/assets/event-cards/birthday-859492553d0a.webp';
const birthdayGroup = '/assets/event-cards/birthday-album-5190e92b69f2.webp';
const birthdayPortrait = '/assets/envelope-studio/original-seven/disco-birthday/disco-photo.png';
const christmasArt = name => '/assets/card-studio/christmas-stickers/christmas-' + name + '.png';
const sample = (templateId, ...photos) => ({ templateId, photos });
// A preview can use a Studio layout with copy and artwork for a different occasion.
const themedSample = (templateId, photos = [], stickers) => ({ templateId, photos, stickers, themed: true });

const themedHeadlines = {
  birthday: 'cardStudio.template.y2k-starlight.kicker',
  graduation: 'cardStudio.template.grad-tassel.headline',
  christmas: 'cardStudio.template.christmas-snowglobe.headline',
  meetup: 'cardStudio.template.editorial-noir.headline',
  anniversary: 'cardStudio.template.valentine-post.headline',
};

const samplesByOccasion = {
  birthday: [
    sample('y2k-starlight', birthdayGroup),
    themedSample('cherry-post', [birthdayCake]),
    themedSample('grad-yearbook', [birthdayGroup, birthdayPortrait], ['washi', 'balloon']),
    themedSample('new-year-ticket', [birthdayPortrait], ['disco', 'balloon', 'sparkle']),
    themedSample('wedding-postdate', [birthdayCake, birthdayGroup], ['postmark', 'sparkle']),
    themedSample('editorial-noir', [birthdayGroup], ['balloon']),
    themedSample('march-bouquet', [birthdayCake], ['cutout-sheet-77-kraft-tulips-horizontal', 'daisy']),
    themedSample('grad-front-row', ['/assets/event-cards/realistic-v3/cake-unlit-d1cda2f68ec2.webp'], ['balloon', 'sparkle']),
  ],
  graduation: [
    sample('grad-tassel'),
    sample('grad-yearbook'),
    themedSample('editorial-noir', [occasionPhotoUrl('graduationClass')]),
    sample('grad-compass'),
    sample('grad-family'),
    sample('grad-front-row'),
    sample('grad-afterparty'),
    themedSample('teachers-keepsake', [occasionPhotoUrl('graduationCap')]),
  ],
  christmas: [
    sample('christmas-classic', occasionPhotoUrl('christmas')),
    sample('christmas-snowglobe'),
    themedSample('cherry-post', [christmasArt('ribbon-tree')], ['christmas-holly-bells', 'christmas-ruby-bauble']),
    themedSample('editorial-noir', [christmasArt('framed-sleigh')], ['christmas-berry-sprig']),
    themedSample('grad-yearbook', [occasionPhotoUrl('christmas'), christmasArt('north-pole-letters')], ['christmas-velvet-bow', 'christmas-crest-wax-seal']),
    themedSample('wedding-garden', [christmasArt('santa-with-tree')], ['christmas-toile-stocking', 'christmas-berry-sprig', 'christmas-holly-bells']),
    themedSample('y2k-starlight', [christmasArt('sweater-bear')], ['christmas-striped-bauble', 'christmas-striped-candy-cane', 'sparkle']),
    themedSample('new-year-ticket', [occasionPhotoUrl('christmas')], ['christmas-gingerbread', 'christmas-carol-book', 'christmas-ruby-bauble']),
  ],
  meetup: [
    sample('editorial-noir', occasionPhotoUrl('newYear')),
    sample('mid-autumn-table'),
    sample('cherry-post', birthdayGroup),
    sample('new-year-ticket'),
    sample('tet-homecoming'),
    themedSample('wedding-garden', [birthdayGroup]),
    themedSample('grad-afterparty', [occasionPhotoUrl('newYear')]),
    themedSample('grad-yearbook', [birthdayGroup, occasionPhotoUrl('midAutumn')], ['washi', 'porcelain-tea-set']),
  ],
  anniversary: [
    themedSample('ivory-romance', [occasionPhotoUrl('weddingPortrait')]),
    themedSample('wedding-postdate'),
    sample('valentine-post'),
    themedSample('wedding-garden'),
    themedSample('wedding-swans'),
    themedSample('wedding-evening'),
    themedSample('wedding-vermilion'),
    themedSample('wedding-tea'),
  ],
  other: [
    sample('tet-homecoming'),
    sample('march-bouquet'),
    sample('october-flower-cart'),
    sample('teachers-keepsake'),
    sample('new-year-ticket'),
    sample('mid-autumn-table'),
    sample('valentine-post'),
    sample('cherry-post', occasionPhotoUrl('womensDay')),
  ],
};

const recipientGroups = [
  ['Phương Linh', 'Gia Huy', 'Khánh Vy', 'Đức Anh'],
  ['Bảo Ngọc', 'Tuấn Kiệt', 'Thanh Hà', 'Hoài An'],
];

function previewDesign(createCardDesign, { templateId, photos, stickers, themed }, occasion) {
  const copyOverrides = themed ? {
    kicker: 'home.landing.occasion.' + occasion,
    headline: themedHeadlines[occasion],
  } : {};
  const design = createCardDesign({
    templateId,
    copy: key => t(copyOverrides[key.split('.').at(-1)] ?? key),
  });
  let photoIndex = 0;
  let stickerIndex = 0;
  for (const element of design.card.elements) {
    if (element.type === 'image' && photos.length) {
      const index = photoIndex++;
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
          const holder = document.createElement('span');
          holder.className = 'occasion-card';
          const sample = samples[side * recipients.length + index];
          const sampleCopy = { ...copy, recipientName };
          const view = new CardView({
            assetUrl: index => sample.photos[index] ?? '',
            text: element => sampleCopy[element.props.binding] ?? element.props.text,
          });
          holder.append(view.render(previewDesign(createCardDesign, sample, occasion)));
          group.append(holder);
        }
        return group;
      });
      art.replaceChildren(...groups);
      art.dataset.cardPreview = 'ready';
    } catch {
      delete art.dataset.cardPreview;
    }
  }
  const activate = event => {
    const label = event.target.closest('.landing-occasion, .landing-occasion__preview');
    if (label) void render(label.parentElement);
  };
  for (const type of ['pointerover', 'focusin', 'click']) section.addEventListener(type, activate, { signal });
  const compact = matchMedia('(max-width: 720px), (hover: none), (pointer: coarse)');
  const renderCompactSelection = () => {
    if (!compact.matches) return;
    const row = section.querySelector('.landing-occasion__preview[aria-pressed="true"]')?.parentElement;
    if (row) void render(row);
  };
  compact.addEventListener('change', renderCompactSelection, { signal });
  renderCompactSelection();
}
