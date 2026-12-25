const files = {
  christmas: 'christmas',
  newYear: 'new-year',
  tet: 'tet',
  valentine: 'valentine',
  womensDay: 'womens-day',
  midAutumn: 'mid-autumn',
  vietnameseWomensDay: 'vietnamese-womens-day',
  teachersDay: 'teachers-day',
};

const urls = {
  meetupPicnic: '/assets/occasion-showcase/meetup-picnic.webp',
  meetupDinner: '/assets/occasion-showcase/meetup-dinner.webp',
  birthdayAlbum: '/assets/event-cards/birthday-album-5190e92b69f2.webp',
  weddingPortrait: '/assets/event-cards/wedding-album-b8ee7c30318b.webp',
  weddingLetter: '/assets/event-cards/wedding-09fd28f280bf.webp',
  ...Object.fromEntries(Object.entries(files).map(([id, file]) => [id, '/assets/occasion-photos/' + file + '.webp'])),
  graduationClass: '/assets/event-cards/graduation-album-6d113d2dc27b.webp',
  graduationPortrait: '/assets/envelope-studio/original-seven/graduation-pink/pink-photo.png',
  graduationCap: '/assets/event-cards/graduation-512d1917294b.webp',
  birthdayCake: '/assets/event-cards/birthday-859492553d0a.webp',
  birthdayCupcakes: '/assets/occasion-showcase/birthday-cupcakes.webp',
  birthdayGifts: '/assets/occasion-showcase/birthday-gifts.webp',
  birthdayDisco: '/assets/envelope-studio/original-seven/disco-birthday/disco-photo.png',
  birthdayBalloons: '/assets/occasion-showcase/birthday-balloons.webp',
  birthdayConfetti: '/assets/event-cards/natural-v4/confetti-49ba23ce1802.webp',
  birthdayPortrait: '/assets/occasion-showcase/birthday-portrait.webp',
  birthdayDinner: '/assets/envelope-studio/original-seven/birthday-dinner/dinner-scene.png',
  birthdayCandle: '/assets/event-cards/realistic-v3/cake-unlit-d1cda2f68ec2.webp',
  graduationDiploma: '/assets/occasion-showcase/graduation-diploma.webp',
  graduationTassel: '/assets/card-studio/reference-stickers/sheet-grad-gold-tassel-graduation-cap.webp',
  christmasRibbonTree: '/assets/card-studio/christmas-stickers/christmas-ribbon-tree.png',
  christmasSleigh: '/assets/card-studio/christmas-stickers/christmas-framed-sleigh.png',
  christmasCarousel: '/assets/card-studio/christmas-stickers/christmas-carousel.png',
  christmasLetters: '/assets/card-studio/christmas-stickers/christmas-north-pole-letters.png',
  christmasSanta: '/assets/card-studio/christmas-stickers/christmas-santa-with-tree.png',
  christmasBear: '/assets/card-studio/christmas-stickers/christmas-sweater-bear.png',
  christmasTreeCar: '/assets/card-studio/christmas-stickers/christmas-tree-car.png',
  meetupRooftop: '/assets/occasion-showcase/meetup-rooftop.webp',
  meetupCoffee: '/assets/occasion-showcase/meetup-coffee.webp',
  meetupGarden: '/assets/occasion-showcase/garden-dinner.webp',
  meetupPorch: '/assets/event-cards/realistic-v3/porch-8bd7199b4353.webp',
  anniversaryRings: '/assets/occasion-showcase/anniversary-rings.webp',
  anniversaryCouple: '/assets/occasion-showcase/anniversary-couple.webp',
  anniversarySwans: '/assets/occasion-showcase/anniversary-swans.webp',
  anniversaryPostcard: '/assets/event-cards/correspondence-v1/postcard-b588bb797a1d.webp',
  anniversaryVelvet: '/assets/event-cards/natural-v4/velvet-valentine-2027-open-d71222ef7654.webp',
  anniversaryFilm: '/assets/event-cards/realistic-v3/film-box-21a90d4bb329.webp',
};
export const occasionPhotoIds = Object.freeze(Object.keys(urls));
export const occasionPhotoUrl = id => Object.hasOwn(urls, id) ? urls[id] : '';

// Public sources only. Keep the original aspect ratio for the crop calculations.
const recipientVariants = {
  birthdayAlbum: { src: '/assets/occasion-photos/recipient/birthdayAlbum-baa13e9d2e62.webp', width: 416, height: 512, ratio: 900 / 1107 },
  weddingPortrait: { src: '/assets/occasion-photos/recipient/weddingPortrait-cf64e6e8bd45.webp', width: 341, height: 512, ratio: 900 / 1350 },
  weddingLetter: { src: '/assets/occasion-photos/recipient/weddingLetter-46a265fd5c49.webp', width: 512, height: 302, ratio: 1024 / 603 },
};
export const occasionPhotoVariant = id => Object.hasOwn(recipientVariants, id) ? recipientVariants[id] : null;
