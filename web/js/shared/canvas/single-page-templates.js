import { openMeDocument } from './open-me-document.js';
import { CORRESPONDENCE_TEMPLATES } from './correspondence-meta.js';
import { validateDocument } from './schema.js';
import { DEFAULT_POPUP_ICONS, STICKER_PEEK_APPEARANCE } from './popup-stationery.js';

export const SINGLE_PAGE_TEMPLATE_IDS = Object.freeze(['da-tiec-sau-rem', 'buu-tiec-hoa-giay']);

export function createSinglePageTemplate(id, localize) {
  if (!SINGLE_PAGE_TEMPLATE_IDS.includes(id)) return null;
  const p = CORRESPONDENCE_TEMPLATES[id].palette;
  const art = openMeDocument(id, localize, p);
  const { doc, c, scene, heading, binding, add } = art;
  doc.artboard.baseSize.height = 620;
  doc.responsive.sceneOverflow = 'screen-fit';
  doc.responsive.desktop.maxContentWidth = 430;
  const cover = scene('scene-cover', 'scene.cover', p.cover);
  const party = id === 'buu-tiec-hoa-giay';
  heading(cover, 'cover-title', c('title'), [22,51,346,79], party ? 37 : 42, p.coverInk, party ? 'heading' : 'serif');
  binding(cover, 'cover-recipient', 'recipientName', [28,130,334,51], 19, p.coverInk, 'center');
  const icons = [...DEFAULT_POPUP_ICONS.slice(0,3), party ? 'party' : 'attire'];
  add(cover,'interaction','cover-art-popup',[8,138,374,385],{
    kind:'popup-card', appearance:STICKER_PEEK_APPEARANCE, color:p.paper, accentColor:p.accent, detailColor:p.detail,
    motionSpeed:party?'fast':'normal', bodyBinding:'message',
    entries:icons.map((icon,i)=>({icon,heading:c('part'+i),body:c('body'+i)})),
  },{name:localize('editor.library.item.popup-card')});
  binding(cover,'cover-sender','senderName',[29,552,332,43],16,p.coverInk,'center');
  return validateDocument(doc);
}
