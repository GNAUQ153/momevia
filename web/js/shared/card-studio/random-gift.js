export const GIFT_MODES = ['wheel', 'reel', 'shuffle'];
// Integer hundredths of a percent keep both the displayed total and the draw exact.
export const GIFT_TOTAL = 10000;

// Keep the original entries in saved documents. Existing drafts, including
// manually weighted duplicates, can be grouped without a data migration.
/**
 * @typedef {{id:string,name:string,weight:number,assetId?:string}} Prize
 * @typedef {Prize & {entries:Prize[], remainder?:number}} PrizeGroup
 * @param {Prize[]} prizes
 */
export function prizeGroups(prizes) {
  /** @type {Map<string, PrizeGroup>} */
  const groups = new Map();
  for (const prize of prizes) {
    const name = prize.name.normalize('NFC').trim().replace(/\s+/gu, ' ').toLocaleLowerCase('vi');
    const key = JSON.stringify([name, prize.assetId ?? null]);
    let group = groups.get(key);
    if (!group) {
      group = { ...prize, weight: 0, entries: [] };
      groups.set(key, group);
    }
    group.entries.push(prize);
    group.weight += prize.weight;
  }
  return [...groups.values()];
}

/** @param {PrizeGroup[]} groups */
function writeGroupWeights(groups) {
  for (const { weight, entries } of groups) {
    const share = Math.floor(weight / entries.length);
    entries.forEach((entry, index) => {
      entry.weight = share + Number(index < weight % entries.length);
    });
  }
}

/** @param {PrizeGroup[]} prizes @param {number} delta */
function distribute(prizes, delta) {
  let remaining = Math.abs(delta);
  const sign = Math.sign(delta);
  while (remaining && prizes.length) {
    const count = prizes.length;
    let rounds = Math.floor(remaining / count);
    if (rounds) {
      if (sign < 0) rounds = prizes.reduce((min, prize) => Math.min(min, prize.weight), rounds);
      for (const prize of prizes) prize.weight += sign * rounds;
      remaining -= rounds * count;
      if (sign < 0) prizes = prizes.filter((prize) => prize.weight > 0);
      continue;
    }

    // The peer total is a saved cursor: consecutive one-cent edits visit
    // successive peers, and reversing an edit follows the same slots back.
    const total = prizes.reduce((sum, prize) => sum + prize.weight, 0);
    const upperTotal = sign > 0 ? total + remaining : total;
    const start = (count - (upperTotal % count)) % count;
    for (let i = 0; i < remaining; i++) prizes[(start + i) % count].weight += sign;
    return;
  }
}

/** @param {Prize[]} prizes @param {string} id @param {string} name @param {string|null} [assetId] */
export function addPrize(prizes, id, name, assetId) {
  prizes.push({ id, name: name.trim(), weight: 0, ...(assetId ? { assetId } : {}) });
  const groups = prizeGroups(prizes);
  // Largest remainders are assigned to whole prizes before splitting their
  // weight between entries, so 3 out of 6 always displays exactly 50%.
  let assigned = 0;
  for (const group of groups) {
    const units = GIFT_TOTAL * group.entries.length;
    group.weight = Math.floor(units / prizes.length);
    group.remainder = units % prizes.length;
    assigned += group.weight;
  }
  const ranked = [...groups].sort((a, b) => (b.remainder ?? 0) - (a.remainder ?? 0));
  for (let index = 0; index < GIFT_TOTAL - assigned; index++) ranked[index].weight++;
  writeGroupWeights(groups);
}

/** @param {Prize[]} prizes @param {string} id */
export function removePrize(prizes, id) {
  const groups = prizeGroups(prizes);
  const removed = groups.find((group) => group.id === id);
  if (!removed) return;
  const entries = new Set(removed.entries);
  const remaining = groups.filter((group) => group !== removed);
  distribute(remaining, removed.weight);
  writeGroupWeights(remaining);
  prizes.splice(0, prizes.length, ...prizes.filter((prize) => !entries.has(prize)));
}

/** @param {Prize[]} prizes @param {string} id @param {number} weight */
export function setPrizeWeight(prizes, id, weight) {
  const groups = prizeGroups(prizes);
  const target = groups.find((prize) => prize.id === id);
  if (!target || groups.length < 2 || !Number.isInteger(weight) || weight < 0 || weight > GIFT_TOTAL) return;
  const delta = target.weight - weight;
  target.weight = weight;
  distribute(
    groups.filter((prize) => prize !== target && (delta > 0 || prize.weight > 0)),
    delta,
  );
  writeGroupWeights(groups);
}

/** @param {Prize[]} prizes */
export function drawPrize(prizes, random = Math.random) {
  let ticket = Math.floor(random() * GIFT_TOTAL);
  return prizes.find((prize) => {
    ticket -= prize.weight;
    return ticket < 0;
  });
}
