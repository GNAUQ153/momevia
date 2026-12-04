import test from 'node:test';
import assert from 'node:assert/strict';
import { renderOccasions } from '../../web/js/features/marketing/occasions.js';

test('homepage occasion previews show eight card faces split evenly on each side', () => {
  const html = renderOccasions();
  const items = html.match(/<li class="landing-occasions__item[^]*?<\/li>/g) ?? [];

  assert.equal(items.length, 6);
  for (const item of items) {
    assert.equal((item.match(/class="landing-occasion-card landing-occasion-card--/g) ?? []).length, 8);
    assert.equal((item.match(/class="landing-occasion__side"/g) ?? []).length, 2);
    const groups = item.split('class="landing-occasion__side"').slice(1);
    assert.deepEqual(groups.map(group => (group.match(/class="landing-occasion-card landing-occasion-card--/g) ?? []).length), [4, 4]);
    assert.doesNotMatch(item, /<img\b/);
  }
});
