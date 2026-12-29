// Chạy lần lượt các test tự dựng server/fixture riêng, không nằm trong npm test hay bộ browser chính.
// Mỗi file chạy trong một tiến trình riêng, có giới hạn thời gian; lỗi một file không dừng các file sau.
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { standaloneTests } from './standalone-tests.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const limitMs = 10 * 60_000;

function run({ file, args = [] }) {
  return new Promise(resolve => {
    const started = Date.now();
    const child = spawn(process.execPath, [file, ...args], { cwd: root, stdio: 'inherit' });
    const timer = setTimeout(() => child.kill('SIGKILL'), limitMs);
    child.on('exit', (code, signal) => {
      clearTimeout(timer);
      resolve({ file, args, code, signal, seconds: Math.round((Date.now() - started) / 1000) });
    });
  });
}

const results = [];
for (const test of standaloneTests) {
  console.log(`\n=== ${[test.file, ...(test.args ?? [])].join(' ')}`);
  results.push(await run(test));
}
console.log('\nKết quả test độc lập:');
for (const { file, args, code, signal, seconds } of results) {
  const status = code === 0 ? 'PASS' : signal ? `TIMEOUT (${signal})` : `FAIL (${code})`;
  console.log(`${status.padEnd(16)} ${seconds}s  ${[file, ...args].join(' ')}`);
}
if (results.some(result => result.code !== 0)) process.exitCode = 1;
