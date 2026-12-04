import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DETAIL_BLOCKS, DETAIL_FIELDS, DETAIL_LIMITS, DETAIL_SECTIONS, applyCardTemplate, cardStudioAssetIds, createCardDesign, createDetailBlock,
  validateCardStudio, visibleDetailBlocks,
} from '../../web/js/shared/card-studio/index.js';

let sequence = 0;
const newId = () => 'b' + String(++sequence).padStart(4, '0');

test('Thiệp mời có sẵn bố cục nội dung chi tiết; thiệp chúc không có vùng này', () => {
  const invitation = createCardDesign({ templateId: 'cherry-post', mode: 'invitation', newId });
  assert.equal(invitation.mode, 'invitation');
  assert.deepEqual(invitation.details.blocks.map(block => block.type),
    ['invitation', 'eventInfo', 'countdown', 'schedule', 'calendar', 'location', 'rsvp', 'thanks']);
  // Thiệp mời mới chưa chọn cách soạn (phần có sẵn hay tự thiết kế từng trang): Studio hỏi người gửi.
  assert.equal(invitation.details.layout, undefined);
  validateCardStudio({ ...invitation, details: { ...invitation.details, layout: 'pages' } });
  assert.throws(() => validateCardStudio({ ...invitation, details: { ...invitation.details, layout: 'grid' } }), /layout/);
  validateCardStudio(invitation);
  const greeting = createCardDesign({ templateId: 'editorial-noir', mode: 'greeting', newId });
  assert.equal(greeting.mode, 'greeting');
  assert.equal(Object.hasOwn(greeting, 'details'), false);
  assert.deepEqual(visibleDetailBlocks(greeting), []);
  // Dữ liệu chi tiết không được lẫn sang thiệp chúc.
  assert.throws(() => validateCardStudio({ ...greeting, details: { blocks: [] } }), /chỉ thiệp mời/);
});

test('Mỗi loại khối có đúng bộ trường và được kiểm tra chặt', () => {
  assert.equal(DETAIL_BLOCKS.length, 17);
  for (const type of DETAIL_BLOCKS) {
    const block = createDetailBlock(type, newId);
    assert.deepEqual(Object.keys(block).sort(), ['id', 'type', ...DETAIL_FIELDS[type]].sort(), type);
  }
  const design = createCardDesign({ templateId: 'cherry-post', mode: 'invitation', newId });
  const withBlock = block => ({ ...design, details: { blocks: [block] } });
  assert.throws(() => validateCardStudio(withBlock({ id: 'x1', type: 'unknown' })), /details\.blocks\.0\.type/);
  assert.throws(() => validateCardStudio(withBlock({ id: 'x1', type: 'rules', query: 'Hà Nội' })), /không được hỗ trợ/);
  assert.throws(() => validateCardStudio(withBlock({ id: 'x1', type: 'map', display: 'satellite' })), /display/);
  assert.throws(() => validateCardStudio(withBlock({ id: 'x1', type: 'photos', assetIds: ['img1'] })), /chưa được khai báo/);
  validateCardStudio(withBlock({ id: 'x1', type: 'photos', assetIds: ['img1'] }), { assetIds: new Set(['img1']) });
  assert.throws(() => validateCardStudio(withBlock({ id: 'x1', type: 'video', assetId: 'img1' }), { assetIds: new Set(['img1']) }),
    /chưa được khai báo/, 'Video phải là tệp video, không nhận ảnh');
  assert.throws(() => validateCardStudio(withBlock({ id: 'x1', type: 'schedule', entries: [{ time: '18:00' }] })), /entries\.0\.text/);
  assert.throws(() => validateCardStudio({ ...design, details: { blocks: Array.from({ length: DETAIL_LIMITS.blocks + 1 },
    (_, index) => ({ id: 'k' + index, type: 'thanks' })) } }), /tối đa/);
  assert.throws(() => validateCardStudio({ ...design, details: { blocks: [{ id: 'same', type: 'thanks' }, { id: 'same', type: 'rules' }] } }), /trùng/);
});

test('Hộp quà là vật phẩm tương tác trong phong thư; ảnh trong hộp và trong khối đều được tính vào tài nguyên', () => {
  const design = createCardDesign({ templateId: 'cherry-post', mode: 'invitation', newId });
  design.items.gift = { kind: 'gift', color: '#c8243f', ribbon: '#f6d56b', title: 'Mở nhé', message: 'Một món quà nhỏ', assetId: 'gift1' };
  design.details.blocks.push({ id: 'p1', type: 'photos', assetIds: ['pic1', 'pic2'] }, { id: 's1', type: 'story', assetId: 'story1', text: '' });
  validateCardStudio(design, { assetIds: new Set(['gift1', 'pic1', 'pic2', 'story1']) });
  assert.deepEqual(cardStudioAssetIds(design).filter(id => ['gift1', 'pic1', 'pic2', 'story1'].includes(id)).sort(), ['gift1', 'pic1', 'pic2', 'story1']);
  assert.throws(() => validateCardStudio({ ...design, items: { ...design.items, gift: { kind: 'gift', color: 'red' } } }), /RRGGBB/);
  // Ẩn khối thì vùng người nhận không hiện khối đó, dữ liệu vẫn giữ.
  design.details.blocks[0].hidden = true;
  assert.equal(visibleDetailBlocks(design).some(block => block.id === design.details.blocks[0].id), false);
});

test('Đổi bộ thiết kế giữ nguyên loại thiệp và nội dung chi tiết đã soạn', () => {
  const design = createCardDesign({ templateId: 'cherry-post', mode: 'invitation', newId });
  design.details.blocks[0].text = 'Trân trọng kính mời';
  const next = applyCardTemplate(design, 'y2k-starlight', { newId });
  assert.equal(next.mode, 'invitation');
  assert.equal(next.details.blocks[0].text, 'Trân trọng kính mời');
  validateCardStudio(next);
});

test('Bố cục mục lục, bìa, tiêu đề trang con, ký tên và khối gia đình được kiểm tra chặt', () => {
  const design = createCardDesign({ templateId: 'cherry-post', mode: 'invitation', newId });
  // Mỗi loại khối thuộc đúng một trang con.
  const owners = DETAIL_BLOCKS.map(type => Object.keys(DETAIL_SECTIONS).filter(id => DETAIL_SECTIONS[id].includes(type)));
  assert(owners.every(list => list.length === 1));
  const family = createDetailBlock('family', newId);
  assert.equal(family.sides.length, 2);
  family.sides[0] = { label: 'Nhà trai', names: ['Ông A', 'Bà B'].join('\n'), place: 'TP. Hồ Chí Minh' };
  family.partners = ['Ben', 'Daisy'];
  family.monogram = 'BD';
  const details = { ...design.details, layout: 'scroll', signature: 'Thương mến, Daisy & Ben',
    cover: { kicker: 'The wedding of', title: 'Daisy & Ben', date: '29 · 08 · 2027' },
    sections: { info: { title: 'Thông tin', text: 'Chạm vào đây' } }, blocks: [...design.details.blocks, family] };
  validateCardStudio({ ...design, details });
  assert.throws(() => validateCardStudio({ ...design, details: { ...details, layout: 'grid' } }), /layout/);
  assert.throws(() => validateCardStudio({ ...design, details: { ...details, sections: { gallery: {} } } }), /không được hỗ trợ/);
  assert.throws(() => validateCardStudio({ ...design, details: { ...details, cover: { title: 'x'.repeat(DETAIL_LIMITS.cover + 1) } } }), /cover\.title/);
  const tooMany = { ...family, sides: [...family.sides, family.sides[0]] };
  assert.throws(() => validateCardStudio({ ...design, details: { blocks: [tooMany] } }), /tối đa 2 bên/);
  assert.throws(() => validateCardStudio({ ...design, details: { blocks: [{ ...family, monogram: 'ABCDE' }] } }), /monogram/);
  assert.throws(() => validateCardStudio({ ...design, details: { blocks: [{ ...family, sides: [{ label: 'x' }] }] } }), /thiếu trường/);
});

test('Khối Nhạc dùng bài có sẵn hoặc tệp âm thanh đã khai báo; chương câu chuyện có nền đậm; bộ thiệp cưới có bố cục gợi ý', () => {
  const design = createCardDesign({ templateId: 'ivory-romance', newId });
  assert.equal(design.mode, 'invitation');
  validateCardStudio(design);
  const types = design.details.blocks.map(block => block.type);
  for (const type of ['family', 'calendar', 'music']) assert(types.includes(type), type);
  const stories = design.details.blocks.filter(block => block.type === 'story');
  assert.deepEqual(stories.map(block => block.tone), ['paper', 'accent']);
  const music = design.details.blocks.find(block => block.type === 'music');
  assert.equal(music.assetId, null, 'Khối mới chưa có tệp: assetId là null, không phải chuỗi rỗng');
  assert.throws(() => validateCardStudio({ ...design, details: { blocks: [{ ...music, trackId: 'khong-co' }] } }), /trackId/);
  assert.throws(() => validateCardStudio({ ...design, details: { blocks: [{ ...music, assetId: 'song1' }] } }), /chưa được khai báo/);
  // Tệp âm thanh phải nằm trong nhóm audio, không nhận ảnh.
  assert.throws(() => validateCardStudio({ ...design, details: { blocks: [{ ...music, assetId: 'song1' }] } }, { assetIds: new Set(['song1']) }), /chưa được khai báo/);
  validateCardStudio({ ...design, details: { blocks: [{ ...music, assetId: 'song1' }] } }, { audioIds: new Set(['song1']) });
  assert.throws(() => validateCardStudio({ ...design, details: { blocks: [{ ...stories[0], tone: 'neon' }] } }), /tone/);
  // Khối mới tạo từ bảng soạn cũng không có chuỗi rỗng ở trường tệp.
  for (const type of ['story', 'video', 'music']) assert.equal(createDetailBlock(type, newId).assetId, null, type);
});
