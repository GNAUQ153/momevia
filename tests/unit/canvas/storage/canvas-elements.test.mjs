import fs from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { publicDocument, validateDocument } from '../../../../web/js/shared/canvas/index.js';
import { requiresCanvasV2 } from '../../../../web/js/shared/canvas/schema.js';
import { eventTimeFromLocal, localEventTime } from '../../../../web/js/shared/canvas/interactions.js';
import { previewSvg } from '../../../../web/js/shared/canvas/documents/cover-svg.js';


test('the pre-expansion V1 fixture round-trips without a document upgrade', () => {
  const document = JSON.parse(fs.readFileSync(new URL('../../../fixtures/canvas-v1.json',import.meta.url),'utf8'));
  assert.equal(document.schemaVersion,1);
  assert.equal(document.registryVersion,1);
  assert.equal(requiresCanvasV2(document),false);
  assert.deepEqual(validateDocument(document),document);
  assert.equal(publicDocument(document).schemaVersion,1);
  assert.match(previewSvg(document),/Mở món quà/);
});

test('countdown accepts a real absolute local time, including DST gap and overlap', () => {
  assert.equal(eventTimeFromLocal('2026-11-19T18:30','Asia/Ho_Chi_Minh'),'2026-11-19T11:30:00.000Z');
  assert.equal(localEventTime('2026-11-19T11:30:00.000Z','Asia/Ho_Chi_Minh'),'2026-11-19T18:30');
  assert.throws(()=>eventTimeFromLocal('2026-03-08T02:30','America/New_York'),/không tồn tại/);
  assert.equal(eventTimeFromLocal('2026-11-01T01:30','America/New_York'),'2026-11-01T05:30:00.000Z');
});
