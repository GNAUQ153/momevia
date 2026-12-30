import {test} from 'node:test';
import assert from 'node:assert/strict';
import {runtimeStatus,localReport,setupMenu} from '../scripts/local.mjs';
import {mkdtempSync, readdirSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

test('S04 · chọn thử mở đúng mô phỏng, không đọc phiếu hoặc hỏi thêm',async()=>{
  const lines=[],run=[];
  await setupMenu({ask:async()=> '1',log:v=>lines.push(v),demoRun:args=>run.push(args)});
  assert.deepEqual(run,[['--interactive']]);
  assert.match(lines.join(' '),/Thử trên máy/);
  assert.doesNotMatch(lines.join(' '),/\.json/);
});

test('S06–S09 · sai runtime hoặc thiếu gói vẫn xem được kế hoạch, thoát và kiểm tệp',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'momevia-runtime-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  writeFileSync(join(dir,'package.json'),JSON.stringify({version:'0',dependencies:{missing:'1'}}));
  const runtime=runtimeStatus(dir,'22.12.0');
  assert.equal(runtime.supported,false);
  assert.equal(runtime.demoReady,false);
  const report=await localReport(dir);
  assert.ok(report.some(v=>v.code==='jsonc'&&v.level==='lỗi'));
  assert.ok(report.every(v=>v.code&&v.level&&v.reason&&v.at&&v.owner&&v.next));
  const log=[];
  for(const value of ['0',null,'/cancel','1','4','5']){
    await setupMenu({directory:dir,runtime,ask:async()=>value,log:v=>log.push(v),demoRun:assert.fail});
  }
  assert.match(log.join('\n'),/missing@1/);
  assert.match(log.join('\n'),/Kế hoạch cập nhật/);
  assert.deepEqual(readdirSync(dir),['package.json']);
});
