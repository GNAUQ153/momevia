export const cardTypes = ['invitation', 'greeting', 'unspecified'];
export const retention = 30 * 86400000;
const ratio = (numerator, denominator) => ({ numerator, denominator, rate: denominator ? numerator / denominator : null });
const unique = (rows, key = 'subject') => new Set(rows.map(row => row[key]));
const sizeWhere = (set, fn) => [...set].filter(fn).length;
const by = rows => new Map(rows.map(row => [row.subject, row]));
const pair = row => row.subject + ':' + row.session;
const actions = ['link_copied', 'share_opened', 'share_completed', 'image_downloaded'];

export function reportWindow(from, to, now) {
  const end = to == null ? now : parseUtc(to);
  const start = from == null ? now - retention : parseUtc(from);
  if (!(start < end && start >= now - retention && end <= now)) throw new RangeError('Invalid UTC window');
  return { from: new Date(start).toISOString(), to: new Date(end).toISOString() };
}

function parseUtc(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z$/.test(value)) return NaN;
  const ms = Date.parse(value);
  if (!Number.isFinite(ms) || new Date(ms).toISOString() !== value.replace(/(?<=\d{2}:\d{2}:\d{2})Z$/, '.000Z')) return NaN;
  return ms;
}

// Cohorts enter within [from,to); follow-up evidence ends at the same exclusive boundary.
export function journeyReport(records, window) {
  const rows = records.filter(row => row.at >= window.from && row.at < window.to);
  function aggregate(kind) {
    const selected = kind ? rows.filter(row => row.card === kind) : rows;
    const of = type => selected.filter(row => row.type === type);
    const visits = unique(of('visit'));
    const drafts = by(of('draft_created'));
    const trialRows = of('trial_edited');
    const editRows = of('edit_started');
    const trials = unique(trialRows);
    const edits = unique(editRows);
    const editingSessions = unique([...trialRows, ...editRows], 'session');
    const saved = unique(of('draft_saved'));
    const ready = unique(of('draft_completed'));
    const gifts = by(of('gift_published'));
    const firstPublication = new Map();
    for (const gift of gifts.values()) {
      if (gift.related && (!firstPublication.has(gift.related) || firstPublication.get(gift.related) > gift.at))
        firstPublication.set(gift.related, gift.at);
    }
    const openRows = of('interactive_open');
    const opened = unique(openRows);
    const openedPairs = new Set(openRows.map(pair));
    const openedAt = new Map(openRows.map(row => [pair(row), row.at]));
    const responses = selected.filter(row => ['reply_sent','rsvp_sent'].includes(row.type) && openedAt.get(pair(row)) <= row.at);
    const respondedPairs = new Set(responses.map(pair));
    const draftKeys = new Set(drafts.keys());
    const giftKeys = new Set(gifts.keys());
    const trialLinks = new Set([...drafts.values()].map(row => row.related).filter(Boolean));
    const editedDrafts = new Set([...drafts.values()].filter(row => edits.has(row.subject) || trials.has(row.related)).map(row => row.subject));
    const timings = [...drafts.values()].filter(row => firstPublication.has(row.subject))
      .map(row => Date.parse(firstPublication.get(row.subject)) - Date.parse(row.at))
      .filter(ms => ms >= 0).sort((a,b) => a-b);
    const middle = Math.floor(timings.length / 2);
    return {
      visits: visits.size, cardStarts: unique(of('card_started')).size,
      drafts: drafts.size, gifts: gifts.size, interactiveSessions: openedPairs.size,
      visitToEdit: kind
        ? { scope: 'overall_only', numerator: null, denominator: null, rate: null }
        : ratio(sizeWhere(visits, id => editingSessions.has(id)), visits.size),
      trialToDraft: ratio(sizeWhere(trials, id => trialLinks.has(id)), trials.size),
      draftToEdit: ratio(editedDrafts.size, drafts.size),
      draftToSave: ratio(sizeWhere(draftKeys, id => saved.has(id)), drafts.size),
      draftToComplete: ratio(sizeWhere(draftKeys, id => ready.has(id)), drafts.size),
      draftToPublished: ratio(timings.length, drafts.size),
      draftToLinkTime: { count: timings.length, medianMs: timings.length ? (timings[middle] + timings[Math.floor((timings.length-1)/2)]) / 2 : null },
      publishedToInteractiveOpen: ratio(sizeWhere(giftKeys, id => opened.has(id)), gifts.size),
      interactiveSessionToResponse: ratio(sizeWhere(openedPairs, id => respondedPairs.has(id)), openedPairs.size),
      ...Object.fromEntries(['reply_sent','rsvp_sent'].map(type => {
        const answered = new Set(responses.filter(row => row.type === type).map(pair));
        return [type, ratio(sizeWhere(openedPairs, id => answered.has(id)), openedPairs.size)];
      })),
      giftActions: Object.fromEntries(actions.map(type => {
        const touched = unique(of(type));
        return [type, ratio(sizeWhere(giftKeys, id => touched.has(id)), gifts.size)];
      })),
      verifiedSettlements: { sandbox: unique(of('paid_sandbox')).size, production: unique(of('paid_production')).size },
    };
  }
  return { ...window, overall: aggregate(), byCardType: Object.fromEntries(cardTypes.map(type => [type, aggregate(type)])) };
}

// Ngày theo giờ Việt Nam (UTC+7, không đổi giờ theo mùa) để số theo ngày khớp với cảm nhận của người xem.
const vnOffset = 7 * 3600000;
const vnDay = iso => new Date(Date.parse(iso) + vnOffset).toISOString().slice(0, 10);

/** Tổng hợp lượt truy cập website: số người (mã khách khác nhau), số lượt, khách mới/quay lại, nguồn, thiết bị, theo ngày. */
export function trafficReport(records, window) {
  const rows = records.filter(row => row.at >= window.from && row.at < window.to);
  const visitors = unique(rows, 'visitor');
  // Khách mới: lần đầu vào web nằm trong kỳ (có lượt chưa từng thấy mã khách trên trình duyệt).
  const fresh = unique(rows.filter(row => !row.returning), 'visitor');
  const group = (key, rowsOf = rows) => {
    const groups = new Map();
    for (const row of rowsOf) {
      const name = row[key] ?? 'unknown';
      if (!groups.has(name)) groups.set(name, { key: name, visitors: new Set(), visits: 0 });
      const entry = groups.get(name);
      entry.visitors.add(row.visitor);
      entry.visits++;
    }
    return [...groups.values()].map(entry => ({ key: entry.key, visitors: entry.visitors.size, visits: entry.visits }))
      .sort((a, b) => b.visitors - a.visitors || b.visits - a.visits || a.key.localeCompare(b.key));
  };
  const days = [];
  for (let day = vnDay(window.from), last = vnDay(new Date(Date.parse(window.to) - 1).toISOString()); day <= last;
    day = new Date(Date.parse(day + 'T00:00:00Z') + 86400000).toISOString().slice(0, 10)) days.push(day);
  const byDay = new Map(group('day', rows.map(row => ({ ...row, day: vnDay(row.at) }))).map(entry => [entry.key, entry]));
  return {
    visitors: visitors.size, visits: rows.length, newVisitors: fresh.size, returningVisitors: visitors.size - fresh.size,
    sources: group('source'), otherSources: group('detail', rows.filter(row => row.source === 'other' && row.detail)).slice(0, 10),
    devices: group('device'), landings: group('landing'),
    // Người nhận mở thiệp được gửi: đến từ app nào (Zalo, Messenger…).
    giftSources: group('source', rows.filter(row => row.landing === 'gift')),
    giftVisitors: unique(rows.filter(row => row.landing === 'gift'), 'visitor').size,
    daily: days.map(day => ({ date: day, visitors: byDay.get(day)?.visitors ?? 0, visits: byDay.get(day)?.visits ?? 0 })),
  };
}
