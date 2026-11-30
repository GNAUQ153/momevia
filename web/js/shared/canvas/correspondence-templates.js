import { canonicalText } from '../locale.js';
import { attachArtwork, correspondencePhoto, paperSheet, postcardArt, stationArt } from './correspondence-art.js';
import { CORRESPONDENCE_TEMPLATES } from './correspondence-meta.js';
import { INVITATION_ZONE } from './invitation.js';
import { pinDocumentArtwork } from './library-materialize.js';
import { openMeDocument } from './open-me-document.js';
import { validateDocument } from './schema.js';
import { SOURCE_GIFT_PRESET } from './source-gift.js';
import { OBJECT_MEDIA } from './natural-objects.js';
import { ENVELOPE_SOURCE_PRESET } from './studio-constants.js';

const footerY = 765;
const eventTarget = 'scene-event';
const noteTarget = 'scene-letter';
const replyTarget = 'scene-reply';
const finishTarget = 'scene-finish';

export function createCorrespondenceTemplate(id, localize = canonicalText) {
  if (!Object.hasOwn(CORRESPONDENCE_TEMPLATES, id)) return null;
  const p = CORRESPONDENCE_TEMPLATES[id].palette;
  const art = openMeDocument(id, localize, p);
  const { doc, c, scene, add, text, heading, binding, shape } = art;
  doc.responsive.sceneOverflow = 'reading-scroll';
  const invite = CORRESPONDENCE_TEMPLATES[id].cardType === 'invitation';
  if (invite) doc.personalization = { version: 1, mode: 'self' };

  const page = (key, { background = p.paper, transition = 'T07', speed = 'normal', title = key } = {}) => {
    const at = scene('scene-' + key, 'scene.' + key, background);
    doc.scenes.at(-1).effects = { transition: { id: transition, speed }, surface: { id: 'S03' } };
    if (title) heading(at, at + '-title', c(title), [26, 74, 338, 115], 32, p.ink, 'serif');
    return at;
  };
  const control = (at, suffix, label, target, box, props = {}) =>
    add(at, 'button', at + '-' + suffix, box, { label, color: p.accent, ...props },
      { actions: [{ on: 'activate', type: 'goToScene', targetSceneId: target }] });
  const back = (at, target) => {
    const controlNode = control(at, 'back', '‹', target, [24, footerY, 97, 58], { placement: 'footer', variant: 'text' });
    controlNode.accessibility.label = localize('correspondence.back');
    controlNode.name = controlNode.accessibility.label;
  };
  const next = (at, label, target, previous) => {
    if (previous) back(at, previous);
    control(at, 'next', c(label), target, [previous ? 132 : 36, footerY, previous ? 234 : 318, 58], { placement: 'footer' });
  };
  const openObject = (at, kind, target, box, color, sealColor = p.detail) => {
    const envelope = kind === 'envelope';
    if (envelope) attachArtwork(doc, OBJECT_MEDIA.seal);
    return add(at, kind, 'cover-art-open', box, {
      preset: envelope ? ENVELOPE_SOURCE_PRESET : SOURCE_GIFT_PRESET,
      label: envelope ? '✦' : c('open'), color, sealColor, paperColor: p.paper, objectDepth: 9,
      ...(envelope ? { sealAssetId: OBJECT_MEDIA.seal, paperConstruction: 'physical-v2' } : {}),
    }, {
      actions: [{ on: 'activate', type: 'goToScene', targetSceneId: target }],
      accessibility: { label: c('open') },
      name: c('open'),
      effects: { reaction: { id: envelope ? 'R01' : 'R02', speed: 'normal' } },
    });
  };
  const body = (at, suffix, key, box, size = 19, align = 'center') =>
    text(at, at + '-' + suffix, c(key), box, size, p.ink, 'body', align);
  const interactions = (at, suffix, kind, box, props) => {
    const node = add(at, 'interaction', at + '-' + suffix, box, { kind, color: '#FFFAEE', ...props });
    node.name = c('scene.' + at.slice(6));
    return node;
  };
  const entries = (prefix, count) => Array.from({ length: count }, (_, i) => ({
    heading: c(prefix + (i + 1)), body: c(prefix + (i + 1) + 'Body'),
  }));
  const entrance = (node, effect = 'E02', delay = 0) => {
    node.effects = { entrance: { id: effect, speed: 'normal', delay } };
  };

  const cover = page('cover', { title: false, background: p.cover, transition: 'T01' });
  text(cover, 'cover-kicker', c('kicker'), [25, 43, 340, 29], 16, p.coverInk);
  heading(cover, 'cover-title', c('title'), [19, 96, 352, 126], 42, p.coverInk, id === 've-vao-may' ? 'heading' : 'serif');
  binding(cover, 'cover-recipient', 'recipientName', [28, 642, 334, 82], 21, p.coverInk, 'center');

  function eventPage(previous, label, target, transition = 'T07') {
    const at = page('event', { transition, speed: transition === 'T01' ? 'fast' : 'slow' });
    paperSheet(art, at, 'event-sheet', [20, 182, 350, 344], '#FFFAEE', p.detail);
    doc.scenes.at(-1).flow = { version: 1, region: { x: 38, y: 193, width: 314, height: 293 } };
    body(at, 'when', 'when', [40, 204, 310, 28], 15);
    text(at, 'event-date', '', [40, 243, 310, 67], 21);
    body(at, 'where', 'where', [40, 325, 310, 28], 15);
    text(at, 'event-location', '', [40, 365, 310, 106], 22);
    doc.invitation = { dateElementId: 'event-date', venueElementId: 'event-location', eventAt: null, timeZone: INVITATION_ZONE };
    for (const [suffix, type, x] of [['map', 'openEventMap', 24], ['calendar', 'saveEventCalendar', 199]]) {
      add(at, 'button', 'event-' + suffix, [x, 550, 167, 58], { label: localize('correspondence.' + suffix), color: p.accent, variant: 'text' },
        { actions: [{ on: 'activate', type }] });
    }
    control(at, 'rsvp', localize('rsvp.title'), replyTarget, [24, 630, 342, 60]);
    next(at, label, target, previous);
    return at;
  }

  function letterPage(previous) {
    const at = page('letter', { transition: 'T08', speed: 'slow' });
    paperSheet(art, at, 'letter-paper', [20, 178, 350, 496], '#FFFAEE', p.detail);
    doc.scenes.at(-1).flow = { version: 1, region: { x: 40, y: 204, width: 310, height: 435 } };
    binding(at, 'letter-recipient', 'recipientName', [42, 215, 306, 70], 19, p.ink, 'left');
    binding(at, 'letter-message', 'message', [42, 310, 306, 225], 21, p.ink, 'left');
    binding(at, 'letter-sender', 'senderName', [42, 555, 306, 66], 18, p.ink, 'right');
    next(at, 'respond', replyTarget, previous);
    return at;
  }

  function replyPage(previous, subject, ambience) {
    const at = page('reply', { transition: 'T07', title: false });
    if (invite) {
      add(at, 'reply', 'reply-attendance', [23, 91, 344, 626], {
        replyMode: 'attendance', appearance: 'paper-v1', title: c('replyTitle'),
        submitLabel: localize('rsvp.save'), color: p.accent,
      });
    } else {
      body(at, 'hint', 'replyHint', [33, 104, 324, 120], 20);
      add(at, 'reply', 'reply-message', [24, 246, 342, 400], {
        replyMode: 'message', title: c('replyTitle'), submitLabel: localize('gift.reply.send'), color: p.accent,
      });
    }
    back(at, previous);
    control(at, 'finish', localize('correspondence.toFinish'), finishTarget, [132, footerY, 234, 58], { placement: 'footer' });

    const finish = page('finish', { background: p.cover, transition: 'T01', title: false });
    const scenery = doc.scenes.at(-1);
    scenery.name = localize('correspondence.scene.finish');
    if (ambience) scenery.effects.ambience = { id: ambience, speed: 'fast', density: 'sparse', loop: false };
    heading(finish, 'finish-heading', c('finishTitle'), [26, 38, 338, 107], 33, p.coverInk, 'serif');
    paperSheet(art, finish, 'finish-mat', [66, 151, 258, 227, -3], p.paper, p.detail);
    const image = correspondencePhoto(art, finish, 'finish-picture', subject, [80, 163, 230, 198, -3]);
    entrance(image, 'E01', 0);
    text(finish, 'finish-note', c('finishNote'), [31, 405, 328, 94], 20, p.coverInk);
    binding(finish, 'finish-sender', 'senderName', [32, 503, 326, 40], 17, p.coverInk, 'center');
    const home = control(finish, 'replay', c('replay'), cover, [35, footerY, 320, 58], { placement: 'footer' });
    home.actions = [{ on: 'activate', type: 'replay' }];
    return at;
  }

  if (id === 'ho-so-dem-tot-nghiep') {
    correspondencePhoto(art, cover, 'cover-art-folder', 'dossier', [28, 236, 334, 379]);
    openObject(cover, 'envelope', eventTarget, [47, 320, 296, 271], '#742F36', '#B37645');
    eventPage(cover, 'investigate', 'scene-clue', 'T01');
    const clue = page('clue', { transition: 'T05' });
    body(clue, 'hint', 'clueHint', [32, 169, 326, 66]);
    const quiz = interactions(clue, 'quiz', 'four-choice-quiz', [28, 256, 334, 433], {
      question: c('question'), entries: entries('answer', 4),
    });
    quiz.effects = { reaction: { id: 'R03', speed: 'fast' } };
    next(clue, 'read', noteTarget, eventTarget);
    letterPage(clue);
    replyPage(eventTarget, 'dossier');
  } else if (id === 'ga-hen-ban-cu') {
    stationArt(art, cover, p);
    const ticket = control(cover, 'open', c('open'), eventTarget, [74, 526, 242, 55]);
    entrance(ticket, 'E02', 150);
    eventPage(cover, 'inspectTicket', 'scene-ticket');
    const at = page('ticket', { transition: 'T07', speed: 'slow' });
    body(at, 'hint', 'ticketHint', [28, 178, 334, 70]);
    const railway = correspondencePhoto(art, at, 'ticket-station', 'station', [32, 264, 326, 159], { focalPoint: { x: .57, y: .56 } });
    entrance(railway);
    interactions(at, 'reverse', 'flip-card', [32, 440, 326, 235], { appearance: 'paper-turn-v1', motionSpeed: 'normal', color: '#FBE5AC', entries: entries('ticketSide', 1) });
    next(at, 'read', noteTarget, eventTarget);
    letterPage(at);
    replyPage(eventTarget, 'station');
  } else if (id === 'buu-thiep-hai-mua') {
    postcardArt(art, cover, p);
    next(cover, 'open', 'scene-choose');
    const choose = page('choose', { transition: 'T08', speed: 'slow' });
    postcardArt(art, choose, p, { prefix: 'choose-print', cool: true });
    body(choose, 'hint', 'chooseHint', [31, 175, 328, 78]);
    control(choose, 'sun', c('chooseSun'), 'scene-sun', [24, 642, 165, 67]);
    control(choose, 'rain', c('chooseRain'), 'scene-rain', [201, 642, 165, 67]);
    back(choose, cover);
    const sun = page('sun', { background: '#FADEC8', transition: 'T08', speed: 'slow' });
    body(sun, 'hint', 'sunHint', [32, 173, 326, 76]);
    postcardArt(art, sun, p, { prefix: 'sun-print' });
    next(sun, 'read', noteTarget, choose);
    const rain = page('rain', { background: '#DCEDE9', transition: 'T08', speed: 'slow' });
    body(rain, 'hint', 'rainHint', [32, 168, 326, 77]);
    const strip = [33, 250, 324, 176];
    correspondencePhoto(art, rain, 'rain-sea', 'postcard', strip, { focalPoint: { x: .46, y: .63 } });
    shape(rain, 'rain-sea-haze', strip, '#335A7D', 'rectangle', { radius: 7 }).opacity = .36;
    const print = interactions(rain, 'flipped-print', 'flip-card', [33, 444, 324, 237], { appearance: 'paper-turn-v1', motionSpeed: 'slow', color: '#CDE6DC', entries: entries('rainCard', 1) });
    entrance(print);
    next(rain, 'read', noteTarget, choose);
    letterPage(choose);
    replyPage(noteTarget, 'postcard');
  } else if (id === 'vuon-ep-trong-thu') {
    correspondencePhoto(art, cover, 'cover-art-pressed', 'pressed', [30, 235, 330, 380]);
    openObject(cover, 'envelope', 'scene-specimen', [49, 333, 292, 262], '#D7B677', '#96574F');
    const specimen = page('specimen', { transition: 'T01' });
    const sprig = correspondencePhoto(art, specimen, 'specimen-flowers', 'pressed', [58, 162, 274, 83], { focalPoint: { x: .5, y: .25 } });
    entrance(sprig);
    interactions(specimen, 'folds', 'foldout-letter', [28, 250, 334, 420], {
      appearance: 'paper-fold-soft-v3', paperTreatment: 'tactile-v2', objectDepth: 9, motionSpeed: 'normal',
      color: '#F6E4B7', inkColor: p.ink, accentColor: p.accent, detailColor: p.detail, entries: entries('fold', 3),
    });
    next(specimen, 'read', noteTarget, cover);
    letterPage(specimen);
    replyPage(noteTarget, 'pressed', 'B02');
  } else if (id === 'mat-ma-dom-dom') {
    correspondencePhoto(art, cover, 'cover-art-trail', 'firefly', [30, 235, 330, 380]);
    openObject(cover, 'gift-box', eventTarget, [53, 288, 284, 309], '#2C8069', '#E1B85D');
    eventPage(cover, 'trail', 'scene-trail', 'T01');
    const trail = page('trail', { transition: 'T07', speed: 'slow' });
    body(trail, 'hint', 'trailHint', [30, 175, 330, 72]);
    const map = correspondencePhoto(art, trail, 'trail-map', 'firefly', [36, 257, 318, 141],
      { focalPoint: { x: .45, y: .25 } });
    entrance(map, 'E02');
    interactions(trail, 'scratch', 'scratch-ticket', [32, 411, 326, 237], {
      appearance: 'scratch-progress-v1', color: '#F6E0A6', entries: entries('clue', 1),
    });
    next(trail, 'read', noteTarget, eventTarget);
    letterPage(trail);
    replyPage(eventTarget, 'firefly', 'B04');
  } else if (id === 'buu-kien-ngay-mai') {
    correspondencePhoto(art, cover, 'cover-art-parcel', 'tomorrow', [30, 235, 330, 380]);
    openObject(cover, 'envelope', 'scene-promise', [46, 325, 298, 266], '#6B405F', '#A25651');
    const promise = page('promise', { transition: 'T01' });
    body(promise, 'hint', 'promiseHint', [32, 167, 326, 69]);
    const paper = correspondencePhoto(art, promise, 'promise-stamps', 'tomorrow', [69, 242, 252, 78],
      { focalPoint: { x: .65, y: .19 } });
    entrance(paper, 'E01');
    interactions(promise, 'folds', 'foldout-letter', [28, 331, 334, 378], {
      appearance: 'paper-fold-soft-v3', paperTreatment: 'tactile-v2', objectDepth: 8, motionSpeed: 'normal',
      color: '#F8E4C7', inkColor: p.ink, accentColor: p.accent, detailColor: p.detail, entries: entries('fold', 3),
    });
    next(promise, 'read', noteTarget, cover);
    letterPage(promise);
    replyPage(noteTarget, 'tomorrow');
  } else {
    correspondencePhoto(art, cover, 'cover-art-stage', 'cloud', [30, 235, 330, 380]);
    openObject(cover, 'gift-box', eventTarget, [50, 278, 290, 321], '#7D5BD3');
    eventPage(cover, 'findStars', 'scene-stars', 'T01');
    const stars = page('stars', { background: '#ECE4FF', transition: 'T06' });
    const stage = correspondencePhoto(art, stars, 'stars-stage', 'cloud', [76, 167, 238, 79], { focalPoint: { x: .5, y: .22 } });
    entrance(stage);
    const wishes = interactions(stars, 'choice', 'wish-pick', [25, 265, 340, 325], {
      color: '#FFF6DE', entries: entries('wish', 3),
    });
    wishes.effects = { reaction: { id: 'R03', speed: 'fast' } };
    next(stars, 'read', noteTarget, eventTarget);
    letterPage(stars);
    replyPage(eventTarget, 'cloud', 'B03');
  }

  for (const node of doc.elements) {
    if (!node.name.startsWith('templates.')) continue;
    if (node.props.textBinding) node.name = localize('editor.binding.' + node.props.textBinding);
    else node.name = (node.props.text || node.props.label || node.props.title || localize('editor.element.' + node.type)).slice(0, 100);
  }
  return validateDocument(pinDocumentArtwork(doc));
}
