const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const record = value => value && typeof value === 'object' && !Array.isArray(value);
const unique = values => [...new Set(values)];

// A single contiguous edit on each device can be combined when the spans
// do not intersect. Two inserts at the same caret require a choice.
function span(before, next) {
  let start = 0, end = before.length, tail = next.length;
  while (start < end && before[start] === next[start]) start++;
  while (end > start && tail > start && before[end - 1] === next[tail - 1]) { end--; tail--; }
  return { start, end, text: next.slice(start, tail) };
}

function mergeText(base, local, remote) {
  const chars = Array.from(base);
  const [a, b] = [local, remote].map(value => span(chars, Array.from(value))).sort((x, y) => x.start - y.start);
  if (a.end > b.start || a.start === b.start) return;
  return [...chars.slice(0, a.start), ...a.text, ...chars.slice(a.end, b.start), ...b.text, ...chars.slice(b.end)].join('');
}

// Resolve by stable identity, never by array index. A deletion against an
// edit and incompatible changes to stacking order must remain visible.
export function mergeDraft(base, local, remote, preference) {
  const conflicts = [];
  function choose(mine, theirs, path) {
    conflicts.push(path);
    return preference === 'remote' ? theirs : mine;
  }
  function merge(old, mine, theirs, path) {
    if (same(mine, old) || same(mine, theirs)) return theirs;
    if (same(theirs, old)) return mine;
    const versions = [old, mine, theirs];
    if (versions.every(record)) {
      const entries = [];
      for (const key of unique(versions.flatMap(Object.keys))) {
        const value = merge(...versions.map(item => Object.hasOwn(item, key) ? item[key] : undefined), [...path, key]);
        if (value !== undefined) entries.push([key, value]);
      }
      return Object.fromEntries(entries);
    }
    if (versions.every(Array.isArray)) {
      const key = path.at(-1) === 'assets' ? 'assetId' : 'id';
      const ids = versions.map(list => list.map(item => item?.[key]));
      if (ids.every(list => list.every(id => typeof id === 'string') && unique(list).length === list.length)) {
        const maps = versions.map(list => new Map(list.map(item => [item[key], item])));
        const items = new Map();
        for (const id of unique(ids.flat())) {
          const item = merge(...maps.map(map => map.get(id)), [...path, id]);
          if (item !== undefined) items.set(id, item);
        }
        const [initial, left, right] = ids.map(list => list.filter(id => items.has(id)));
        const common = new Set(initial.filter(id => maps[1].has(id) && maps[2].has(id)));
        const order = list => list.filter(id => common.has(id));
        const leftMoved = !same(order(left), order(initial));
        const rightMoved = !same(order(right), order(initial));
        let first = leftMoved ? left : right;
        if (leftMoved && rightMoved && !same(order(left), order(right))) first = choose(left, right, path);
        const second = first === left ? right : left;
        const result = [...first];
        for (const [i, id] of second.entries()) {
          if (result.includes(id)) continue;
          const next = second.slice(i + 1).find(other => result.includes(other));
          result.splice(next ? result.indexOf(next) : result.length, 0, id);
        }
        return result.map(id => items.get(id));
      }
    }
    if (versions.every(value => typeof value === 'string') &&
        ['title', 'text', 'value', 'message'].includes(path.at(-1))) {
      const combined = mergeText(old, mine, theirs);
      if (combined !== undefined) return combined;
    }
    return choose(mine, theirs, path);
  }
  return { value: merge(base, local, remote, []), conflicts };
}

export function applyChanges(base, operations) {
  const draft = structuredClone(base);
  for (const operation of operations) {
    const { path } = operation;
    if (!['title', 'document'].includes(path[0])) throw new Error('Invalid draft operation');
    let target = draft;
    for (const key of path.slice(0, -1)) {
      if (!Object.hasOwn(target, key)) throw new Error('Missing draft path');
      target = target[key];
    }
    const key = path.at(-1);
    if (Object.hasOwn(operation, 'value')) {
      Object.defineProperty(target, key, { value: operation.value, writable: true, enumerable: true, configurable: true });
    } else delete target[key];
  }
  return draft;
}
