#!/usr/bin/env node
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const packagesDir = path.join(rootDir, 'packages');

function collectTargets(node, targets) {
  if (typeof node === 'string') {
    targets.push(node);
  } else if (node && typeof node === 'object') {
    for (const value of Object.values(node)) {
      collectTargets(value, targets);
    }
  }
}

const errors = [];
const packageDirs = readdirSync(packagesDir, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name);

for (const dirName of packageDirs) {
  const pkgDir = path.join(packagesDir, dirName);
  const pkgPath = path.join(pkgDir, 'package.json');
  if (!existsSync(pkgPath)) continue;

  const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
  const targets = [];
  for (const field of ['main', 'module', 'types']) {
    if (typeof pkg[field] === 'string') {
      targets.push(pkg[field]);
    }
  }
  collectTargets(pkg.exports, targets);

  for (const relTarget of new Set(targets)) {
    const absTarget = path.resolve(pkgDir, relTarget);
    if (!existsSync(absTarget)) {
      errors.push(`${pkg.name}: missing built export target "${relTarget}"`);
    }
  }
}

if (errors.length > 0) {
  for (const err of errors) {
    console.error(`ERROR: ${err}`);
  }
  process.exit(1);
}

console.log(`Built package exports check passed (${packageDirs.join(', ')}).`);
