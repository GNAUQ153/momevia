import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { cardStudioAssetIds, remapCardMedia } from '../../../web/js/shared/card-studio/index.js';
import { decodePhoto } from '../gifts/photo.mjs';
import { validatePcmWav } from '../designs/audio.service.mjs';
import { stableAssetId } from '../designs/assets.service.mjs';
import { sniffMusic } from '../designs/music.service.mjs';
import { catalogError } from './validation.mjs';

const extensions = { 'audio/mpeg': 'mp3', 'audio/mp4': 'm4a', 'audio/wav': 'wav' };
const missing = () => catalogError(404, 'STUDIO_CATALOG_MEDIA_NOT_FOUND');

async function decode(kind, input) {
  if (kind === 'audio') return { ...validatePcmWav(input), mime: 'audio/wav', ext: 'wav' };
  if (kind === 'music') {
    const music = sniffMusic(input.bytes);
    if (music.mime !== input.type) throw catalogError(422, 'STUDIO_CATALOG_INVALID_CONTENT');
    return { ...music, ext: extensions[music.mime] };
  }
  const photo = await decodePhoto('data:' + input.mime + ';base64,' + input.bytes.toString('base64'));
  const { width, height } = await sharp(photo.bytes).metadata();
  return { ...photo, mime: input.mime, width, height };
}

export function createSetAssets(root) {
  const directory = path.join(root, 'set-assets');
  async function read(id) {
    if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id)) throw missing();
    try {
      const meta = JSON.parse(await fs.readFile(path.join(directory, id + '.json'), 'utf8'));
      return { meta, filePath: path.join(directory, meta.storageKey), contentType: meta.mime };
    } catch (error) {
      if (error.code === 'ENOENT') throw missing();
      throw error;
    }
  }
  return {
    read,
    async upload(kind, input, { preserveBytes = false } = {}) {
      const { bytes: validated, ext, ...metadata } = await decode(kind, input);
      const bytes = preserveBytes ? input.bytes : validated;
      const id = randomUUID();
      const meta = { ...metadata, id, mediaKind: kind, status: 'ready', bytes: bytes.length,
        storageKey: id + '.' + ext, contentHash: 'sha256:' + createHash('sha256').update(bytes).digest('hex') };
      await fs.mkdir(directory, { recursive: true });
      await fs.writeFile(path.join(directory, meta.storageKey), bytes, { flag: 'wx' });
      await fs.writeFile(path.join(directory, id + '.json'), JSON.stringify(meta), { flag: 'wx' });
      return { id, status: 'ready' };
    },
    async copyToDesign(document, definition, record, mediaRoot, mutationId) {
      const refs = new Set(cardStudioAssetIds(document.cardStudio));
      const assets = [], mapping = new Map();
      for (const { assetId, kind } of definition.assets.filter(ref => refs.has(ref.assetId))) {
        const { meta, filePath } = await read(assetId);
        const id = stableAssetId(record.ownerId, mutationId, assetId);
        const storageKey = id + path.extname(meta.storageKey);
        await fs.mkdir(mediaRoot, { recursive: true });
        const final = path.join(mediaRoot, storageKey);
        const staged = final + '.' + randomUUID() + '.pending';
        try {
          await fs.copyFile(filePath, staged, fs.constants.COPYFILE_EXCL);
          await fs.rename(staged, final);
        } finally { await fs.rm(staged, { force: true }); }
        mapping.set(assetId, id);
        document.assets.push({ assetId: id, kind });
        assets.push({ ...meta, id, storageKey, ownerId: record.ownerId, designId: record.id, createdAt: record.createdAt });
      }
      if (mapping.size) remapCardMedia(document.cardStudio, mapping);
      return assets;
    },
  };
}
