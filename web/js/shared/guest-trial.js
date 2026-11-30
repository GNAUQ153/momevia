export const guestTrialTemplates = Object.freeze(['sunny-wishes', 'confetti']);
export const guestTrialLimits = Object.freeze({ recipientName: 60, senderName: 60, message: 1000 });

export function supportsGuestTrial(template) {
  return template?.systemOwned === true && !template.versionId &&
    template.price === 0 && guestTrialTemplates.includes(template.id);
}

export function validTrialText(bindings) {
  return bindings && typeof bindings === 'object' && !Array.isArray(bindings) &&
    Object.keys(bindings).length === Object.keys(guestTrialLimits).length &&
    Object.entries(guestTrialLimits).every(([key, max]) =>
      Object.hasOwn(bindings, key) && typeof bindings[key] === 'string' && bindings[key].length <= max);
}
