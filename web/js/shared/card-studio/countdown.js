// Fixed offsets keep the same instant on the sender's and recipient's devices.
export const COUNTDOWN_OFFSETS = Object.freeze([
  '-12:00',
  '-11:00',
  '-10:00',
  '-09:30',
  '-09:00',
  '-08:00',
  '-07:00',
  '-06:00',
  '-05:00',
  '-04:00',
  '-03:30',
  '-03:00',
  '-02:00',
  '-01:00',
  '+00:00',
  '+01:00',
  '+02:00',
  '+03:00',
  '+03:30',
  '+04:00',
  '+04:30',
  '+05:00',
  '+05:30',
  '+05:45',
  '+06:00',
  '+06:30',
  '+07:00',
  '+08:00',
  '+08:45',
  '+09:00',
  '+09:30',
  '+10:00',
  '+10:30',
  '+11:00',
  '+12:00',
  '+12:45',
  '+13:00',
  '+13:45',
  '+14:00',
]);

/** @param {{dateTime: string, offset: string}} target */
export function countdownTarget({ dateTime, offset }) {
  if (
    !COUNTDOWN_OFFSETS.includes(offset) ||
    typeof dateTime !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(dateTime) ||
    dateTime.startsWith('0000')
  )
    return NaN;
  const local = new Date(dateTime + 'Z');
  if (!Number.isFinite(local.getTime()) || local.toISOString().slice(0, 16) !== dateTime) return NaN;
  return Date.parse(dateTime + offset);
}

export function createCountdown(now = Date.now()) {
  const dateTime = new Date(now + (7 * 24 + 7) * 3600000).toISOString().slice(0, 16);
  return { kind: 'countdown', dateTime, offset: '+07:00' };
}
