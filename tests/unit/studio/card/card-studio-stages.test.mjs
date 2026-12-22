import test from 'node:test';
import assert from 'node:assert/strict';
import { CARD_LIMITS, createCardDesign, isMapsLink, validateCardStudio } from '../../../../web/js/shared/card-studio/index.js';
import { withWebmDuration } from '../../../../web/js/features/card-studio/studio/media/webm-duration.js';
import { validateLocalWebm } from '../../../../src/modules/designs/local-video.service.mjs';

let sequence = 0;
const newId = () => 'p' + String(++sequence).padStart(4, '0');
const element = (type, props, extra = {}) => ({ id: newId(), type, x: 40, y: 40, width: 400, height: 200, rotation: 0, props, ...extra });

test('Chữ có gạch chân, gạch ngang; tiện ích bản đồ chọn khung nhúng hoặc nút mở liên kết Google Maps', () => {
  const design = createCardDesign({ templateId: 'cherry-post', mode: 'invitation', newId });
  const withElements = (...elements) => ({ ...design, card: { ...design.card, elements } });
  validateCardStudio(withElements(element('text', { text: 'Hẹn gặp', font: 'serif', size: 32, color: '#2b2230', align: 'center', underline: true, strike: false })));
  assert.throws(() => validateCardStudio(withElements(element('text', { text: 'x', font: 'serif', size: 32, color: '#2b2230', align: 'center', underline: 'yes' }))), /underline/);
  validateCardStudio(withElements(element('utility', { kind: 'map', text: '12 Lý Tự Trọng', display: 'embed' }),
    element('utility', { kind: 'map', text: 'Nhà hàng', display: 'button', link: 'https://maps.app.goo.gl/abc123' })));
  assert.throws(() => validateCardStudio(withElements(element('utility', { kind: 'map', display: 'satellite' }))), /display/);
  // Nút trên thiệp chỉ dẫn tới Google Maps qua https.
  assert.throws(() => validateCardStudio(withElements(element('utility', { kind: 'map', link: 'https://evil.example/maps' }))), /Google Maps/);
  assert.throws(() => validateCardStudio(withElements(element('utility', { kind: 'calendar', display: 'embed' }))), /bản đồ/);
  for (const link of ['https://www.google.com/maps/place/x', 'https://maps.google.com.vn/?q=1', 'https://goo.gl/maps/x']) assert.equal(isMapsLink(link), true, link);
  for (const link of ['http://maps.google.com', 'https://google.com.evil.io/maps', 'https://www.google.com/search?q=x', 'javascript:alert(1)'])
    assert.equal(isMapsLink(link), false, link);
});

test('Đĩa than có tiêu đề; hình trang trí trong phong thư có hiệu ứng khi chạm và bị giới hạn số lượng', () => {
  const design = createCardDesign({ templateId: 'cherry-post', mode: 'greeting', newId });
  const items = extra => ({ ...design, items: { ...design.items, ...extra } });
  validateCardStudio(items({ record: { kind: 'record', trackId: 'music-serenade', title: 'Bài của tụi mình', message: 'Nghe nhé' } }));
  assert.throws(() => validateCardStudio(items({ record: { kind: 'record', trackId: 'music-serenade', title: 'x'.repeat(101) } })), /title/);
  const decor = stickers => items({ decor: { kind: 'decor', stickers } });
  const sticker = (id, effect = 'shake') => ({ id, stickerId: 'heart-stamp', effect, x: 10, y: -10 });
  validateCardStudio(decor([sticker('d1'), sticker('d2', 'glow')]));
  assert.throws(() => validateCardStudio(decor([sticker('d1', 'spin')])), /effect/);
  assert.throws(() => validateCardStudio(decor([sticker('d1'), sticker('d1')])), /trùng/);
  assert.throws(() => validateCardStudio(decor([{ ...sticker('d1'), stickerId: 'khong-co' }])), /thư viện/);
  assert.throws(() => validateCardStudio(decor(Array.from({ length: CARD_LIMITS.decor + 1 }, (_, index) => sticker('d' + index)))), /tối đa/);
});

// WebM tối thiểu như MediaRecorder tạo: Segment không rõ kích thước, Info không có Duration, một track VP8.
function recordedWebm() {
  const vint = value => [0x80 | value];
  const node = (id, payload) => [...id, ...vint(payload.length), ...payload];
  const text = value => [...Buffer.from(value)];
  const header = node([0x1a, 0x45, 0xdf, 0xa3], node([0x42, 0x82], text('webm')));
  const info = node([0x15, 0x49, 0xa9, 0x66], node([0x2a, 0xd7, 0xb1], [0x0f, 0x42, 0x40]));
  const video = node([0xe0], [...node([0xb0], [0x02, 0x80]), ...node([0xba], [0x01, 0xe0])]);
  const track = node([0xae], [...node([0x83], [0x01]), ...node([0x86], text('V_VP8')), ...video]);
  const tracks = node([0x16, 0x54, 0xae, 0x6b], track);
  const cluster = [0x1f, 0x43, 0xb6, 0x75, 0x01, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xe7, 0x81, 0x00];
  return new Uint8Array([...header, 0x18, 0x53, 0x80, 0x67, 0x01, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, ...info, ...tracks, ...cluster]);
}

test('Video quay bằng camera được ghi thời lượng để máy chủ nhận WebM', () => {
  const raw = recordedWebm();
  assert.throws(() => validateLocalWebm(raw), /WebM/, 'Thiếu Duration thì máy chủ từ chối');
  const fixed = withWebmDuration(raw, 4200);
  const video = validateLocalWebm(fixed);
  assert.equal(video.durationMs, 4200);
  assert.deepEqual([video.width, video.height, video.codec], [640, 480, 'V_VP8']);
  // Đã có Duration: ghi đè tại chỗ, không chèn thêm.
  const again = withWebmDuration(fixed, 1500);
  assert.equal(again.length, fixed.length);
  assert.equal(validateLocalWebm(again).durationMs, 1500);
  // Tệp không phải WebM được trả lại nguyên vẹn.
  const other = new Uint8Array([1, 2, 3]);
  assert.equal(withWebmDuration(other, 1000), other);
});
