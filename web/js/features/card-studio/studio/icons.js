import { svg } from '../render/paint.js';

// Icon nét mảnh 24 × 24 cho 12 nhóm công cụ của Studio (đồng bộ độ dày nét, bo góc tròn).
const PATHS = Object.freeze({
  templates: 'M4 4h7v7H4ZM13 4h7v7h-7ZM4 13h7v7H4ZM13 13h7v7h-7Z',
  details: 'M6 3h12v18H6ZM9 7h6M9 11h6M9 15h4',
  chevrons: 'M6 7l5 5-5 5M13 7l5 5-5 5',
  gift: 'M4 10h16v10H4ZM3 7h18v3H3ZM12 7v13M12 7c-2-4-6-3-5 0M12 7c2-4 6-3 5 0',
  'eye-off': 'M3 3l18 18M10.6 6.1A9.7 9.7 0 0 1 12 6c6 0 10 6 10 6a17 17 0 0 1-3.3 3.9M6.6 6.6C3.9 8.3 2 12 2 12s4 6 10 6a9.6 9.6 0 0 0 4.4-1M9.9 9.9a3 3 0 0 0 4.2 4.2',
  heart: 'M12 20S3 15 3 8.8a4.5 4.5 0 0 1 9-1 4.5 4.5 0 0 1 9 1C21 15 12 20 12 20Z',
  envelope: 'M3 7l9 6 9-6M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z',
  liner: 'M3 10l9-6 9 6v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1ZM3 10l9 6 9-6M7 8l2 2M11 6l2 2M15 8l2 2',
  content: 'M5 6V4h14v2M12 4v16M9 20h6',
  card: 'M6 3h12a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1ZM9 8h6M9 12h6M9 16h3',
  items: 'M4 8h13v12H4ZM7 5h13v12M10 2h13v12M7 12h7M7 15h5',
  sound: 'M12 12m-8 0a8 8 0 1 0 16 0a8 8 0 1 0-16 0M12 12m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0M12 4v2',
  photos: 'M4 6h12v12H4ZM8 3h12v12M4 15l4-4 3 3 2-2 3 3',
  video: 'M3 7h12v10H3ZM15 10l6-3v10l-6-3',
  stickers: 'M12 3a9 9 0 1 0 9 9h-6a3 3 0 0 1-3-3ZM12 3l9 9M9 10h.01M8.5 15c1.5 1.5 4 1.5 5.5 0',
  background: 'M3 3h18v18H3ZM3 9h18M3 15h18M9 3v18M15 3v18',
  effects: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8ZM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8Z',
  event: 'M4 6h16v14H4ZM4 10h16M8 3v5M16 3v5M8 14h3v3H8Z',
  reply: 'M4 5h16v11H9l-5 4ZM8 9h8M8 12h5',
  undo: 'M9 7L4 12l5 5M4 12h11a5 5 0 0 1 0 10h-2',
  save: 'M4 3h13l4 4v14H3V3ZM7 3v6h9V3M7 21v-8h10v8',
  redo: 'M15 7l5 5-5 5M20 12H9a5 5 0 0 0 0 10h2',
  back: 'M15 5l-7 7 7 7',
  play: 'M7 4l13 8-13 8Z',
  rotate: 'M20 12a8 8 0 1 1-2.3-5.6M20 4v5h-5',
  close: 'M6 6l12 12M18 6L6 18',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  alert: 'M10.3 4.6 2.7 18a1.5 1.5 0 0 0 1.3 2.2h16a1.5 1.5 0 0 0 1.3-2.2L13.7 4.6a2 2 0 0 0-3.4 0ZM12 9v4m0 3h.01',
  plus: 'M12 5v14M5 12h14',
  up: 'M12 19V5M6 11l6-6 6 6',
  down: 'M12 5v14M6 13l6 6 6-6',
  copy: 'M8 8h12v12H8ZM4 16V4h12',
  trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12ZM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z',
  lock: 'M6 11h12v9H6ZM8 11V8a4 4 0 0 1 8 0v3',
  send: 'M3 11l18-8-7 18-3-8-8-2ZM11 13L21 3',
  flip: 'M4 8h15m-4-4 4 4-4 4M20 16H5m4-4-4 4 4 4',
  collapse: 'M6 9l6 6 6-6',
  upload: 'M12 16V4M7 9l5-5 5 5M4 20h16',
  camera: 'M4 8h3l2-3h6l2 3h3v11H4ZM12 10.5a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z',
  map: 'M12 21s-6-5.6-6-11a6 6 0 0 1 12 0c0 5.4-6 11-6 11ZM12 7.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5Z',
  music: 'M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  grip: 'M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01',
  // Thanh định dạng chữ: bớt, căn lề, giãn chữ, giãn dòng.
  minus: 'M5 12h14',
  check: 'M5 12.5 9.5 17 19 7.5',
  question: 'M8.8 8a3.2 3.2 0 1 1 5.4 2.3c-1.5 1.1-2.2 1.7-2.2 3.2M12 18h.01',
  'align-left': 'M4 6h16M4 10h10M4 14h16M4 18h10',
  'align-center': 'M4 6h16M7 10h10M4 14h16M7 18h10',
  'align-right': 'M4 6h16M10 10h10M4 14h16M10 18h10',
  'letter-spacing': 'M7 4h10M12 4v9M4 18h16M4 18l2.5-2.5M4 18l2.5 2.5M20 18l-2.5-2.5M20 18l-2.5 2.5',
  'line-height': 'M11 6h9M11 12h9M11 18h9M6 4v16M3.5 6.5 6 4l2.5 2.5M3.5 17.5 6 20l2.5-2.5',
});

export function icon(name, size = 20) {
  const root = svg('svg', { viewBox: '0 0 24 24', width: size, height: size, fill: 'none', stroke: 'currentColor',
    'stroke-width': 1.7, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', focusable: 'false' });
  root.append(svg('path', { d: PATHS[name] ?? PATHS.card }));
  return root;
}
