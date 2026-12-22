import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {clientOutputFiles,readClientOutputFiles,pruneClientOutput} from '../../../../scripts/build/client-output.mjs';
import { builtClientMatchesSource, clientSourceRevision, createClientSourcePreference } from '../../../../src/gateway/client-source.mjs';
const fixture=t=>{const root=fs.mkdtempSync(path.join(os.tmpdir(),'momevia-client-output-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));return fs.realpathSync(root);};
test('client output retention includes dynamic chunks, both stylesheets and compressed copies',()=>{
  const files=clientOutputFiles({outputs:{'web/assets/app/app-A.js':{},'web/assets/app/chunks/editor-B.js':{}}},'<link href="/assets/app/styles-C.css" data-catalog-css="/assets/app/catalog-D.css">');
  for(const name of ['app-A.js','app-A.js.br','chunks/editor-B.js','chunks/editor-B.js.br','styles-C.css','catalog-D.css','catalog-D.css.br','index.html'])assert(files.has(name),name);
  assert(!clientOutputFiles({outputs:{'web/assets/app/../../outside.js':{}}}).has('../../outside.js'));
});
test('client build freshness follows the Canvas reader contents even when the file timestamp is unchanged', t => {
  const root = fixture(t);
  for (const directory of ['js/shared/canvas', 'css', 'assets/locales', 'assets/app'])
    fs.mkdirSync(path.join(root, directory), { recursive: true });
  fs.writeFileSync(path.join(root, 'index.html'), '<script type="module" src="/js/app.js"></script>');
  const runtime = path.join(root, 'js/shared/canvas/schema.js');
  const built = path.join(root, 'assets/app/index.html');
  fs.writeFileSync(runtime, 'export const revision = 1;');
  assert.equal(builtClientMatchesSource(root), false);
  fs.writeFileSync(built, '<script type="module" src="/assets/app/app-OLD.js"></script>');
  assert.equal(builtClientMatchesSource(root), false);

  const build = () => fs.writeFileSync(built, `<!-- momevia-client-source: ${clientSourceRevision(root)} -->`);
  build();
  assert.equal(builtClientMatchesSource(root), true);
  const { atime, mtime } = fs.statSync(runtime);
  fs.writeFileSync(runtime, 'export const revision = 2;');
  fs.utimesSync(runtime, atime, mtime);
  assert.equal(builtClientMatchesSource(root), false);
  build();
  assert.equal(builtClientMatchesSource(root), true);
});
test('running dev picks a completed compatible build without restarting', t => {
  const root=fixture(t);
  for(const directory of ['js','css','assets/locales','assets/app'])fs.mkdirSync(path.join(root,directory),{recursive:true});
  fs.writeFileSync(path.join(root,'index.html'),'<script type="module" src="/js/app.js"></script>');
  const match=createClientSourcePreference(root), built=path.join(root,'assets/app/index.html');
  assert.equal(match(),true);
  fs.writeFileSync(built,`<!-- momevia-client-source: ${clientSourceRevision(root)} -->`);
  assert.equal(match(),false);
  assert.equal(match(),false);
  fs.writeFileSync(built,'<html>obsolete source marker</html>');
  assert.equal(match(),true);
});
test('pruning retains current and preceding client versions and removes only obsolete outputs',t=>{
  const root=fixture(t);fs.mkdirSync(path.join(root,'chunks'));
  for(const name of ['index.html','QRCODE_LICENSE.txt','new.js','previous.js','obsolete.js','chunks/obsolete.js.br'])fs.writeFileSync(path.join(root,name),'fixture');
  const removed=pruneClientOutput(root,clientOutputFiles({outputs:{'web/assets/app/new.js':{}}}),new Set(['previous.js']));
  assert.equal(removed,2);for(const name of ['index.html','QRCODE_LICENSE.txt','new.js','previous.js'])assert(fs.existsSync(path.join(root,name)));
});
test('missing or malformed previous metadata does not trigger deletion',t=>{
  const root=fixture(t);fs.writeFileSync(path.join(root,'old.js'),'preserve');
  assert.equal(readClientOutputFiles(root),null);assert.equal(pruneClientOutput(root,new Set(),null),0);
  for(const value of ['{invalid',JSON.stringify({outputs:[]}),JSON.stringify({outputs:'invalid'}),JSON.stringify({outputs:{'outside/other.js':{}}})]){
    fs.writeFileSync(path.join(root,'metafile.json'),value);assert.equal(readClientOutputFiles(root),null);
  }
  assert(fs.existsSync(path.join(root,'old.js')));
});
test('client cleanup does not follow linked directories or files', t => {
  const base = fixture(t);
  const root = path.join(base, 'output');
  const outside = path.join(base, 'outside');
  const linked = path.join(root, 'linked');
  fs.mkdirSync(root);
  fs.mkdirSync(outside);
  fs.writeFileSync(path.join(outside, 'sentinel.txt'), 'preserve');
  try {
    fs.symlinkSync(outside, linked, process.platform === 'win32' ? 'junction' : 'dir');
  } catch (error) {
    if (process.platform !== 'win32' || !['EPERM', 'EACCES'].includes(error.code)) throw error;
    t.skip('Windows denied permission to create a test junction');
    return;
  }
  fs.writeFileSync(path.join(root, 'obsolete.js'), 'remove');
  assert.equal(pruneClientOutput(root, new Set(), new Set()), 1);
  assert.equal(fs.readFileSync(path.join(outside, 'sentinel.txt'), 'utf8'), 'preserve');
  assert.throws(() => pruneClientOutput(linked, new Set(), new Set()), /real directory/);
});
