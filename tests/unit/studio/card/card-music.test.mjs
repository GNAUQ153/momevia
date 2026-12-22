import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { CARD_MUSIC_LIMITS, cardStudioAssetIds, createCardDesign } from '../../../../web/js/shared/card-studio/index.js';
import { assetIds, createDocument, publicDocument, validateDocument } from '../../../../web/js/shared/canvas/index.js';
import { encodeWav } from '../../../../web/js/shared/canvas/resources/audio-pcm.js';
import { MusicAssetsService, sniffMusic } from '../../../../src/modules/designs/music.service.mjs';
import { JsonDesignRepository } from '../../../../src/modules/designs/json.repository.mjs';
import { DesignsService } from '../../../../src/modules/designs/designs.service.mjs';

const copy = key => key;
const owner = { sub: '6f2b1d55-4d2a-4c55-9d38-0c5a9e7b3a11', role: 'sender' };

function documentWith(design, assets = []) {
  const document = createDocument({ presetId: 'envelope-basic' });
  document.cardStudio = design;
  if (assets.length) {
    document.schemaVersion = document.registryVersion = 3;
    document.assets = assets;
  }
  return document;
}

// Khung MPEG-1 Layer III 128 kbps 44,1 kHz, lặp lại để đủ dài như một tệp mp3 thật.
const mpegFrame = Buffer.concat([Buffer.from([0xff, 0xfb, 0x90, 0x64]), Buffer.alloc(413)]);
const mp3 = Buffer.concat(Array(8).fill(mpegFrame));
const id3 = Buffer.concat([Buffer.from('ID3'), Buffer.from([4, 0, 0, 0, 0, 0, 10]), Buffer.alloc(10), mp3]);
const m4a = Buffer.concat([Buffer.from([0, 0, 0, 0x20]), Buffer.from('ftypM4A '), Buffer.alloc(20), Buffer.alloc(200)]);
const wav = Buffer.from(encodeWav(new Float32Array(4410)));

test('Nhạc nền: một nguồn (thư viện hoặc tệp đã khai báo), dùng được cho thiệp chúc và thiệp mời', () => {
  for (const mode of ['greeting', 'invitation']) {
    const design = createCardDesign({ mode, copy });
    design.music = { trackId: 'music-happy' };
    validateDocument(documentWith(design));
    assert.deepEqual(publicDocument(documentWith(design)).cardStudio.music, { trackId: 'music-happy' });

    const assetId = randomUUID();
    design.music = { assetId, title: 'Bài của chúng mình' };
    const document = documentWith(design, [{ assetId, kind: 'music' }]);
    validateDocument(document);
    assert.deepEqual(cardStudioAssetIds(design), [assetId]);
    assert.deepEqual(assetIds(document), [assetId]);
    assert.deepEqual(publicDocument(document).assets, [{ assetId, kind: 'music' }]);

    for (const [music, assets] of [
      [{ trackId: 'music-happy', assetId }, [{ assetId, kind: 'music' }]],
      [{}, []],
      [{ trackId: 'calm-dawn' }, []],
      [{ assetId }, []],
      [{ assetId }, [{ assetId, kind: 'audio' }]],
      [{ assetId, title: 'x'.repeat(CARD_MUSIC_LIMITS.title + 1) }, [{ assetId, kind: 'music' }]],
      [{ trackId: 'music-happy', url: 'https://example.test/song.mp3' }, []],
    ]) {
      design.music = music;
      assert.throws(() => validateDocument(documentWith(design, assets)), /music/, JSON.stringify(music));
    }
  }
});

test('Tệp nhạc nhận diện bằng chữ ký đầu tệp, từ chối tệp giả hoặc quá 5 MB', () => {
  assert.equal(sniffMusic(mp3).mime, 'audio/mpeg');
  assert.equal(sniffMusic(id3).mime, 'audio/mpeg');
  assert.equal(sniffMusic(m4a).mime, 'audio/mp4');
  assert.equal(sniffMusic(wav).mime, 'audio/wav');
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(200)]);
  const html = Buffer.from('<!doctype html><script>alert(1)</script>'.padEnd(200, ' '));
  const badId3 = Buffer.concat([Buffer.from('ID3'), Buffer.from([4, 0, 0, 0, 0, 0, 10]), Buffer.alloc(10), html]);
  const huge = Buffer.concat([mpegFrame, Buffer.alloc(CARD_MUSIC_LIMITS.bytes)]);
  for (const bytes of [png, html, badId3, huge, mp3.subarray(0, 20)]) assert.throws(() => sniffMusic(bytes), error => error.code === 'MUSIC_INVALID');
});

test('Tải nhạc nền: lưu tệp, gửi lại cùng mã không tạo bản trùng, kiểu khai báo phải khớp nội dung', async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'momevia-card-music-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const repository = new JsonDesignRepository(path.join(root, 'canvas.json'));
  const designs = new DesignsService({ repository, publication: repository,
    config: { giftTtlDays: 365, baseUrl: 'http://fixture.test' }, flags: { read: true, edit: true, publish: true },
    mediaRoot: path.join(root, 'assets'), profile: { mode: 'json', supported: true } });
  const music = new MusicAssetsService(designs);
  const { design } = await designs.create(owner, { source: { kind: 'blank' }, presetId: 'envelope-basic', editor: 'card', cardMode: 'greeting', mutationId: randomUUID() });
  const mutation = randomUUID();
  const asset = await music.upload(owner, design.id, mutation, { type: 'audio/mpeg', bytes: id3 });
  assert.equal(asset.mediaKind, 'music');
  assert.equal(asset.mime, 'audio/mpeg');
  assert.equal((await music.upload(owner, design.id, mutation, { type: 'audio/mpeg', bytes: id3 })).id, asset.id);
  assert(fs.existsSync(path.join(root, 'assets', asset.id + '.mp3')));
  await assert.rejects(music.upload(owner, design.id, randomUUID(), { type: 'audio/mp4', bytes: mp3 }), error => error.code === 'MUSIC_INVALID');

  const document = structuredClone(design.document);
  document.schemaVersion = document.registryVersion = 3;
  document.assets.push({ assetId: asset.id, kind: 'music' });
  document.cardStudio.music = { assetId: asset.id, title: 'Bài hát' };
  await designs.save(owner, design.id, { expectedRevision: design.revision, mutationId: randomUUID(), title: 'Nhạc', document });
  assert.deepEqual((await designs.get(owner, design.id)).document.cardStudio.music, { assetId: asset.id, title: 'Bài hát' });

  // Khai báo tệp nhạc như ảnh thì server từ chối vì kiểu tài sản không khớp nội dung.
  const saved = await designs.get(owner, design.id);
  const wrong = structuredClone(saved.document);
  delete wrong.cardStudio.music;
  wrong.assets = wrong.assets.map(entry => (entry.assetId === asset.id ? { ...entry, kind: 'image' } : entry));
  wrong.cardStudio.card.elements.push({ id: 'photo-1', type: 'image', x: 0, y: 0, width: 100, height: 100, rotation: 0,
    props: { assetId: asset.id, frame: 'rect' } });
  await assert.rejects(designs.save(owner, design.id, { expectedRevision: saved.revision, mutationId: randomUUID(), title: 'x', document: wrong }),
    error => error.code === 'ASSET_KIND');
});
