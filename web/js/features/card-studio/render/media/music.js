import { soundtrackById } from '../../../../shared/canvas/resources/soundtracks.js';
import { html, svg } from '../paint.js';

const NOTE = 'M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z';
const MUTED = 'M4 4l16 16';

/** Địa chỉ phát của nhạc nền: bài trong thư viện hoặc tệp người gửi tải lên; '' khi thiệp không có nhạc nền. */
export function musicSource(design, assetUrl) {
  const music = design?.music;
  if (!music) return '';
  return music.assetId ? assetUrl(music.assetId) : soundtrackById(music.trackId)?.src ?? '';
}

/**
 * Nhạc nền của tấm thiệp: phát lặp từ lúc người nhận bấm mở phong thư (lần chạm đó cho phép trình duyệt phát âm thanh).
 * Đĩa than, video hay khối Nhạc phát thì nhạc nền tạm nhường, chúng dừng thì phát tiếp.
 * Nút ở góc cho người nhận tắt/bật; Studio mở thư lặng lẽ nên không tự phát.
 */
export class CardMusic {
  button;
  #labels;
  #audio = null;
  #source = '';
  #active = false;
  #muted = false;
  #startMuted = false;
  #suspended = false;
  #holders = new Set();

  constructor(labels, signal) {
    this.#labels = labels;
    this.button = html('button', 'cs-music-toggle', svg('svg', {
      viewBox: '0 0 24 24', width: 18, height: 18, fill: 'none', stroke: 'currentColor', 'stroke-width': 2,
      'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true',
    }, svg('path', { d: NOTE }), svg('path', { class: 'cs-music-toggle__off', d: MUTED })));
    this.button.type = 'button';
    this.button.hidden = true;
    this.button.addEventListener('click', () => {
      this.#muted = !this.#muted;
      if (this.#muted) this.#audio?.pause();
      else this.#play();
      this.#sync();
    }, { signal });
    signal?.addEventListener('abort', () => this.stop(), { once: true });
    this.#sync();
  }

  /** Cập nhật nguồn nhạc khi dữ liệu thiệp đổi; đang phát thì chuyển sang bài mới. */
  render(design, assetUrl) {
    const source = musicSource(design, assetUrl);
    const startMuted = Boolean(design?.music?.startMuted);
    if (this.#startMuted !== startMuted) {
      this.#startMuted = this.#muted = startMuted;
      if (this.#muted) this.#audio?.pause();
      this.#sync();
    }
    if (source === this.#source) return;
    this.#source = source;
    this.#audio?.pause();
    this.#audio = null;
    if (source) {
      const audio = html('audio');
      audio.loop = true;
      audio.preload = 'none';
      audio.src = source;
      this.#audio = audio;
      if (this.#active) this.#play();
    }
    this.#sync();
  }

  /** Người nhận vừa bấm mở phong thư: gọi ngay trong lần chạm để trình duyệt cho phép phát. */
  start() {
    this.#active = true;
    this.#play();
    this.#sync();
  }

  stop() {
    this.#active = false;
    if (this.#startMuted) this.#muted = true;
    this.#holders.clear();
    if (this.#audio) {
      this.#audio.pause();
      this.#audio.currentTime = 0;
    }
    this.#sync();
  }

  setSuspended(suspended) {
    this.#suspended = suspended;
    if (suspended) this.#audio?.pause();
    else this.#play();
  }

  dispose() {
    this.stop();
    if (!this.#audio) return;
    this.#audio.removeAttribute('src');
    this.#audio.load();
    this.#audio = null;
  }

  /** Âm thanh hoặc video khác trong thiệp bắt đầu phát: nhạc nền nhường. */
  hold(media) {
    if (media === this.#audio) return;
    this.#holders.add(media);
    this.#audio?.pause();
  }

  release(media) {
    if (!this.#holders.delete(media)) return;
    if (!this.#holders.size) this.#play();
  }

  #play() {
    const audio = this.#audio;
    if (!audio || !this.#active || this.#suspended || this.#muted || this.#holders.size || !audio.paused) return;
    // Trình duyệt chặn tự phát (chưa có lần chạm): hiện nút ở trạng thái tắt để người nhận bấm bật.
    void audio.play().catch(error => {
      if (error.name === 'AbortError' || audio !== this.#audio) return;
      this.#muted = true;
      this.#sync();
    });
  }

  #sync() {
    this.button.hidden = !this.#active || !this.#audio;
    const label = this.#muted ? this.#labels.on : this.#labels.off;
    this.button.setAttribute('aria-label', label);
    this.button.title = label;
    this.button.setAttribute('aria-pressed', String(!this.#muted));
  }
}
