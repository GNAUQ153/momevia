export const cardTypes = ['invitation', 'greeting', 'unspecified'];
export const retention = 30 * 86400000;
const ratio = (numerator, denominator) => ({ numerator, denominator, rate: denominator ? numerator / denominator : null });
const unique = (rows, key = 'subject') => new Set(rows.map(row => row[key]));
const sizeWhere = (set, fn) => [...set].filter(fn).length;
const by = rows => new Map(rows.map(row => [row.subject, row]));
const pair = row => row.subject + ':' + row.session;
const actions = ['link_copied', 'share_opened', 'share_completed', 'image_downloaded'];

function overallVisitToEdit(visits, edits, trials) {
  const startedSessions = unique([...edits.values(), ...trials.values()], 'session');
  return ratio(sizeWhere(visits, id => startedSessions.has(id)), visits.size);
}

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
    const trials = by(of('trial_edited'));
    const edits = by(of('edit_started'));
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
      visits: visits.size, drafts: drafts.size, gifts: gifts.size, interactiveSessions: openedPairs.size,
      visitToEdit: kind
        ? { scope: 'overall_only', numerator: null, denominator: null, rate: null }
        : overallVisitToEdit(visits, edits, trials),
      trialToDraft: ratio(sizeWhere(new Set(trials.keys()), id => trialLinks.has(id)), trials.size),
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
