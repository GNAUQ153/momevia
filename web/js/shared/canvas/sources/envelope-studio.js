export const ENVELOPE_TEXT_LIMITS = Object.freeze({
  to: 60, from: 60, title: 120, message: 1000, event: 120, date: 10, time: 5,
  place: 300, schedule: 1000, invite: 1000, photoCaption: 240,
  birthdayKicker: 120, birthdayName: 56, birthdayTitle: 60,
  vinylHeading28: 120, photoHeading28: 120, videoHeading28: 120,
  vinylNote28: 1000, photoNote28: 1000, videoNote28: 1000,
  photoCaption28_1: 240, photoCaption28_2: 240, photoCaption28_3: 240,
  replyGreetingTitle: 120, replyInviteTitle: 120, replyIntro: 240, replyHint: 160, replyButton: 80,
});

const patterns = ['plain', 'pattern13', 'pattern15', 'pattern16', 'pattern17', 'pattern18'];
const liners = ['plain', 'gingham', 'stripe', 'dots', 'trellis', 'birthday'];
const paper = ['plain', 'fineframe', 'edgeprint', 'birthday'];
const materials = ['smooth', 'fine', 'kraft', 'washi'];

export const ENVELOPE_CHOICES = Object.freeze({
  collection25: ['birthday', 'cherry', 'blue', 'spring', 'timeless'],
  openEffect28: ['none', 'hearts', 'confetti', 'sparkles'],
  mode: ['greeting', 'invitation'],
  style: ['custom', 'birthday', 'blue', 'pastel', 'archive'],
  bg: [...patterns, 'dark'],
  liner: [...new Set([...patterns, ...liners])],
  paper: [...new Set([...patterns, ...paper])],
  env: [0, 1, 2, 3, 4, 5],
  seal: [0, 1, 2, 3, 4],
  material: materials,
  record: [19, 20, 21],
  cardMaterial: materials,
  vinylPattern: liners.slice(0, 4),
  photoLayout: [1, 2, 3],
  photoFrame: ['classic', 'soft', 'strip'],
  photoPattern: liners.slice(0, 4),
  videoFrame: ['camera', 'film', 'clean', 'minimal'],
  replyMaterial: materials,
  replyArt: paper,
});

export const ENVELOPE_TOGGLES = Object.freeze(['vinyl', 'photo', 'video', 'response', 'replyMatch', 'demo25']);
export const ENVELOPE_COLORS = Object.freeze(['customEnv', 'linerColor', 'cardColor', 'vinylColor', 'photoColor', 'videoColor', 'replyColor']);
export const ENVELOPE_ITEMS = Object.freeze(['card', 'vinyl', 'photo', 'video']);

export function envelopeDraftSettings(state) {
  const keys = [...Object.keys(ENVELOPE_TEXT_LIMITS), ...Object.keys(ENVELOPE_CHOICES), ...ENVELOPE_TOGGLES,
    ...ENVELOPE_COLORS, 'placements', 'scenes28'];
  return Object.fromEntries(keys.filter(key => state[key] !== undefined).map(key => [key, state[key]]));
}
