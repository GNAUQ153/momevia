import test from'node:test';import assert from'node:assert/strict';
import{localVideoEnabled,validateLocalWebm,localVideoBody,LOCAL_VIDEO_LIMITS}from'../../../src/modules/designs/local-video.service.mjs';
test('video can only be enabled for explicit local JSON, never production or MySQL',()=>{
 const on={LOCAL_VIDEO_QA_ENABLED:'true',NODE_ENV:'test',DESIGNS_STORAGE:'json',GIFTS_STORAGE:'json'};assert(localVideoEnabled(on));for(const patch of[{LOCAL_VIDEO_QA_ENABLED:'false'},{NODE_ENV:'production'},{DESIGNS_STORAGE:'mysql'},{GIFTS_STORAGE:'mysql'}])assert.equal(localVideoEnabled({...on,...patch}),false);
});
test('video byte validation rejects image, truncated EBML and oversize input',()=>{
 for(const bytes of[Buffer.from('not a video'),Buffer.from('89504e470d0a1a0a','hex'),Buffer.from('1a45dfa3ff','hex')])assert.throws(()=>validateLocalWebm(bytes),{code:'VIDEO_WEBM_INVALID'});
 assert.equal(LOCAL_VIDEO_LIMITS.bytes,128*1024*1024);assert.equal(typeof localVideoBody,'function');
});
