import { CARD_PAPER_POPUP, OPENING_EFFECTS, cardOpeningEffects, cardPages, pageViewCard } from './model.js';
import { packagingPreset } from './packaging.js';

// These bursts can originate inside any opened compartment without moving the card.
const PACKAGE_EFFECTS = Object.freeze(['none', 'confetti', 'sparkles', 'hearts']);

export function openingCardPage(design) {
  return design.mode === 'invitation' ? 'main' : design.items.card.pageId ?? cardPages(design)[0].id;
}

export function availableOpeningEffects(design, textOf = element => element.props.text) {
  if (packagingPreset(design.envelope.packaging)) return PACKAGE_EFFECTS;
  if (!design.items.card.enabled) return OPENING_EFFECTS.filter(kind => kind !== CARD_PAPER_POPUP && kind !== 'ink-reveal');
  const card = pageViewCard(design, openingCardPage(design));
  const hasText = card.elements.some(element => element.type === 'text' && !element.hidden && textOf(element)?.trim());
  return hasText ? OPENING_EFFECTS : OPENING_EFFECTS.filter(kind => kind !== 'ink-reveal');
}

export function effectiveOpeningEffect(design, textOf) {
  const [selected] = cardOpeningEffects(design);
  return selected && availableOpeningEffects(design, textOf).includes(selected) ? selected : 'none';
}
