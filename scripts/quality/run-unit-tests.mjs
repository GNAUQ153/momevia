import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { databaseTestFiles, discoverUnitTests } from './test-files.mjs';

const args = process.argv.slice(2);
const database = args[0] === '--database';
if (args.length > 1 || (args.length === 1 && !database)) {
  throw new Error('Usage: node scripts/quality/run-unit-tests.mjs [--database]');
}

const root = fileURLToPath(new URL('../../', import.meta.url));
const unitDirectory = 'tests/unit';
const files = discoverUnitTests(path.join(root, unitDirectory));
const selected = database ? databaseTestFiles(files) : files;
if (selected.length === 0) {
  throw new Error(`No ${database ? 'database ' : ''}unit test files found under ${unitDirectory}`);
}

const result = spawnSync(process.execPath, ['--test', ...selected.map(file => `${unitDirectory}/${file}`)], {
  cwd: root,
  stdio: 'inherit',
});
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
