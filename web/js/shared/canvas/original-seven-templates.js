import { INVITATION_CHAPTERS } from './invitation-chapters.js';
import { studioAtmosphere } from './studio-envelope-atmosphere.js';
import { eventRecipe } from './event-recipes.js';
import { createElement } from './registry.js';
import { editInvitation, invitationSlots, INVITATION_ZONE } from './invitation.js';
import { stationeryArtwork } from './stationery-artwork.js';
import { STUDIO_ENVELOPE_CONSTRUCTION, STUDIO_ENVELOPE_BOX, studioEnvelopeItemBox } from './studio-envelope-art.js';
import { STATIONERY_ENVELOPE } from './stationery-envelope.js';
import { STATIONERY_TEMPLATES, isStationeryTemplate } from './original-seven-meta.js';

const width = 350, height = 494, left = 20, top = 80;
const cardBox = (box, w, h) => [
  left + box[0] * width / w, top + box[1] * height / h,
  Math.max(1, box[2] * width / w), Math.max(1, box[3] * height / h),
].map(n => Math.round(n * 100) / 100);
const target = (type, targetSceneId) => ({ on: 'activate', type, ...(targetSceneId ? { targetSceneId } : {}) });

export function createStationeryTemplate(id, t) {
  if (!isStationeryTemplate(id)) return null;
  const s = STATIONERY_TEMPLATES[id];
  const tr = key => t('stationery.' + key);
  const propsMode = showInMode => ({ showInMode });
  const doc = {
    schemaVersion: 3, registryVersion: 3,
    artboard: { baseSize: { width: 390, height: 760 }, layoutMode: 'responsive-scene', safeInsets: { top: 16, right: 12, bottom: 16, left: 12 } },
    entrySceneId: 'scene-cover',
    bindings: { recipientName: { type: 'text', value: '' }, senderName: { type: 'text', value: '' }, message: { type: 'text', value: '' } },
    assets: [], scenes: [], elements: [],
    responsive: { textOverflow: 'expand-flow', sceneOverflow: 'screen-fit', desktop: { maxContentWidth: 510, align: 'center' } },
  };
  const scene = (key, word) => {
    const hero = key === 'cover' || key === 'envelope';
    const background = hero ? { kind:'solid', color:studioAtmosphere(id).base, studioAtmosphere:id } : { kind:'solid', color:s.bg };
    const chapter = key === 'card' && id === 'birthday-dinner' ? 'birthday-card' : key;
    doc.scenes.push({ id:'scene-' + key, name:tr(word || key), background, elementIds:[],
      ...(INVITATION_CHAPTERS.includes(chapter) ? { invitationChapter:chapter } : {}),
    });
  };
  for (const [key, word] of [['cover','cover'],['envelope','envelope'],['card','card'],['album','album'],['music','music'],['video','video'],['event','event'],['response','response']]) scene(key, word);
  const add = (page, type, key, name, [x,y,w,h,rotation=0], props, extra = {}) => {
    const model = createElement(type, { id: key, name, layout: { x, y, width:w, height:h, rotation }, props, ...extra }, t);
    doc.elements.push(model);
    doc.scenes.find(row => row.id === 'scene-' + page).elementIds.push(key);
    return model;
  };
  const text = (page, key, value, box, fontSize, options = {}) => {
    const { color = s.ink, align = 'center', fontToken = 'serif', heading, mode, fontWeight, fontStyle, fitBox, compactDate, name } = options;
    const extra = { ...(heading ? { accessibility: { role: 'heading', level: heading } } : {}), ...(mode ? propsMode(mode) : {}) };
    const words = typeof value === 'object' ? value : { text: value };
    return add(page, 'text', key, name || key, box, {
      ...words, color, align, fontToken, fontSize, lineHeight: 1.2,
      ...(compactDate ? { compactDate: true } : {}), ...(fitBox ? { fitBox: true } : {}), ...(fontWeight ? { fontWeight } : {}), ...(fontStyle ? { fontStyle } : {}),
    }, extra);
  };
  const image = (page, key, art, box, options = {}) => {
    const { photo = false, mask, opacity, name, fit = 'contain', radius = 0 } = options;
    return add(page, 'image', key, name || key, box, {
      assetId: null, sourceArtwork: art, fit, radius,
      ...(mask ? { sourceMask: mask, photoZoom: 1 } : {}),
    }, { accessibility: photo ? { alt: name || tr('photo') } : { decorative: true, alt: '' }, ...(opacity === undefined ? {} : { opacity }) });
  };
  const button = (page, key, label, box, destination, options = {}) => {
    const { mode, color = s.accent, variant = 'filled', type = 'goToScene', stationeryItem } = options;
    return add(page, 'button', key, label, box, { label, color, variant, radius: 23, ...(stationeryItem ? { stationeryItem } : {}) },
      { actions: [target(type, destination && 'scene-' + destination)], ...(mode ? propsMode(mode) : {}) });
  };
  const back = (page, dest = 'envelope') =>
    button(page, page + '-back', tr('back'), [85, 685, 220, 45], dest, { variant: 'text' });
  const heading = (page, copy, y = 89) =>
    text(page, page + '-heading', copy, [28, y, 334, 62], 31, { heading: 1 });
  const shape = (page, key, box, color, opts = {}) => add(page, 'shape', key, key, box, { color, radius: 0, ...opts });
  const corners = [[12,540,60,60,-13],[320,163,57,57,12],[17,190,34,34,-16],[334,551,35,35,15]];
  for (const page of ['cover','envelope','album','music','video','event','response']) {
    s.stickers.forEach((art,i) => {
      const hero = page === 'cover' || page === 'envelope';
      const [x,y,w,angle,opacity] = [[.07,.82,.09,-12,.55],[.93,.18,.08,11,.54],[.07,.18,.05,-18,.37],[.93,.82,.05,15,.36]][i];
      const spec = stationeryArtwork(art);
      const width = w * 390, height = width * spec.height / spec.width;
      const box = hero ? [x * 390 - width/2, y * 760 - height/2, width, height, angle] : corners[i];
      image(page, page + '-sticker-' + (i + 1), art, box, { opacity, name:tr('sticker') + ' ' + (i + 1) });
    });
  }
  for (const page of ['cover', 'envelope']) {
    const opened = page === 'envelope';
    text(page, page + '-kicker', s.title, [40, 92, 310, 29], 15, { fontToken: 'body', color: id === 'disco-birthday' ? s.ink : s.accent, fontWeight: 600 });
    if (opened) {
      text(page, 'envelope-greeting', tr('justForYou'), [25, 125, 340, 64], 34, { heading: 1, mode: 'greeting' });
      text(page, 'envelope-invitation', tr('seeYou'), [25, 125, 340, 64], 34, { heading: 1, mode: 'invitation' });
    } else {
      heading(page, tr('youHaveMail'), 125);
      text(page, 'cover-addressee', {textBinding:'recipientName'}, [35, 243, 320, 35], 16, { color:s.accent, fontStyle:'italic', fitBox:true });
    }
    text(page, page + '-intro', tr(opened ? 'discoverItems' : 'waiting'), [28, 191, 334, 49], 16, { fontToken: 'body', fitBox:true });
    const opener = tr(s.sealStyle === 'ribbon' ? 'openRibbon' : s.sealStyle === 'tear' ? 'openTear' : 'openLetter');
    add(page, 'envelope', opened ? 'open-envelope-art' : 'open-gift', opener, STUDIO_ENVELOPE_BOX, {
      preset: STATIONERY_ENVELOPE, label: opener, color: s.envelope, sealColor: s.seal, paperColor: s.paper,
      stationeryConstruction: STUDIO_ENVELOPE_CONSTRUCTION, stationerySeal: s.sealStyle, stationeryLiner: s.liner, stationeryOpen: opened,
      ...(s.linerArt ? { stationeryLinerSource: s.linerArt } : {}), ...(s.sealArt ? { stationerySealSource: s.sealArt } : {}),
    }, { actions: [target('goToScene', opened ? 'scene-card' : 'scene-envelope')] });
    if (!opened) {
      button(page, 'open-letter-label', opener, [84, 587, 222, 50], 'envelope');
    } else {
      const item = (key, copy, sceneId) => button(page, 'open-' + key, tr(copy), studioEnvelopeItemBox(key), sceneId, { variant:'artwork', stationeryItem:key });
      item('music', 'music', 'music');
      item('card', 'openCard', 'card');
      item('album', 'album', 'album');
      item('video', 'video', 'video');
      button(page, 'invitation-next', tr('readInvitation'), [103, 589, 184, 46], 'music', { mode:'invitation' });
      button(page, 'envelope-response', tr('response'), [103, 589, 184, 46], 'response', { mode:'greeting' });
      button(page, 'envelope-replay', tr('closeLetter'), [95, 652, 200, 45], 'cover', { variant: 'text', color: s.ink });
    }
  }

  shape('card', 'card-paper', [left, top, width, height], s.paper);
  const layout = (box, ref = [1044,1472]) => cardBox(box, ...ref);
  const art = (key, source, options = {}) => {
    const spec = stationeryArtwork(source);
    if (!spec) return;
    const box = options.box || spec.sourceBox;
    const layer = layout(box, options.ref || spec.sourceView || [1044,1472]);
    if (options.rotation) layer.push(options.rotation);
    return image('card', key, source, layer, options);
  };
  const ct = (key, value, box, size, options = {}, ref) => text('card', key, value, layout(box, ref), size, options);
  const message = { textBinding: 'message' }, recipient = { textBinding: 'recipientName' }, sender = { textBinding: 'senderName' };
  let dateBox, venueBox, dateRef;
  switch (id) {
  case 'birthday-dinner': {
    const ref = [1000,1000], color = s.accent;
    art('dinner-border', 'dinner-border', { ref, fit: 'cover' });
    ct('card-kicker', 'PLEASE JOIN US FOR A', [170,95,660,64], 13, { color, fontToken: 'body', fontWeight: 600, mode: 'invitation' }, ref);
    ct('card-kicker-greeting', 'A WISH FOR YOU', [170,95,660,64], 12, { color, fontToken: 'body', fontWeight: 600, mode: 'greeting' }, ref);
    ct('card-title', 'Birthday Dinner', [105,152,790,160], 43, { color, heading: 1, fontStyle: 'italic', fontWeight: 400, fitBox: true }, ref);
    ct('card-recipient', recipient, [165,312,670,64], 23, { color, fontStyle:'italic', fitBox:true }, ref);
    ct('card-message', message, [140,389,720,97], 16, { color, mode: 'greeting', fitBox:true }, ref);
    art('dinner-illustration', 'dinner-scene', { ref });
    dateBox = [145,398,710,50]; venueBox = [126,450,748,55]; dateRef = ref;
    break;
  }
  case 'liquid-chrome': {
    const ref = [620,874], color = '#854C80';
    for (const key of ['tl','tr','bl','br']) art('chrome-' + key, 'chrome-corner-' + key);
    art('card-headline-art', 'chrome-headline', { name: 'Happy Birthday' });
    ct('card-title', recipient, [125,267,370,32], 17, { color, heading: 1, fontToken: 'body', fontWeight: 700 }, ref);
    art('card-photo', 'chrome-heart-photo', { photo: true, mask: 'chrome-heart-mask', name: tr('heartPhoto'), fit: 'cover' });
    art('chrome-frame', 'chrome-heart-frame');
    ct('card-message', message, [130,744,360,65], 14, { color, mode: 'greeting' }, ref);
    dateBox = [120,746,380,32]; venueBox = [113,792,394,39]; dateRef = ref;
    break;
  }
  case 'disco-birthday':
    art('disco-background', 'disco-background', { fit: 'cover' });
    art('card-photo', 'disco-photo', { photo: true, mask: 'disco-photo-mask', name: tr('photo'), fit: 'cover' });
    ct('card-title', 'Happy Birthday!', [37,141,637,182], 36, { heading: 1, color: '#682244', fontStyle: 'italic', fitBox: true });
    ct('disco-recipient', recipient, [390,975,490,124], 22, { color:'#682244', fontWeight:700 });
    ct('card-message', message, [239,1152,368,161], 15, { color:'#443247', mode:'greeting', fitBox:true });
    dateBox = [226,1135,396,50]; venueBox = [216,1193,408,126];
    break;
  case 'christmas-classic':
    art('argyle', 'classic-argyle', { fit: 'cover' });
    art('paper-frame', 'classic-panel', { fit: 'cover' });
    art('card-headline-art', 'classic-headline', { name: 'Merry Christmas' });
    art('classic-red-bow', 'classic-bow');
    art('classic-divider', 'classic-rule', { fit: 'cover' });
    ct('card-title', tr('christmasClassic'), [190,880,664,135], 14, { heading: 1, color: '#12351B', fitBox:true });
    ct('card-message', message, [190,1012,664,140], 15, { color:'#12351B', mode:'greeting', fitBox:true });
    ct('card-signature', sender, [180,1219,684,70], 18, { fontStyle: 'italic', color: '#12351B', fitBox:true });
    dateBox = [190,1033,664,45]; venueBox = [131,1088,782,85];
    break;
  case 'christmas-bow':
    art('christmas-ornaments', 'christmas-ornaments');
    art('christmas-red-bow', 'christmas-bow');
    art('card-headline-art', 'christmas-headline', { name: 'Merry Christmas' });
    ct('card-title', 'YOU ARE WARMLY INVITED', [170,676,704,65], 15, { heading: 1, color: '#242023', mode: 'invitation' });
    ct('card-greeting-title', 'SEASON’S GREETINGS', [170,676,704,65], 15, { heading: 1, color: '#242023', mode: 'greeting' });
    art('christmas-divider', 'christmas-divider');
    ct('card-message', message, [208,1020,628,151], 15, { color: '#242023' });
    ct('card-signature', sender, [165,1320,714,55], 14, { color:'#242023' });
    dateBox = [155,1190,734,46]; venueBox = [142,1244,760,49];
    break;
  case 'graduation-pink':
    for (let x = 0; x < 1044; x += 83.52) {
      const stripe = Math.min(26.1,1044-x);
      shape('card', 'pink-stripe-' + Math.round(x), layout([x,0,stripe,1472]), '#F4E9BB');
    }
    art('pink-border', 'pink-border', { fit: 'cover' });
    ct('card-title', tr('graduationPink'), [150,136,744,114], 16, { color:'#B23E68', heading: 1, fitBox:true });
    art('card-headline-art', 'pink-headline', { name: 'Lễ Tốt Nghiệp' });
    shape('card', 'polaroid-frame', [...layout([300,500,460,532]),-4], '#FFFFFF', { radius: 3 });
    art('card-photo', 'pink-photo', { photo: true, name: tr('photo'), rotation: -4, fit: 'cover' });
    art('pink-arrow-left', 'pink-arrow-left');
    art('pink-arrow-right', 'pink-arrow-right', { box:[673,617,208,110] });
    [[239,452,55,55],[214,619,44,44],[802,912,48,48],[723,1026,46,46]].forEach((box, i) =>
      art('pink-star-' + i, 'pink-star', {box}));
    ct('pink-name', recipient, [737,445,254,94], 12, { color:'#9A3057', fontToken:'body', fontWeight:700, fitBox:true });
    ct('card-message', message, [185,1080,674,196], 16, { mode:'greeting', color:'#9A3057' });
    ct('card-signature', sender, [175,1311,694,57], 14, { color:'#AA3D65', fitBox:true });
    dateBox = [185,1110,674,61]; venueBox = [133,1196,778,93];
    break;
  case 'graduation-cap':
    art('graduation-hat', 'cap-hat');
    ct('card-title', tr('graduationCap'), [104,610,605,81], 18, { heading: 1, align:'left', color:'#171415', fitBox:true });
    art('cap-graduation-title', 'cap-headline', { name: 'Graduation' });
    art('cap-party-title', 'cap-party', { name: 'Party' });
    ct('card-message', message, [104,933,548,133], 15, { color:'#171415', align:'left', fitBox:true });
    ct('card-signature', sender, [104,1290,580,70], 14, { color:'#171415', align:'left' });
    dateBox = [104,1092,610,52]; venueBox = [104,1161,610,66];
    break;
  }
  const eventCopy = { color: ['disco-birthday', 'graduation-cap'].includes(id) ? '#A32246' : s.accent,
    mode: 'invitation', align: id === 'graduation-cap' ? 'left' : 'center' };
  ct('event-date', '', dateBox, 13, { ...eventCopy, name: tr('date'), compactDate: true, fitBox:true }, dateRef);
  ct('event-location', '', venueBox, 14, { ...eventCopy, name: tr('location'), fitBox:true }, dateRef);
  button('card', 'to-event', tr('event'), [112, 600, 166, 46], 'event', { mode: 'invitation' });
  button('card', 'to-response', tr('response'), [112, 600, 166, 46], 'response', { mode: 'greeting' });
  back('card');
  heading('album', tr('album'));
  const samples = id === 'birthday-dinner' ? ['dinner-cake','dinner-flower','dinner-candle'] : [];
  add('album', 'interaction', 'letter-album', tr('album'), [21, 205, 348, 276], {
    kind: 'swipe-album', appearance: 'album-flip-v1', color: s.bg, optional: true, photos: Array.from({length:3}, (_,i) => ({
      id: 'photo-' + (i+1), assetId:null, alt: tr('photo'), caption: samples[i] ? ['Make a wish!', 'Flowers for you', 'One more wish'][i] : '',
      focalPoint: {x:.5,y:.5}, ...(samples[i] ? { sourceArtwork: samples[i] } : {}),
    })),
  });
  back('album');
  heading('music', tr('music'));
  shape('music', 'record-vinyl', [101, 209, 188, 188], '#231E26', { kind:'ellipse', strokeWidth: 2, strokeColor: s.accent });
  shape('music', 'record-label', [156, 264, 78, 78], s.accent, { kind:'ellipse', strokeWidth: 2, strokeColor: s.paper });
  shape('music', 'record-center', [189, 297, 12, 12], '#25212A', { kind:'ellipse' });
  add('music', 'sound-button', 'letter-audio', tr('music'), [88, 444, 214, 50], {
    label: tr('listen'), color:s.accent, optional:true,
  });
  text('music', 'music-hint', tr('audioHint'), [33,523,324,55], 15, { fontToken:'body' });
  back('music');
  heading('video', tr('video'));
  add('video', 'interaction', 'letter-video', tr('video'), [30, 208, 330, 280], {
    kind:'local-video', color: '#221D26', videoAssetId:null, optional:true, entries:[{heading:tr('video'),body:''}],
  });
  back('video');
  heading('event', tr('event'));
  text('event', 'event-message', message, [35, 151, 320, 82], 16, { fontToken: 'body' });
  add('event', 'interaction', 'event-countdown', tr('countdown'), [32, 206, 326, 192], {
    kind:'event-countdown', color:s.paper, eventAt:null, timeZone:INVITATION_ZONE, optional:true, clockSource:'invitation',
    entries:[{heading:tr('countdown'),body:tr('seeYou')}],
  });
  button('event','event-calendar',tr('calendar'),[42,430,148,48],null,{type:'saveEventCalendar'});
  button('event','event-map',tr('map'),[200,430,148,48],null,{type:'openEventMap'});
  add('event', 'text', 'event-venue-summary', tr('location'), [32, 493, 326, 41], {
    text:'', eventField:'venue', color:s.ink, align:'center', fontSize:15, fitBox:true,
  });
  button('event','event-response',tr('rsvp'),[97,548,196,49],'response');
  back('event','card');
  heading('response', tr('response'));
  add('response', 'reply', 'reply-card', tr('rsvp'), [28, 200, 334, 386], {
    title:tr('rsvp'), submitLabel:tr('response'), replyMode:'attendance', appearance:'paper-soft-v2', color:s.accent,
  }, propsMode('invitation'));
  add('response', 'reply', 'reply-message', tr('response'), [28, 200, 334, 386], {
    title:tr('response'), submitLabel:tr('response'), replyMode:'message', color:s.accent,
  }, propsMode('greeting'));
  back('response','card');

  if (id === 'birthday-dinner') {
    const roles = {
      'card-paper':'paper', 'dinner-border':'border', 'dinner-illustration':'art',
      'card-kicker':'kicker', 'card-title':'title', 'card-recipient':'recipient',
      'event-date':'date', 'event-location':'venue',
    };
    for (const model of doc.elements)
      if (Object.hasOwn(roles,model.id)) model.invitationWideRole = roles[model.id];
  }
  doc.scenes.find(row => row.id === 'scene-envelope').effects = {
    ambience: eventRecipe('letter-' + s.particles + '-v1'),
  };
  if (s.cardType === 'invitation') editInvitation(doc, 'enabled', true, { optionalDetails: true });
  return doc;
}

export function setStationeryPreview(document, t) {
  for (const [binding, field] of [['recipientName','sampleName'], ['senderName','sampleSender'], ['message','sampleMessage']])
    document.bindings[binding].value ||= t('stationery.' + field);
  const slots = invitationSlots(document);
  if (document.invitation?.optionalDetails && slots) {
    if (!document.invitation.eventAt) editInvitation(document, 'date', '2027-12-20T19:00');
    if (!slots.venue.props.text) editInvitation(document, 'venue', t('stationery.sampleVenue'));
  }
}
