import { cardBackgroundEffect, cardOpeningEffects, pageViewCard } from './model.js';

function essential(type, token) {
  return (type === 'pattern' || type === 'effect') && token === 'none' ||
    type === 'font' && (token === 'serif' || token === 'italic');
}

export function managedResourceKey(type, token) {
  return essential(type, token) ? null : type + '-' + token;
}

export function resourceChoices(resources, type, options, locale) {
  if (!resources) return options;
  const columns = new Map(options.map(option => [option[0], option]));
  const available = resources.filter(entry => entry.resourceType === type && columns.has(entry.definition?.token));
  const fallback = options.filter(([token]) => essential(type, token));
  const untouched = available.every(entry => entry.revision === 1) &&
    options.every(([token]) => essential(type, token) || available.some(entry => entry.definition.token === token));
  if (untouched) return options;
  const curated = available.flatMap(({ definition, name }) => {
    const token = definition.token;
    if (essential(type, token)) return [];
    const [, label, ...rest] = columns.get(token);
    return [[token, name?.[locale] || label, ...rest]];
  });
  return [...fallback, ...curated];
}

export function cardResourceUses(design) {
  if (!design) return [];
  const refs = [];
  const add = (type, token, key) => {
    if (token) refs.push({ type, token, key, id: managedResourceKey(type, token) });
  };
  const addFonts = (props, id) => {
    add('font', props?.font, 'font:' + id);
    for (const [part, token] of Object.entries(props?.partFonts ?? {})) add('font', token, 'part:' + id + ':' + part);
  };
  const card = (page, id) => {
    add('pattern', page.pattern, 'pattern:' + id);
    for (const item of page.elements) {
      if (['text', 'utility', 'randomGift'].includes(item.type)) addFonts(item.props, item.id);
      if (item.type === 'image') add('frame', item.props.frame, 'frame:' + item.id);
    }
  };
  add('pattern', design.envelope.pattern, 'envelope');
  add('pattern', design.liner.pattern, 'liner');
  add('background', design.background.kind, 'background');
  add('effect', design.openEffect.kind, 'effect');
  for (const kind of design.openEffect.kinds ?? cardOpeningEffects(design)) add('effect', kind, 'opening:' + kind);
  for (const kind of cardBackgroundEffect(design).kinds) add('effect', kind, 'ambient:' + kind);
  add('frame', design.items.photo?.frame, 'photoFrame');
  add('font', design.items.countdown?.font, 'countdownFont');
  addFonts(design.replyCard, 'replyCard');
  add('music', design.items.record?.trackId, 'record');
  add('music', design.music?.trackId, 'backgroundMusic');
  card(design.card, 'main');
  for (const page of design.pages ?? []) if (page.card) card(pageViewCard(design, page.id), page.id);
  if (design.items.paper) card(design.items.paper.card, 'paper');
  for (const block of design.details?.blocks ?? []) if (!block.assetId) add('music', block.trackId, 'music:' + block.id);
  return refs;
}
