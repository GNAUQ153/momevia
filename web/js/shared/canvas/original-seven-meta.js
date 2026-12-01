export const STATIONERY_TEMPLATES = Object.freeze({
  'birthday-dinner': {
    title: 'Birthday Dinner', category: 'birthday', style: 'elegant', theme: 'rose', cardType: 'greeting',
    bg: '#FAEEF0', ink: '#53362E', paper: '#FFF6E2', accent: '#A91A50', envelope: '#F2E4CF', seal: '#C91559',
    liner: 'gingham', linerArt: 'studio-liner-birthday-dinner', sealStyle: 'wax',
    stickers: ['dinner-cake-sticker', 'dinner-flower', 'dinner-candle', 'dinner-glass'], particles: 'hearts',
  },
  'disco-birthday': {
    title: 'Disco Birthday', category: 'birthday', style: 'playful', theme: 'lilac', cardType: 'greeting',
    bg: '#221E28', ink: '#F8EDF5', paper: '#EFAECD', accent: '#FF8FC4', envelope: '#F1B9CF', seal: '#B57C91',
    liner: 'gingham', linerArt: 'studio-liner-disco-birthday', sealStyle: 'wax', stickers: ['disco-ball', 'disco-sequin-star', 'disco-ink-bow', 'disco-scribble-heart'],
    particles: 'confetti',
  },
  'liquid-chrome': {
    title: 'Liquid Chrome', category: 'birthday', style: 'playful', theme: 'lilac', cardType: 'greeting',
    bg: '#E9E1F4', ink: '#3F3051', paper: '#E2D8EA', accent: '#83518B', envelope: '#CFC1DE', seal: '#B57C91',
    liner: 'stripes', linerArt: 'studio-liner-liquid-chrome', sealStyle: 'wax',
    stickers: ['chrome-heart-sticker', 'chrome-star-sticker', 'chrome-spark-sticker', 'chrome-orb-sticker'], particles: 'sparkles',
  },
  'christmas-classic': {
    title: 'Christmas Classic', category: 'christmas', style: 'festive', theme: 'sage', cardType: 'invitation',
    bg: '#E9EEE1', ink: '#25432C', paper: '#F8F4F3', accent: '#21472D', envelope: '#21442A', seal: '#C91559',
    liner: 'gingham', linerArt: 'studio-liner-christmas-classic', sealStyle: 'wax',
    stickers: ['classic-ribbon-sticker', 'classic-pine', 'classic-gold-star', 'classic-holly'], particles: 'snow',
  },
  'christmas-bow': {
    title: 'Christmas Bow', category: 'christmas', style: 'festive', theme: 'coral', cardType: 'invitation',
    bg: '#FBF1E8', ink: '#58372E', paper: '#F8F6F6', accent: '#A32432', envelope: '#B91E30', seal: '#C91559',
    liner: 'stripes', linerArt: 'studio-liner-christmas-bow', sealStyle: 'wax',
    stickers: ['christmas-ribbon-sticker', 'classic-gold-bauble', 'classic-gold-star', 'classic-wreath'], particles: 'snow',
  },
  'graduation-pink': {
    title: 'Graduation Pink', category: 'graduation', style: 'playful', theme: 'rose', cardType: 'invitation',
    bg: '#F8E6E9', ink: '#64354A', paper: '#EFB9D2', accent: '#A2375D', envelope: '#EFB8CE', seal: '#C91559',
    liner: 'stripes', linerArt: 'studio-liner-graduation-pink', sealStyle: 'wax', stickers: ['pink-bouquet', 'pink-gold-sparkle', 'cap-diploma', 'pink-arrow-sticker'],
    particles: 'confetti',
  },
  'graduation-cap': {
    title: 'Graduation Cap', category: 'graduation', style: 'elegant', theme: 'cream', cardType: 'invitation',
    bg: '#F2EFEB', ink: '#33292A', paper: '#F1F1F1', accent: '#A32230', envelope: '#8B232C', seal: '#B18A4C',
    liner: 'plain', linerArt: 'studio-liner-graduation-cap', sealStyle: 'wax', stickers: ['cap-hat-sticker', 'cap-bouquet', 'cap-diploma', 'cap-confetti'],
    particles: 'confetti',
  },
});

export const isStationeryTemplate = id => Object.hasOwn(STATIONERY_TEMPLATES, id);
