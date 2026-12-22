import { createDocument } from '../../../web/js/shared/canvas/index.js';
import { createCardDesign } from '../../../web/js/shared/card-studio/index.js';
import { serverText } from '../../shared/locale.mjs';
import { authoredSetDefinition } from './set-editor.mjs';

const variants = {
  birthday: [
    { id: 'birthday-cherry-cake', base: 'cherry-post', vi: 'Bánh kem anh đào', en: 'Cherry Birthday Cake', recipient: 'Gia Huy', photos: ['birthdayCake'] },
    { id: 'birthday-photo-keepsake', base: 'grad-yearbook', vi: 'Kỷ niệm sinh nhật', en: 'Birthday Photo Keepsake', recipient: 'Khánh Vy', photos: ['birthdayCupcakes', 'birthdayGifts'], stickers: ['washi', 'balloon'] },
    { id: 'birthday-disco-ticket', base: 'new-year-ticket', vi: 'Vé tiệc disco', en: 'Disco Birthday Ticket', recipient: 'Đức Anh', photos: ['birthdayDisco'], stickers: ['disco', 'balloon', 'sparkle'] },
    { id: 'birthday-balloon-post', base: 'wedding-postdate', vi: 'Bưu thiếp bóng bay', en: 'Birthday Balloon Post', recipient: 'Bảo Ngọc', photos: ['birthdayBalloons', 'birthdayConfetti'], stickers: ['postmark', 'sparkle'] },
    { id: 'birthday-editorial', base: 'editorial-noir', vi: 'Sinh nhật Editorial', en: 'Editorial Birthday', recipient: 'Tuấn Kiệt', photos: ['birthdayPortrait'], stickers: ['balloon'] },
    { id: 'birthday-dinner-bouquet', base: 'march-bouquet', vi: 'Hoa cho tiệc sinh nhật', en: 'Birthday Dinner Bouquet', recipient: 'Thanh Hà', photos: ['birthdayDinner'], stickers: ['cutout-sheet-77-kraft-tulips-horizontal', 'daisy'] },
    { id: 'birthday-candlelight', base: 'grad-front-row', vi: 'Sinh nhật dưới ánh nến', en: 'Candlelight Birthday', recipient: 'Hoài An', photos: ['birthdayCandle'], stickers: ['balloon', 'sparkle'], effect: 'confetti' },
  ],
  graduation: [
    { id: 'graduation-editorial', base: 'editorial-noir', vi: 'Hẹn ngày nhận bằng', en: 'Diploma Day', recipient: 'Khánh Vy', photos: ['graduationDiploma'] },
    { id: 'graduation-keepsake', base: 'teachers-keepsake', vi: 'Kỷ vật tốt nghiệp', en: 'Graduation Keepsake', recipient: 'Hoài An', photos: ['graduationTassel'] },
  ],
  christmas: [
    { id: 'christmas-ribbon-post', base: 'cherry-post', vi: 'Thư Giáng sinh thắt nơ', en: 'Christmas Ribbon Post', recipient: 'Khánh Vy', photos: ['christmasRibbonTree'], stickers: ['christmas-holly-bells', 'christmas-ruby-bauble'] },
    { id: 'christmas-sleigh-editorial', base: 'editorial-noir', vi: 'Chuyến xe đêm Giáng sinh', en: 'Christmas Sleigh', recipient: 'Đức Anh', photos: ['christmasSleigh'], stickers: ['christmas-berry-sprig'], effect: 'snow' },
    { id: 'christmas-photo-album', base: 'grad-yearbook', vi: 'Album Giáng sinh', en: 'Christmas Photo Album', recipient: 'Bảo Ngọc', photos: ['christmasCarousel', 'christmasLetters'], stickers: ['christmas-velvet-bow', 'christmas-crest-wax-seal'], effect: 'snow' },
    { id: 'christmas-santa-garden', base: 'wedding-garden', vi: 'Giáng sinh trong vườn', en: 'Christmas in the Garden', recipient: 'Tuấn Kiệt', photos: ['christmasSanta'], stickers: ['christmas-toile-stocking', 'christmas-berry-sprig', 'christmas-holly-bells'] },
    { id: 'christmas-starlight-bear', base: 'y2k-starlight', vi: 'Gấu nhỏ mùa Giáng sinh', en: 'Starlight Christmas Bear', recipient: 'Thanh Hà', photos: ['christmasBear'], stickers: ['christmas-striped-bauble', 'christmas-striped-candy-cane', 'sparkle'] },
    { id: 'christmas-tree-ticket', base: 'new-year-ticket', vi: 'Vé hẹn dưới cây thông', en: 'Christmas Tree Ticket', recipient: 'Hoài An', photos: ['christmasTreeCar'], stickers: ['christmas-gingerbread', 'christmas-carol-book', 'christmas-ruby-bauble'] },
  ],
  meetup: [
    { id: 'meetup-rooftop-garden', base: 'wedding-garden', vi: 'Hẹn trên sân thượng', en: 'Rooftop Get-Together', recipient: 'Tuấn Kiệt', photos: ['meetupRooftop'] },
    { id: 'meetup-coffee-afterparty', base: 'grad-afterparty', vi: 'Cà phê cùng nhau', en: 'Coffee Get-Together', recipient: 'Thanh Hà', photos: ['meetupCoffee'] },
    { id: 'meetup-garden-keepsake', base: 'grad-yearbook', vi: 'Bữa tối trong vườn', en: 'Garden Dinner Keepsake', recipient: 'Hoài An', photos: ['meetupGarden', 'meetupPorch'], stickers: ['washi', 'porcelain-tea-set'] },
  ],
  anniversary: [
    { id: 'anniversary-ivory', base: 'ivory-romance', vi: 'Kỷ niệm màu ngà', en: 'Ivory Anniversary', recipient: 'Phương Linh', photos: ['weddingPortrait'] },
    { id: 'anniversary-ring-post', base: 'wedding-postdate', vi: 'Bưu thiếp ngày kỷ niệm', en: 'Anniversary Postcard', recipient: 'Gia Huy', photos: ['weddingLetter', 'anniversaryRings'] },
    { id: 'anniversary-garden', base: 'wedding-garden', vi: 'Kỷ niệm dưới vòm lá', en: 'Anniversary in the Garden', recipient: 'Đức Anh', photos: ['anniversaryCouple'] },
    { id: 'anniversary-swans', base: 'wedding-swans', vi: 'Thiên nga ngày kỷ niệm', en: 'Anniversary Swans', recipient: 'Bảo Ngọc', photos: ['anniversarySwans'] },
    { id: 'anniversary-evening', base: 'wedding-evening', vi: 'Đêm kỷ niệm dưới sao', en: 'Anniversary Under the Stars', recipient: 'Tuấn Kiệt', photos: ['anniversaryPostcard'] },
    { id: 'anniversary-velvet', base: 'wedding-vermilion', vi: 'Thư kỷ niệm màu nhung', en: 'Velvet Anniversary Letter', recipient: 'Thanh Hà', photos: ['anniversaryVelvet'] },
    { id: 'anniversary-tea', base: 'wedding-tea', vi: 'Tách trà ôn kỷ niệm', en: 'Anniversary Tea', recipient: 'Hoài An', photos: ['anniversaryFilm'] },
  ],
};

const copyByOccasion = {
  birthday: ['Ngày của bạn', 'Mong ngày sinh nhật của bạn thật nhiều điều dễ thương!'],
  graduation: ['Chúc mừng tốt nghiệp', 'Chúc bạn tự tin bước vào chặng đường mới và luôn tìm thấy niềm vui trên đường đi.'],
  christmas: ['Giáng sinh an lành', 'Mong mùa Giáng sinh này mang đến cho bạn những ngày ấm áp bên người thương.'],
  meetup: ['Hẹn gặp bạn', 'Mình để dành cho bạn một chỗ. Hẹn gặp nhau và kể tiếp những chuyện còn dang dở nhé!'],
  anniversary: ['Mình vẫn bên nhau', 'Cảm ơn bạn vì những ngày đã qua và những kỷ niệm mình vẫn đang viết cùng nhau.'],
};

function occasionSet(occasion, variant) {
  const { id, base, vi, en, recipient, photos, stickers = [], effect } = variant;
  const [headline, message] = copyByOccasion[occasion];
  const copy = key => serverText('vi', key);
  const document = createDocument({ presetId: 'envelope-basic', localize: copy });
  let elementNumber = 0;
  const cardStudio = createCardDesign({
    templateId: base,
    copy: key => {
      if (key.endsWith('.kicker')) return copy('home.landing.occasion.' + occasion);
      if (key.endsWith('.headline')) return headline;
      return copy(key);
    },
    newId: () => 'element_' + ++elementNumber,
  });
  if (effect) cardStudio.openEffect.kind = effect;

  let photoIndex = 0;
  let stickerIndex = 0;
  for (const element of cardStudio.card.elements) {
    if (element.type === 'image' && photoIndex < photos.length) {
      Object.assign(element.props, { assetId: null, occasionPhoto: photos[photoIndex++], focusX: .5, focusY: .5 });
    } else if (element.type === 'sticker' && stickerIndex < stickers.length) {
      element.props.sticker = stickers[stickerIndex++];
    }
  }

  document.cardStudio = cardStudio;
  document.bindings.recipientName.value = recipient;
  document.bindings.senderName.value = copy('cardStudio.sample.sender');
  document.bindings.message.value = message;
  return {
    id,
    name: { vi, en },
    description: { vi: headline, en },
    mode: cardStudio.mode,
    topics: occasion === 'anniversary' ? ['wedding', 'vintage'] : [occasion],
    definition: authoredSetDefinition(document),
  };
}

export function studioOccasionSets() {
  return Object.entries(variants).flatMap(([occasion, entries]) => entries.map(variant => occasionSet(occasion, variant)));
}
