'use strict';

const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const TARGETS = ['src', 'test', 'tools', 'scripts'];
const SKIP_DIRECTORIES = new Set(['node_modules', 'dist', 'work', 'resources']);

function collect(dir, files) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  entries.sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (SKIP_DIRECTORIES.has(entry.name)) continue;
      collect(fullPath, files);
    } else if (entry.isFile() && entry.name.endsWith('.js')) {
      files.push(fullPath);
    }
  }
}

function checkSyntax(file) {
  const source = fs.readFileSync(file, 'utf8');
  const isModule = /^\s*(?:import|export)\b/m.test(source);
  if (isModule) {
    return spawnSync(process.execPath, ['--input-type=module', '--check'], {
      input: source,
      encoding: 'utf8'
    });
  }
  return spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
}

const files = [];
for (const target of TARGETS) collect(path.join(ROOT, target), files);

if (files.length === 0) {
  console.log('No JavaScript files found.');
  process.exit(0);
}

let failures = 0;
for (const file of files) {
  const relative = path.relative(ROOT, file).split(path.sep).join('/');
  const result = checkSyntax(file);
  if (result.status === 0) {
    console.log(`ok   ${relative}`);
    continue;
  }
  failures += 1;
  console.log(`FAIL ${relative}`);
  const output = `${result.stderr || ''}${result.stdout || ''}`.trim();
  if (output) {
    for (const line of output.split(/\r?\n/)) console.log(`     ${line}`);
  }
}

console.log('');
console.log(`Syntax check: ${files.length - failures}/${files.length} file(s) passed.`);
process.exit(failures === 0 ? 0 : 1);