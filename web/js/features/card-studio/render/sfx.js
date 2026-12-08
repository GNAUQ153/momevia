// Âm thanh mở phong thư, tổng hợp bằng WebAudio ngay trên trình duyệt: không cần file âm thanh,
// nên không bao giờ mất tài nguyên khi xuất bản hoặc mở lại. Chỉ phát sau thao tác của người dùng.
export class EnvelopeSounds {
  #context = null;
  #jackBuffer = null;

  #audio() {
    const Context = globalThis.AudioContext ?? globalThis.webkitAudioContext;
    if (!Context) return null;
    this.#context ??= new Context();
    if (this.#context.state === 'suspended') void this.#context.resume();
    return this.#context;
  }

  // Tiếng ồn trắng lọc dải: nền cho tiếng giấy và tiếng sáp vỡ.
  #noise(context, seconds) {
    const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * seconds), context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let index = 0; index < data.length; index++) data[index] = Math.random() * 2 - 1;
    const source = context.createBufferSource();
    source.buffer = buffer;
    return source;
  }

  #burst(context, { at, seconds, frequency, q = 1, gain = .3, type = 'bandpass' }) {
    const source = this.#noise(context, seconds);
    const filter = context.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = q;
    const level = context.createGain();
    level.gain.setValueAtTime(0, at);
    level.gain.linearRampToValueAtTime(gain, at + .012);
    level.gain.exponentialRampToValueAtTime(.0008, at + seconds);
    source.connect(filter).connect(level).connect(context.destination);
    source.start(at);
    source.stop(at + seconds + .02);
  }

  // Sáp tách: một tiếng "tách" giòn và một nhịp trầm ngắn.
  seal() {
    const context = this.#audio();
    if (!context) return;
    const now = context.currentTime;
    this.#burst(context, { at: now, seconds: .07, frequency: 3200, q: 2.5, gain: .32 });
    const thump = context.createOscillator();
    const level = context.createGain();
    thump.frequency.setValueAtTime(180, now);
    thump.frequency.exponentialRampToValueAtTime(70, now + .12);
    level.gain.setValueAtTime(.22, now);
    level.gain.exponentialRampToValueAtTime(.001, now + .14);
    thump.connect(level).connect(context.destination);
    thump.start(now);
    thump.stop(now + .16);
  }

  // Giấy sột soạt khi nắp mở: vài lớp nhiễu lọc dải lệch nhịp.
  paper() {
    const context = this.#audio();
    if (!context) return;
    const now = context.currentTime;
    [[0, .32, 1800], [.12, .4, 2600], [.3, .45, 1400]].forEach(([offset, seconds, frequency]) =>
      this.#burst(context, { at: now + offset, seconds, frequency, q: .8, gain: .09 }));
  }

  // Vật phẩm nảy lên: một nốt "pop" mềm.
  pop(pitch = 1) {
    const context = this.#audio();
    if (!context) return;
    const now = context.currentTime;
    const tone = context.createOscillator();
    const level = context.createGain();
    tone.type = 'sine';
    tone.frequency.setValueAtTime(520 * pitch, now);
    tone.frequency.exponentialRampToValueAtTime(880 * pitch, now + .06);
    level.gain.setValueAtTime(.0001, now);
    level.gain.exponentialRampToValueAtTime(.08, now + .01);
    level.gain.exponentialRampToValueAtTime(.0001, now + .16);
    tone.connect(level).connect(context.destination);
    tone.start(now);
    tone.stop(now + .18);
  }

  prepareJack() {
    const context = this.#audio();
    if (!context || this.#jackBuffer) return;
    this.#jackBuffer = fetch('/assets/card-studio/jack-laugh.mp3')
      .then(response => {
        if (!response.ok) throw new Error('Audio unavailable');
        return response.arrayBuffer();
      })
      .then(bytes => context.decodeAudioData(bytes))
      .catch(() => null);
  }

  jack(seconds) {
    const context = this.#context;
    let source;
    let stopped = false;
    void this.#jackBuffer?.then(buffer => {
      if (stopped || !buffer || context?.state !== 'running') return;
      source = context.createBufferSource();
      const level = context.createGain();
      level.gain.value = .65;
      source.buffer = buffer;
      source.connect(level).connect(context.destination);
      source.start(0, 0, Math.min(buffer.duration, seconds));
    });
    return () => {
      stopped = true;
      source?.stop();
    };
  }

  dispose() {
    void this.#context?.close();
    this.#context = null;
    this.#jackBuffer = null;
  }
}
