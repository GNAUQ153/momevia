import { readdirSync } from 'node:fs';
import path from 'node:path';

export function discoverUnitTests(directory) {
  const files = [];
  function collect(relativeDirectory) {
    for (const entry of readdirSync(path.join(directory, relativeDirectory), { withFileTypes: true })) {
      const relativePath = path.posix.join(relativeDirectory, entry.name);
      if (entry.isDirectory()) collect(relativePath);
      else if (entry.isFile() && entry.name.endsWith('.test.mjs')) files.push(relativePath);
    }
  }
  collect('');
  return files.sort();
}

export function databaseTestFiles(files) {
  return files.filter(file => /^mysql-.*\.test\.mjs$/.test(path.posix.basename(file)));
}

export function selectAuthTests(files, requiredNames) {
  const missing = [];
  const selected = new Set(files.filter(file => /^auth-.*\.test\.mjs$/.test(path.posix.basename(file))));
  for (const name of requiredNames) {
    const matches = files.filter(file => path.posix.basename(file) === name);
    if (matches.length > 1) throw new Error(`Ambiguous required Auth test suite ${name}: ${matches.join(', ')}`);
    if (matches.length === 0) missing.push(name);
    else selected.add(matches[0]);
  }
  if (missing.length) throw new Error(`Missing required Auth test suites: ${missing.join(', ')}`);
  return [...selected].sort();
}
