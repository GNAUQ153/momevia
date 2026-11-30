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

export function createCorrespondenceTemplate(id, localize = canonicalText) {
  if (!Object.hasOwn(CORRESPONDENCE_TEMPLATES, id)) return null;
  const p = CORRESPONDENCE_TEMPLATES[id].palette;
  const art = openMeDocument(id, localize, p);
  const { doc, c, scene, add, text, heading, binding, shape, replay } = art;
  const invite = CORRESPONDENCE_TEMPLATES[id].cardType === 'invitation';
  if (invite) doc.personalization = { version: 1, mode: 'self' };

  const page = (key, { background = p.paper, transition = 'T07', title = key } = {}) => {
    const at = scene('scene-' + key, 'scene.' + key, background);
    doc.scenes.at(-1).effects = { transition: { id: transition, speed: 'normal' }, surface: { id: 'S03' } };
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
    const at = page('event', { transition });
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
    const at = page('letter', { transition: 'T08' });
    paperSheet(art, at, 'letter-paper', [20, 178, 350, 496], '#FFFAEE', p.detail);
    doc.scenes.at(-1).flow = { version: 1, region: { x: 40, y: 204, width: 310, height: 435 } };
    binding(at, 'letter-recipient', 'recipientName', [42, 215, 306, 70], 19, p.ink, 'left');
    binding(at, 'letter-message', 'message', [42, 310, 306, 225], 21, p.ink, 'left');
    binding(at, 'letter-sender', 'senderName', [42, 555, 306, 66], 18, p.ink, 'right');
    next(at, 'respond', replyTarget, previous);
    return at;
  }

  function replyPage(previous) {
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
    const restart = replay(at, [132, footerY, 234, 58]);
    restart.props.placement = 'footer';
    return at;
  }

  if (id === 'ho-so-dem-tot-nghiep') {
    correspondencePhoto(art, cover, 'cover-art-folder', 'dossier', [28, 236, 334, 379]);
    openObject(cover, 'envelope', eventTarget, [47, 320, 296, 271], '#742F36', '#B37645');
    eventPage(cover, 'investigate', 'scene-clue');
    const clue = page('clue', { transition: 'T05' });
    body(clue, 'hint', 'clueHint', [32, 169, 326, 66]);
    interactions(clue, 'quiz', 'four-choice-quiz', [28, 256, 334, 433], {
      question: c('question'), entries: entries('answer', 4),
    });
    next(clue, 'read', noteTarget, eventTarget);
    letterPage(clue);
    replyPage(eventTarget);
  } else if (id === 'ga-hen-ban-cu') {
    stationArt(art, cover, p);
    const ticket = control(cover, 'open', c('open'), eventTarget, [74, 526, 242, 55]);
    entrance(ticket, 'E02', 150);
    eventPage(cover, 'inspectTicket', 'scene-ticket', 'T02');
    const at = page('ticket', { transition: 'T02' });
    body(at, 'hint', 'ticketHint', [28, 178, 334, 70]);
    const railway = correspondencePhoto(art, at, 'ticket-station', 'station', [32, 264, 326, 159], { focalPoint: { x: .57, y: .56 } });
    entrance(railway);
    interactions(at, 'reverse', 'flip-card', [32, 440, 326, 235], { color: '#FBE5AC', entries: entries('ticketSide', 1) });
    next(at, 'read', noteTarget, eventTarget);
    letterPage(at);
    replyPage(eventTarget);
  } else if (id === 'buu-thiep-hai-mua') {
    postcardArt(art, cover, p);
    next(cover, 'open', 'scene-choose');
    const choose = page('choose', { transition: 'T03' });
    postcardArt(art, choose, p, { prefix: 'choose-print', cool: true });
    body(choose, 'hint', 'chooseHint', [31, 175, 328, 78]);
    control(choose, 'sun', c('chooseSun'), 'scene-sun', [24, 642, 165, 67]);
    control(choose, 'rain', c('chooseRain'), 'scene-rain', [201, 642, 165, 67]);
    back(choose, cover);
    const sun = page('sun', { background: '#FADEC8', transition: 'T03' });
    body(sun, 'hint', 'sunHint', [32, 173, 326, 76]);
    postcardArt(art, sun, p, { prefix: 'sun-print' });
    next(sun, 'read', noteTarget, choose);
    const rain = page('rain', { background: '#DCEDE9', transition: 'T03' });
    body(rain, 'hint', 'rainHint', [32, 168, 326, 77]);
    const strip = [33, 250, 324, 176];
    correspondencePhoto(art, rain, 'rain-sea', 'postcard', strip, { focalPoint: { x: .46, y: .63 } });
    shape(rain, 'rain-sea-haze', strip, '#335A7D', 'rectangle', { radius: 7 }).opacity = .36;
    const print = interactions(rain, 'flipped-print', 'flip-card', [33, 444, 324, 237], { color: '#CDE6DC', entries: entries('rainCard', 1) });
    entrance(print);
    next(rain, 'read', noteTarget, choose);
    letterPage(choose);
    replyPage(noteTarget);
  } else if (id === 'vuon-ep-trong-thu') {
    correspondencePhoto(art, cover, 'cover-art-pressed', 'pressed', [30, 235, 330, 380]);
    openObject(cover, 'envelope', 'scene-specimen', [49, 333, 292, 262], '#D7B677', '#96574F');
    const specimen = page('specimen', { transition: 'T06' });
    const sprig = correspondencePhoto(art, specimen, 'specimen-flowers', 'pressed', [58, 162, 274, 83], { focalPoint: { x: .5, y: .25 } });
    entrance(sprig);
    interactions(specimen, 'folds', 'foldout-letter', [28, 250, 334, 420], {
      appearance: 'paper-fold-v2', color: '#F6E4B7', entries: entries('fold', 3),
    });
    next(specimen, 'read', noteTarget, cover);
    letterPage(specimen);
    replyPage(noteTarget);
  } else {
    correspondencePhoto(art, cover, 'cover-art-stage', 'cloud', [30, 235, 330, 380]);
    openObject(cover, 'gift-box', eventTarget, [50, 278, 290, 321], '#7D5BD3');
    eventPage(cover, 'findStars', 'scene-stars');
    const stars = page('stars', { background: '#ECE4FF', transition: 'T06' });
    const stage = correspondencePhoto(art, stars, 'stars-stage', 'cloud', [76, 167, 238, 79], { focalPoint: { x: .5, y: .22 } });
    entrance(stage);
    interactions(stars, 'choice', 'wish-pick', [25, 265, 340, 325], {
      color: '#FFF6DE', entries: entries('wish', 3),
    });
    next(stars, 'read', noteTarget, eventTarget);
    letterPage(stars);
    replyPage(eventTarget);
  }

  for (const node of doc.elements) {
    if (!node.name.startsWith('templates.')) continue;
    if (node.props.textBinding) node.name = localize('editor.binding.' + node.props.textBinding);
    else node.name = (node.props.text || node.props.label || node.props.title || localize('editor.element.' + node.type)).slice(0, 100);
  }
  return validateDocument(pinDocumentArtwork(doc));
}
