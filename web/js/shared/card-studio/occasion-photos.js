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
};
export const occasionPhotoIds = Object.freeze(Object.keys(urls));
export const occasionPhotoUrl = id => Object.hasOwn(urls, id) ? urls[id] : '';
