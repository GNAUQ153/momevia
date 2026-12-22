import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { prepareEffect } from '../../../../src/modules/creator/media/effects.mjs';

async function animation(format, count = 3) {
  const frames = Array.from({ length: count }, (_, i) => {
    const image = Buffer.alloc(16 * 24 * 4);
    for (let px = 0; px < 16 * 24; px++) {
      image[4 * px + i % 3] = 255;
      image[4 * px + 3] = 255;
    }
    return image;
  });
  return sharp(Buffer.concat(frames), { raw: { width: 16, height: 24 * count, channels: 4, pageHeight: 24 } })
    [format]({ delay: frames.map((_, i) => 100 + i * 10), loop: 0, lossless: true }).toBuffer();
}

for (const format of ['webp','gif']) {
  test('Creator ' + format + ' preserves motion, timing, transparency and aspect ratio', async () => {
    const encoded = (await animation(format)).toString('base64');
    const { png, frameDelays } = await prepareEffect(encoded);
    assert.deepEqual(frameDelays, [100,110,120]);
    const image = sharp(Buffer.from(png, 'base64'));
    const meta = await image.metadata();
    assert.deepEqual([meta.format, meta.width, meta.height, meta.exif], ['png',96,288,undefined]);
    const pixels = await image.raw().toBuffer();
    for (let i = 0; i < 3; i++) {
      const offset = ((i * 96 + 48) * 96 + 48) * 4;
      assert(pixels[offset + i] >= 250);
      assert.equal(pixels[offset + 3], 255);
      assert.equal(pixels[offset - 9 * 4 + 3], 0);
    }
  });
}

test('Creator effect input rejects still, forged, oversized and excessive frame sequences', async () => {
  for (const bytes of [await animation('webp', 1), Buffer.from('<svg onload="alert(1)"></svg>'), Buffer.from('GIF89a not an animation')])
    await assert.rejects(prepareEffect(bytes.toString('base64')), { status: 422 });
  await assert.rejects(prepareEffect((await animation('gif', 81)).toString('base64')), { status: 413 });
  await assert.rejects(prepareEffect(Buffer.alloc(2 * 1024 * 1024 + 1).toString('base64')), { status: 413 });
});
