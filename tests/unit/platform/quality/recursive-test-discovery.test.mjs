import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { databaseTestFiles, discoverUnitTests, selectAuthTests } from '../../../../scripts/quality/test-files.mjs';

function fixture(t) {
  const parent = fs.realpathSync(os.tmpdir());
  const directory = fs.mkdtempSync(path.join(parent, 'momevia-test-discovery-'));
  t.after(() => {
    assert.equal(path.dirname(directory), parent);
    fs.rmSync(directory, { recursive: true, force: true });
  });
  return directory;
}

function writeFixture(directory, filename, contents = '') {
  const target = path.join(directory, filename);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, contents);
}

test('unit discovery walks nested directories and returns sorted relative test paths', t => {
  const directory = fixture(t);
  for (const file of ['z.test.mjs', 'auth/deep/auth-extra.test.mjs', 'mysql/nested/mysql-test.test.mjs',
    'auth/README.md', 'auth/fixture.test.js', 'folder.test.mjs/helper.mjs']) {
    writeFixture(directory, file);
  }
  assert.deepEqual(discoverUnitTests(directory), [
    'auth/deep/auth-extra.test.mjs', 'mysql/nested/mysql-test.test.mjs', 'z.test.mjs',
  ]);
});

test('Auth and database filters select by basename and enforce required Auth suites', () => {
  const files = [
    'auth-dir/other.test.mjs', 'auth-dir/sessions.test.mjs', 'database/mysql-client.test.mjs',
    'mysql-dir/other.test.mjs', 'nested/auth-provider.test.mjs', 'other.test.mjs',
  ];
  const required = ['sessions.test.mjs', 'mysql-client.test.mjs', 'auth-provider.test.mjs'];
  assert.deepEqual(databaseTestFiles(files), ['database/mysql-client.test.mjs']);
  assert.deepEqual(selectAuthTests(files, required), [
    'auth-dir/sessions.test.mjs', 'database/mysql-client.test.mjs', 'nested/auth-provider.test.mjs',
  ]);
  assert.throws(() => selectAuthTests(files, ['privacy.test.mjs']), /Missing required Auth test suites: privacy\.test\.mjs/);
  assert.throws(() => selectAuthTests([...files, 'second/sessions.test.mjs'], required),
    /Ambiguous required Auth test suite sessions\.test\.mjs/);
});

function runnerFixture(t) {
  const directory = fixture(t);
  const scripts = path.join(directory, 'scripts/quality');
  fs.mkdirSync(scripts, { recursive: true });
  fs.mkdirSync(path.join(directory, 'tests/unit'), { recursive: true });
  for (const name of ['run-unit-tests.mjs', 'test-files.mjs']) {
    fs.copyFileSync(new URL(`../../../../scripts/quality/${name}`, import.meta.url), path.join(scripts, name));
  }
  return directory;
}

function runFixture(directory, ...args) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) =>
    /^(PATH|SYSTEMROOT|WINDIR|TEMP|TMP|TMPDIR)$/i.test(name)));
  const result = spawnSync(process.execPath, [path.join(directory, 'scripts/quality/run-unit-tests.mjs'), ...args], {
    cwd: path.dirname(directory),
    encoding: 'utf8',
    env,
    timeout: 10_000,
    windowsHide: true,
  });
  if (result.error) throw result.error;
  return result;
}

test('unit and database wrappers run the selected nested suites', t => {
  const directory = runnerFixture(t);
  writeFixture(directory, 'tests/unit/nested/feature.test.mjs',
    'import test from "node:test"; test("ordinary nested fixture", () => {});');
  writeFixture(directory, 'tests/unit/database folders/mysql-probe.test.mjs',
    'import test from "node:test"; test("database nested fixture", () => {});');

  const full = runFixture(directory);
  assert.equal(full.status, 0, full.stderr);
  assert.match(full.stdout, /ordinary nested fixture/);
  assert.match(full.stdout, /database nested fixture/);

  const database = runFixture(directory, '--database');
  assert.equal(database.status, 0, database.stderr);
  assert.match(database.stdout, /database nested fixture/);
  assert.doesNotMatch(database.stdout, /ordinary nested fixture/);
});

test('unit and database wrappers reject empty selections and propagate test failures', t => {
  const directory = runnerFixture(t);
  const empty = runFixture(directory);
  assert.equal(empty.status, 1);
  assert.match(empty.stderr, /No unit test files found/);

  writeFixture(directory, 'tests/unit/nested/feature.test.mjs',
    'import test from "node:test"; test("failing nested fixture", () => { throw Error("failure marker"); });');
  const emptyDatabase = runFixture(directory, '--database');
  assert.equal(emptyDatabase.status, 1);
  assert.match(emptyDatabase.stderr, /No database unit test files found/);

  const failed = runFixture(directory);
  assert.equal(failed.status, 1);
  assert.match(failed.stdout, /failure marker/);
});
