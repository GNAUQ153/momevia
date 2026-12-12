import { withWebmDuration } from '../card-studio/studio/webm-duration.js';
import { renderPoster } from './social-poster.js';

const seconds = 6;
function formats(audio) {
  if (!globalThis.HTMLCanvasElement?.prototype.captureStream || !globalThis.MediaRecorder?.isTypeSupported) return [];
  return [
    'video/mp4;codecs=avc1.42E028' + (audio ? ',mp4a.40.2' : ''),
    'video/webm;codecs=vp8' + (audio ? ',opus' : ''),
    'video/webm',
  ].filter(type => MediaRecorder.isTypeSupported(type));
}
export const videoFormat = audio => formats(audio)[0];

// A short original music-box phrase, recorded straight into the file, never the microphone.
function chimes(audio, output) {
  for (const [i, note] of [72, 76, 79, 83, 84, 79, 76, 74, 79, 84].entries()) {
    const start = audio.currentTime + .18 + i * .47;
    const gain = audio.createGain();
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(.13, start + .015);
    gain.gain.exponentialRampToValueAtTime(.0001, start + 1.32);
    gain.connect(output);
    const tone = audio.createOscillator();
    tone.frequency.value = 440 * 2 ** ((note - 69) / 12);
    tone.connect(gain);
    tone.start(start);
    tone.stop(start + 1.35);
  }
}

export async function recordOpening(canvas, art, options, signal) {
  // Some browsers advertise H.264 but reject the actual resolution or audio encoder.
  const types = formats(options.music);
  let failure;
  for (const mimeType of types) {
    signal.throwIfAborted();
    try { return await encode(canvas, art, options, signal, mimeType); }
    catch (error) {
      if (error?.message === 'RECORD_TIMEOUT') throw error;
      failure = error;
    }
  }
  throw failure || new Error('NO_RECORDER');
}

async function encode(canvas, art, options, signal, mimeType) {
  renderPoster(canvas, art, options, 0);
  const stream = canvas.captureStream(25);
  let audio, frame, recorder, timeout;
  try {
    if (options.music) {
      audio = new AudioContext();
      await audio.resume();
      const destination = audio.createMediaStreamDestination();
      stream.addTrack(destination.stream.getAudioTracks()[0]);
      chimes(audio, destination);
    }
    signal.throwIfAborted();
    recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 5000000 });
    const parts = [];
    await new Promise((resolve, reject) => {
      recorder.ondataavailable = event => { if (event.data.size) parts.push(event.data); };
      recorder.onerror = event => reject(event.error);
      recorder.onstop = resolve;
      signal.addEventListener('abort', () => reject(signal.reason), { once: true });
      const start = performance.now();
      const paint = () => {
        if (signal.aborted) return;
        const time = (performance.now() - start) / 1000;
        renderPoster(canvas, art, options, time);
        if (time < seconds) frame = requestAnimationFrame(paint);
        else recorder.stop();
      };
      recorder.start();
      paint();
      timeout = setTimeout(() => reject(new Error('RECORD_TIMEOUT')), 15000);
    });
    signal.throwIfAborted();
    if (!parts.length) throw new Error('EMPTY_FILE');
    const mp4 = mimeType.startsWith('video/mp4');
    const data = mp4 ? parts : [withWebmDuration(new Uint8Array(await new Blob(parts).arrayBuffer()), seconds * 1000)];
    const extension = mp4 ? 'mp4' : 'webm';
    return new File(data, 'momevia.' + extension, { type: 'video/' + extension });
  } finally {
    clearTimeout(timeout);
    cancelAnimationFrame(frame);
    if (recorder?.state === 'recording') recorder.stop();
    stream.getTracks().forEach(track => track.stop());
    await audio?.close();
  }
}
