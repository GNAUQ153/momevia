import { t } from '../../../../core/i18n.js';
import { AUDIO_LIMITS, trimPcm } from '../../../../shared/canvas/resources/audio-pcm.js';
import { CARD_RECORD_SECONDS } from '../../../../shared/card-studio/model.js';

// Chuẩn hoá đoạn ngắn thành WAV PCM để dùng lại endpoint tải âm thanh đã kiểm quyền.
export async function recordWav(file) {
  const invalid = () => new Error(t('cardStudio.packet.audioInvalid'));
  if (!file.size || file.size > AUDIO_LIMITS.sourceBytes) throw invalid();
  const Audio = globalThis.AudioContext ?? globalThis.webkitAudioContext;
  if (!Audio) throw invalid();
  const context = new Audio();
  try {
    const decoded = await context.decodeAudioData(await file.arrayBuffer());
    if (decoded.duration < AUDIO_LIMITS.minMs / 1000 || decoded.duration > AUDIO_LIMITS.sourceSeconds ||
        decoded.length * decoded.numberOfChannels * 4 > AUDIO_LIMITS.decodedBytes) throw invalid();
    const endMs = Math.min(decoded.duration, CARD_RECORD_SECONDS) * 1000;
    return trimPcm(decoded, 0, endMs).bytes;
  } catch {
    throw invalid();
  } finally {
    await context.close().catch(() => {});
  }
}
