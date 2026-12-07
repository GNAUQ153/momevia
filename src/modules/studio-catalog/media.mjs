import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { decodePhoto } from '../gifts/photo.mjs';
import { validatePcmWav } from '../designs/audio.service.mjs';
import { catalogError, rightsSource } from './validation.mjs';

const hashOf = bytes => createHash('sha256').update(bytes).digest('hex');

export function createStudioCatalogMedia(root) {
  const file = (hash, extension) => {
    if (typeof hash !== 'string' || !/^[a-f0-9]{64}$/.test(hash)) throw catalogError(404, 'STUDIO_CATALOG_MEDIA_NOT_FOUND');
    return path.join(root, hash + extension);
  };
  async function store(bytes, extension) {
    const hash = hashOf(bytes);
    const final = file(hash, extension);
    await fs.mkdir(root, { recursive: true });
    const pending = final + '.' + randomUUID() + '.pending';
    try {
      const exists = await fs.stat(final).catch(error => {
        if (error.code === 'ENOENT') return null;
        throw error;
      });
      if (!exists) {
        await fs.writeFile(pending, bytes, { flag: 'wx', mode: 0o600 });
        await fs.rename(pending, final);
      }
    } finally { await fs.rm(pending, { force: true }); }
    return hash;
  }
  return {
    async importCover(bytes, cover) {
      const rights = rightsSource(cover.rights);
      const info = await sharp(bytes).metadata().catch(() => null);
      if (!rights || info?.format !== 'webp' || info.width > 1200 || info.height > 1200 || hashOf(bytes) !== cover.hash)
        throw catalogError(422, 'STUDIO_CATALOG_INVALID_CONTENT');
      return { hash: await store(bytes, '.webp'), width: info.width, height: info.height, rights };
    },
    async image(data, license, size) {
      const rights = rightsSource(license);
      if (!rights) throw catalogError(422, 'STUDIO_CATALOG_RIGHTS_REQUIRED');
      const photo = await decodePhoto(data);
      if (!photo) throw catalogError(422, 'STUDIO_CATALOG_IMAGE_REQUIRED');
      const { data: bytes, info } = await sharp(photo.bytes)
        .resize({ width: size, height: size, fit: 'inside', withoutEnlargement: true }).webp({ quality: 88 }).toBuffer({ resolveWithObject: true });
      const hash = await store(bytes, '.webp');
      return { hash, width: info.width, height: info.height, rights };
    },
    async audio(data, license) {
      const rights = rightsSource(license);
      if (!rights) throw catalogError(422, 'STUDIO_CATALOG_RIGHTS_REQUIRED');
      if (typeof data !== 'string' || !/^data:audio\/(?:wav|x-wav|wave);base64,[A-Za-z0-9+/]+=*$/.test(data) || data.length > 1_200_000)
        throw catalogError(422, 'STUDIO_CATALOG_AUDIO_REQUIRED');
      const { bytes, durationMs } = validatePcmWav(Buffer.from(data.slice(data.indexOf(',') + 1), 'base64'));
      return { hash: await store(bytes, '.wav'), durationMs, rights };
    },
    async read(hash, extension = '.webp') {
      try { return await fs.readFile(file(hash, extension)); }
      catch (error) {
        if (error.code === 'ENOENT') throw catalogError(404, 'STUDIO_CATALOG_MEDIA_NOT_FOUND');
        throw error;
      }
    },
  };
}
