import { text } from '../../core/i18n.js';
import { canonicalText } from '../../shared/locale.js';
import { privacySupportTopic, withdrawalTopic } from '../../shared/privacy-requests.js';

export const supportTopics = ['account', 'gifts', 'catalog', 'payment', 'privacy', 'copyright', 'bug', 'other'];
export const topicKey = id => `support.topic.${id}`;
export const topicForRequest = id => {
  if (id === 'privacy') return privacySupportTopic;
  return [...supportTopics, 'report'].includes(id) ? canonicalText(topicKey(id)) : id;
};
const legacyTopics = {
  'Hướng dẫn sử dụng': 'support.topic.legacyGuide',
  'Yêu cầu khác': 'support.topic.legacyOther',
  'Báo cáo thiệp': 'support.topic.legacyCardReport',
};

export function storedTopicText(value) {
  if (value === withdrawalTopic) return text('privacyCenter.withdrawalTopic');
  if (Object.hasOwn(legacyTopics, value)) return text(legacyTopics[value]);
  const id = [...supportTopics, 'report'].find(topic => topicForRequest(topic) === value);
  return id ? text(topicKey(id)) : undefined;
}
