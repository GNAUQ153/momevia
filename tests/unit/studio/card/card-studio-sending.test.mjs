import assert from 'node:assert/strict';
import test from 'node:test';
import { createCardDesign, detailPageElements, validateCardStudio } from '../../../../web/js/shared/card-studio/index.js';
import { editDetailElement, setCardEventField } from '../../../../web/js/shared/card-studio/layout/detail-pages.js';
import { cardText } from '../../../../web/js/features/card-studio/card-text.js';
import { addBlankCardText, emptyMainCard, invitationReviewFields } from '../../../../web/js/features/card-studio/studio/sending.js';
import { replyChoices } from '../../../../web/js/features/canvas-editor/gift-access-dialog.js';
import { giftLinkDescriptionKeys } from '../../../../web/js/shared/delivery/gift-permissions.js';

const copy = key => key;
function invitation() {
  const design = createCardDesign({ templateId: 'editorial-noir', mode: 'invitation' });
  design.pages = [{ id: 'main', title: '' }];
  for (const id of ['invitation', 'date', 'location']) {
    const card = { ...design.card, elements: detailPageElements(id, { design, copy }) };
    design.pages.push({ id, title: id, card });
  }
  return design;
}

test('Review warns about unplaced event values without modifying a draft or requiring a particular layout', () => {
  const cardStudio = invitation();
  const document = { cardStudio };
  cardStudio.card.elements = [];
  cardStudio.details = { layout: 'pages', blocks: [], signature: 'Hẹn gặp nhé' };
  const pages = cardStudio.pages.splice(1);
  for (const [key, value] of Object.entries({ date: '2027-12-26', time: '18:30', place: 'Nhà Thỏ', mapQuery: 'Số 5, Mai' }))
    setCardEventField(cardStudio, key, value, copy);
  const before = structuredClone(cardStudio);
  assert.deepEqual(invitationReviewFields(document), ['cardStudio.event.time', 'cardStudio.event.place',
    'cardStudio.event.mapQuery', 'cardStudio.details.signature']);
  assert.deepEqual(cardStudio, before);
  cardStudio.details.layout = 'sections';
  assert.deepEqual(invitationReviewFields(document), []);
  cardStudio.details.layout = 'pages';
  cardStudio.pages.push(...pages);
  for (const field of ['date', 'time', 'place', 'mapQuery']) setCardEventField(cardStudio, field, cardStudio.event[field], copy);
  assert.deepEqual(invitationReviewFields(document), []);
  pages[0].card.elements[4].hidden = true;
  assert.deepEqual(invitationReviewFields(document), ['cardStudio.event.time']);
  cardStudio.card.elements = [{ type: 'text', props: { binding: 'eventTime' } }];
  assert.deepEqual(invitationReviewFields(document), []);
  cardStudio.card.elements = [];
  cardStudio.mode = 'greeting';
  assert.deepEqual(invitationReviewFields(document), []);
});

test('Event fields sync to A4 pages created before or after entering the date, including older drafts', () => {
  const draft = invitation();
  for (const [key, value] of Object.entries({ date: '2027-12-26', time: '18:30', place: 'Nhà Thỏ' }))
    setCardEventField(draft, key, value, copy);
  const old = detailPageElements('invitation', { design: draft, copy });
  for (const element of old) delete element.followEvent;
  draft.pages.push({ id: 'old', title: 'Old', card: { ...draft.card, elements: old } });
  const design = structuredClone(draft);
  for (const [key, value] of Object.entries({ date: '2027-12-27', time: '19:45', place: 'Nhà Mây' }))
    setCardEventField(design, key, value, copy);
  const elements = design.pages.flatMap(page => page.card?.elements ?? []);
  const times = elements.filter(item => item.props.dateTime);
  assert.equal(times.length, 4);
  assert.ok(times.every(item => item.props.dateTime === '2027-12-27T19:45'));
  assert.equal(elements.filter(item => item.props.text === 'Nhà Mây').length, 4);
  const map = elements.find(item => item.props.kind === 'map');
  setCardEventField(design, 'mapQuery', 'Số 5, đường Mai', copy);
  assert.equal(map.props.text, 'Số 5, đường Mai');
  assert.equal(elements.filter(item => item.props.text === 'Nhà Mây').length, 3);
  validateCardStudio(design);
});

test('Editing a generated value unlinks only that field. Styling and moving a layer keep its event link', () => {
  const design = invitation();
  const [, invite, , location] = design.pages;
  const date = invite.card.elements[4];
  const place = invite.card.elements[5];
  editDetailElement(date, item => { item.props.dateTime = '2028-01-01T09:30'; });
  editDetailElement(place, item => { item.y += 20; item.props.size = 27; });
  editDetailElement(location.card.elements[3], item => { item.props.text = 'Điểm tập trung khác'; });
  for (const [key, value] of Object.entries({ date: '2028-01-01', time: '09:30', place: 'Nhà Mây' }))
    setCardEventField(design, key, value, copy);
  setCardEventField(design, 'time', '10:00', copy);
  assert.equal(date.props.dateTime, '2028-01-01T09:30');
  assert.equal(place.props.text, 'Nhà Mây');
  assert.equal(place.props.size, 27);
  assert.equal(location.card.elements[3].props.text, 'Điểm tập trung khác');
  validateCardStudio(design);
});

test('Personalizing blank paper adds editable bindings once. Hidden or empty text does not count as content', () => {
  const cardStudio = createCardDesign();
  const bindings = { recipientName: { value: 'Bé Mây' }, message: { value: 'Hẹn gặp nhé! 🎂' }, senderName: { value: 'Thư' } };
  const document = { bindings, cardStudio };
  assert.equal(emptyMainCard(document), true);
  addBlankCardText(cardStudio, copy);
  addBlankCardText(cardStudio, copy);
  validateCardStudio(cardStudio);
  const elements = cardStudio.card.elements;
  assert.deepEqual(elements.map(item => cardText(document, item)), ['Bé Mây', 'Hẹn gặp nhé! 🎂', 'Thư']);
  assert.equal(emptyMainCard(document), false);
  elements[0].hidden = elements[1].hidden = true;
  bindings.senderName.value = ' ';
  assert.equal(emptyMainCard(document), true);
  const template = createCardDesign({ templateId: 'y2k-starlight' });
  const original = structuredClone(template);
  addBlankCardText(template, copy);
  assert.deepEqual(template, original);
});

test('Publishing starts from explicit reply choices and only promises attendance on a scheduled invitation', () => {
  const greeting = createCardDesign();
  assert.equal(replyChoices(greeting).send, '');
  greeting.event.reply = false;
  assert.deepEqual(replyChoices(greeting), { send: 'disabled' });
  greeting.event.reply = true;
  assert.deepEqual(replyChoices(greeting), { send: 'link' });
  const design = invitation();
  assert.equal(replyChoices(design).reason, 'cardStudio.replyCard.dateRequired');
  Object.assign(design.event, { date: '2099-01-02', time: '10:45' });
  design.replyCard = { enabled: false };
  assert.equal(replyChoices(design).reason, 'editor.access.noRsvp');
  design.replyCard.enabled = true;
  assert.deepEqual(replyChoices(design), { send: 'link' });
  const access = { open: 'link', send: 'link', read: 'sender' };
  const rights = gift => giftLinkDescriptionKeys(access, false, true, gift);
  assert.deepEqual(rights({ hasAttendance: true }), ['gift.password.openWithPassword', 'gift.share.rights.attendance']);
  assert.equal(rights({ hasAttendance: false }).at(-1), 'gift.share.rights.noAttendance');
  assert.equal(rights({ hasAttendance: true, attendanceEventAt: '2000-01-01' }).at(-1), 'rsvp.closed');
  access.send = 'disabled';
  assert.equal(rights({ hasAttendance: true }).at(-1), 'gift.share.rights.noAttendance');
});
