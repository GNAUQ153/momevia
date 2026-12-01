// Phong thư Envelope Studio (reference/MOMEVIA_Birthday_V28.html) dùng chung cho Three.js và thư viện Canvas.
// Đường vẽ giữ nguyên toạ độ gốc trên khung 600×560 (y hướng xuống); bản lề nắp nằm ở y = 237.
export const STUDIO_ENVELOPE_VIEWBOX = Object.freeze({ width: 600, height: 560, hinge: 237, left: 35, right: 565, bottom: 529, tip: 13 });

export const STUDIO_ENVELOPE_PATHS = Object.freeze({
  back: 'M35 237 H565 V517 Q565 529 553 529 H47 Q35 529 35 517 Z',
  lid: 'M35 237 Q35 225 48 214 L280 30 Q300 13 320 30 L552 214 Q565 225 565 237 Z',
  liner: 'M49 235 Q49 229 58 222 L287 43 Q300 33 313 43 L542 222 Q551 229 551 235 Z',
  left: 'M35 237 Q42 238 53 246 L300 437 L47 529 Q35 529 35 517 Z',
  right: 'M565 237 Q558 238 547 246 L300 437 L553 529 Q565 529 565 517 Z',
  bottom: 'M38 520 L270 351 Q300 330 330 351 L562 520 Q559 529 553 529 H47 Q41 529 38 520 Z',
  // Giọt sáp quanh gốc (0, 0), bán kính khoảng 24.
  wax: 'M-20 -3 Q-23 -17 -9 -22 Q0 -25 9 -20 Q23 -19 23 -5 Q26 8 16 18 Q4 26 -9 21 Q-23 19 -23 6 Z',
});

// Năm bộ màu gốc (collections25) cùng màu sáp đã chọn cho từng bộ.
export const STUDIO_ENVELOPE_PALETTES = Object.freeze({
  cherry: { envelope: '#9B3545', liner: '#CB9B85', paper: '#FBF2E4', ink: '#8B293C', seal: '#6B1D2B', background: '#F4E7DF' },
  blue: { envelope: '#A8BBC9', liner: '#779AB6', paper: '#FAF4E9', ink: '#3D607E', seal: '#3D607E', background: '#E8EDF0' },
  spring: { envelope: '#E9DDC5', liner: '#82916E', paper: '#FBF3E2', ink: '#526441', seal: '#526441', background: '#EDF0E5' },
  timeless: { envelope: '#E6D3B6', liner: '#AA8969', paper: '#FBF3E6', ink: '#765237', seal: '#8A3B2E', background: '#EEE6DB' },
  raspberry: { envelope: '#F2E4CF', liner: '#C91559', paper: '#FCF7E7', ink: '#C91559', seal: '#C91559', background: '#F3E8DF' },
});

// Khung viền mảnh góc khuyết của thiệp "fineframe" (toạ độ 0–100, nét không co giãn).
// Khung nằm sát mép giấy (lề 1–3%) để vùng chữ của lá thư luôn ở bên trong.
export const FINE_FRAME = Object.freeze([
  { d: 'M4 .6H96Q96 2.4 99.2 2.4V97.6Q96 97.6 96 99.4H4Q4 97.6 .8 97.6V2.4Q4 2.4 4 .6Z', fill: 'none', stroke: 'color', strokeWidth: 1.1 },
  { d: 'M5.2 1.5H94.8Q94.8 3.3 97.9 3.3V96.7Q94.8 96.7 94.8 98.5H5.2Q5.2 96.7 2.1 96.7V3.3Q5.2 3.3 5.2 1.5Z', fill: 'none', stroke: 'color', strokeWidth: .6 },
  { d: 'M50 0L51.2 1 50 2 48.8 1Z', fill: 'color' },
  { d: 'M50 98L51.2 99 50 100 48.8 99Z', fill: 'color' },
]);

export const STUDIO_ENVELOPE_PALETTE_IDS = Object.freeze(Object.keys(STUDIO_ENVELOPE_PALETTES));

// Đọc đường SVG tuyệt đối gồm M, L, H, V, Q, Z (đủ cho bộ đường vẽ ở trên).
export class SvgPath {
  static #TOKEN = /[MLHVQZ]|-?(?:\d+\.?\d*|\.\d+)/gi;

  #commands = [];

  constructor(d) {
    const tokens = d.match(SvgPath.#TOKEN) ?? [];
    let index = 0, x = 0, y = 0;
    const number = () => {
      const value = Number(tokens[index++]);
      if (!Number.isFinite(value)) throw new SyntaxError(`Đường SVG không hợp lệ: ${d}`);
      return value;
    };
    while (index < tokens.length) {
      const command = tokens[index++].toUpperCase();
      if (command === 'M' || command === 'L') { x = number(); y = number(); this.#commands.push([command, x, y]); }
      else if (command === 'H') { x = number(); this.#commands.push(['L', x, y]); }
      else if (command === 'V') { y = number(); this.#commands.push(['L', x, y]); }
      else if (command === 'Q') { const cx = number(), cy = number(); x = number(); y = number(); this.#commands.push(['Q', cx, cy, x, y]); }
      else if (command === 'Z') this.#commands.push(['Z']);
      else throw new SyntaxError(`Lệnh SVG chưa hỗ trợ: ${command}`);
    }
  }

  get commands() {
    return this.#commands.map(command => [...command]);
  }

  // Áp phép biến đổi điểm cho từng toạ độ; dùng để đổi sang hệ Three.js hoặc khung 0–100 của Canvas.
  map(point) {
    return this.#commands.map(([command, ...values]) => {
      const out = [command];
      for (let i = 0; i < values.length; i += 2) out.push(...point(values[i], values[i + 1]));
      return out;
    });
  }

  // Xuất lại chuỗi d sau khi biến đổi, làm tròn 2 chữ số.
  toString(point = (x, y) => [x, y]) {
    const round = value => String(Math.round(value * 100) / 100);
    return this.map(point).map(([command, ...values]) => command + values.map(round).join(' ')).join(' ');
  }
}
