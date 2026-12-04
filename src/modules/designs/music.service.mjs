import fs from 'node:fs';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { CARD_MUSIC_LIMITS, CARD_MUSIC_TYPES } from '../../../web/js/shared/card-studio/model.js';
import { canvasError, uuid } from './errors.mjs';

// Nhạc nền Card Studio: lưu nguyên tệp nén người gửi chọn (mp3, m4a, wav), không giải mã hay chạy công cụ ngoài.
// Kiểu tệp xác định bằng chữ ký đầu tệp và phải khớp content-type trình duyệt gửi lên.
const EXTENSIONS = Object.freeze({ 'audio/mpeg': 'mp3', 'audio/mp4': 'm4a', 'audio/wav': 'wav' });
const invalid = () => canvasError(422, 'MUSIC_INVALID', 'Chỉ nhận nhạc mp3, m4a hoặc wav, tối đa 5 MB.');

function mpegFrame(b, at) {
  // Khung MPEG audio: 11 bit đồng bộ, phiên bản và layer hợp lệ, bitrate và tần số lấy mẫu không phải giá trị cấm.
  return at + 4 <= b.length && b[at] === 0xff && (b[at + 1] & 0xe0) === 0xe0 && (b[at + 1] & 0x18) !== 0x08
    && (b[at + 1] & 0x06) !== 0 && (b[at + 2] & 0xf0) !== 0xf0 && (b[at + 2] & 0x0c) !== 0x0c;
}

export function sniffMusic(input) {
  const b = Buffer.from(input);
  if (b.length < 64 || b.length > CARD_MUSIC_LIMITS.bytes) throw invalid();
  if (b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WAVE' && b.readUInt32LE(4) === b.length - 8) return { bytes: b, mime: 'audio/wav' };
  if (b.toString('ascii', 4, 8) === 'ftyp') {
    const size = b.readUInt32BE(0);
    if (size >= 16 && size <= 256 && size % 4 === 0 && /^[\x20-\x7e]{4}$/.test(b.toString('latin1', 8, 12))) return { bytes: b, mime: 'audio/mp4' };
    throw invalid();
  }
  if (b.toString('ascii', 0, 3) === 'ID3') {
    // Thẻ ID3v2: kích thước syncsafe 4 byte; ngay sau thẻ phải là khung MPEG.
    if (b[3] > 4 || [6, 7, 8, 9].some(at => b[at] & 0x80)) throw invalid();
    const end = 10 + ((b[6] << 21) | (b[7] << 14) | (b[8] << 7) | b[9]) + (b[5] & 0x10 ? 10 : 0);
    let at = end;
    // Một số bộ ghi chèn byte đệm 0 sau thẻ.
    while (at < b.length && at < end + 4096 && b[at] === 0) at++;
    if (mpegFrame(b, at)) return { bytes: b, mime: 'audio/mpeg' };
    throw invalid();
  }
  if (mpegFrame(b, 0)) return { bytes: b, mime: 'audio/mpeg' };
  throw invalid();
}

export async function musicBody(req) {
  const type = req.headers['content-type'];
  if (!CARD_MUSIC_TYPES.includes(type)) throw canvasError(415, 'MUSIC_TYPE', 'Chỉ nhận nhạc mp3, m4a hoặc wav.');
  const declared = req.headers['content-length'];
  if (declared !== undefined && (!/^\d+$/.test(declared) || Number(declared) > CARD_MUSIC_LIMITS.bytes))
    throw canvasError(413, 'MUSIC_SIZE', 'Tệp nhạc vượt 5 MB.');
  const chunks = [];
  let length = 0;
  for await (const chunk of req) {
    length += chunk.length;
    if (length > CARD_MUSIC_LIMITS.bytes) throw canvasError(413, 'MUSIC_SIZE', 'Tệp nhạc vượt 5 MB.');
    chunks.push(chunk);
  }
  if (declared !== undefined && Number(declared) !== length) throw canvasError(422, 'MUSIC_SIZE', 'Kích thước thực tế không khớp.');
  return { type, bytes: Buffer.concat(chunks) };
}

export class MusicAssetsService {
  constructor(designs) { this.designs = designs; }

  async upload(user, designId, mutationId, { type, bytes }) {
    const d = this.designs;
    d.requireEdit();
    d.requireSoundCreate();
    uuid(mutationId);
    await d.get(user, designId);
    await d.repository.requireMusic?.();
    const music = sniffMusic(bytes);
    if (music.mime !== type) throw invalid();
    // Mã tài sản tất định theo mutation: gửi lại cùng yêu cầu không tạo bản trùng.
    const hex = createHash('sha256').update(`${user.sub}:${designId}:music:${mutationId}`).digest('hex').slice(0, 32).split('');
    hex[12] = '5';
    hex[16] = '8';
    const h = hex.join('');
    const id = `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
    const contentHash = `sha256:${createHash('sha256').update(music.bytes).digest('hex')}`;
    const existing = await d.repository.getAsset(user.sub, id);
    if (existing) {
      if (existing.contentHash !== contentHash) throw canvasError(409, 'ASSET_MUTATION_CONFLICT', 'Mã tải nhạc đã dùng cho nội dung khác.');
      if (d.assetExists(existing)) return this.view(existing);
    }
    fs.mkdirSync(d.mediaRoot, { recursive: true });
    const storageKey = `${id}.${EXTENSIONS[music.mime]}`;
    const final = path.join(d.mediaRoot, storageKey);
    const stage = path.join(d.mediaRoot, `${id}.${randomUUID()}.staging`);
    fs.writeFileSync(stage, music.bytes, { flag: 'wx' });
    try {
      const asset = { id, ownerId: user.sub, designId, status: 'ready', mediaKind: 'music', mime: music.mime, bytes: music.bytes.length,
        width: 0, height: 0, contentHash, storageKey, createdAt: new Date().toISOString() };
      return this.view(await d.repository.insertAsset(user.sub, designId, asset, { prepare: () => {
        if (fs.existsSync(final)) {
          if (`sha256:${createHash('sha256').update(fs.readFileSync(final)).digest('hex')}` !== contentHash)
            throw canvasError(409, 'ASSET_MUTATION_CONFLICT', 'Nội dung tải lại không khớp.');
        } else fs.renameSync(stage, final);
      } }));
    } finally {
      if (fs.existsSync(stage)) fs.unlinkSync(stage);
    }
  }

  view(asset) {
    return { id: asset.id, assetId: asset.id, status: asset.status, mediaKind: 'music', mime: asset.mime, bytes: asset.bytes };
  }
}
