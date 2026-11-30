import assert from 'node:assert/strict';
import test from 'node:test';
import { clientBuildIdentity, previewAddress, refreshPreviewClient } from '../../web/js/features/catalog/preview-client-recovery.js';

function shell({ src = '/assets/app/app-A.js', build = 'first', css = '/assets/app/styles-A.css' } = {}) {
  return {
    querySelector: () => ({ getAttribute: () => src, dataset: { appBuild: build } }),
    getElementById: () => ({ dataset: { fullCss: css } }),
  };
}
function harness(served) {
  const calls = [];
  const values = new Map();
  let requested;
  const options = {
    current: 'https://cards.example:8443/template/love-letter?page=2#top',
    loaded: shell(),
    fetchShell: async (dest, options) => {
      requested = { dest, options };
      return { ok:true, text:async () => 'rendered shell' };
    },
    parseShell: () => served,
    useStorage: () => ({ getItem:key=>values.get(key), setItem:(key,value)=>values.set(key,value) }),
    replace: href => calls.push(href),
  };
  return { options, calls, requested: () => requested };
}

test('different built JS, revision or CSS identifies the freshly served application shell', () => {
  for(const next of [shell({ src:'/assets/app/app-B.js' }),shell({ build:'next' }),shell({ css:'/assets/app/styles-B.css' })])
    assert.notEqual(clientBuildIdentity(shell()),clientBuildIdentity(next));
});

test('preview URL preserves detail context and works across deployment origins', () => {
  assert.equal(previewAddress('love-letter','https://cards.example:8443/template/love-letter?page=2#top').href,
    'https://cards.example:8443/template/love-letter?page=2&preview=1');
  assert.equal(previewAddress('creator/7','https://another.example/explore?ignored=1').href,
    'https://another.example/template/creator%2F7?preview=1');
});

test('one automatic reload opens the selected template in the new build', async () => {
  const h=harness(shell({ css:'/assets/app/styles-next.css' }));
  assert.equal(await refreshPreviewClient('love-letter',undefined,h.options),true);
  assert.deepEqual(h.calls,['https://cards.example:8443/template/love-letter?page=2&preview=1']);
  assert.equal(h.requested().options.cache,'no-store');
  assert.equal(await refreshPreviewClient('love-letter',undefined,h.options),false);
  assert.equal(h.calls.length,1);
});

test('a current shell, failed probe or closed preview does not reload the page', async () => {
  const h=harness(shell());
  assert.equal(await refreshPreviewClient('love-letter',undefined,h.options),false);
  const controller=new AbortController();
  h.options.parseShell=()=>{controller.abort();return shell({build:'new'});};
  assert.equal(await refreshPreviewClient('love-letter',controller.signal,h.options),false);
  h.options.fetchShell=async()=>({ok:false});
  assert.equal(await refreshPreviewClient('love-letter',undefined,h.options),false);
  assert.equal(h.calls.length,0);
});
