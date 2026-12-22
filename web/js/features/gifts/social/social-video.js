import { withWebmDuration } from '../../card-studio/studio/media/webm-duration.js';
import { renderPoster } from './social-poster.js';
import { videoFormats } from './video-formats.js';

const seconds = 6;
// Some encoders drop the first or final frames. Never offer a truncated preview as a finished story.
export const validStoryDuration = duration => Number.isFinite(duration) && Math.abs(duration - seconds) <= .5;
export const videoFormat = audio => videoFormats(audio)[0];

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

export async function recordOpening(canvas, art, options, signal, onProgress) {
  // Some browsers advertise H.264 but reject the actual resolution or audio encoder.
  const types = videoFormats(options.music);
  let failure;
  for (const mimeType of types) {
    signal.throwIfAborted();
    try { return await encode(canvas, art, options, signal, mimeType, onProgress); }
    catch (error) {
      if (error?.message === 'RECORD_TIMEOUT') throw error;
      failure = error;
    }
  }
  throw failure || new Error('NO_RECORDER');
}

async function encode(canvas, art, options, signal, mimeType, onProgress) {
  renderPoster(canvas, art, options, 0);
  const stream = canvas.captureStream(25);
  let audio, frame, recorder, timeout;
  try {
    if (options.music) {
      audio = new AudioContext();
      await audio.resume();
      const destination = audio.createMediaStreamDestination();
      stream.addTrack(destination.stream.getAudioTracks()[0]);
      // MediaRecorder may wait for the first audio sample before firing start.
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
      // Encoder startup may take seconds on the first capture. Keep the first frame
      // flowing until the recorder actually starts, then run the animation clock.
      const requested = performance.now();
      let start, lastFrame = -1;
      recorder.onstart = () => {
        if (signal.aborted || recorder.state !== 'recording') return;
        // Count a short first frame, but exclude long encoder initialization delays.
        start = Math.max(requested, performance.now() - 200);
      };
      let lastPercent = -1;
      const paint = () => {
        if (signal.aborted) return;
        const time = start == null ? 0 : (performance.now() - start) / 1000;
        const index = Math.floor(time * 25);
        if (start != null && index === lastFrame) {
          frame = requestAnimationFrame(paint);
          return;
        }
        lastFrame = index;
        renderPoster(canvas, art, options, time);
        const percent = Math.min(100, Math.floor(time / seconds * 100));
        if (percent !== lastPercent) {
          onProgress?.(percent / 100);
          lastPercent = percent;
        }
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
