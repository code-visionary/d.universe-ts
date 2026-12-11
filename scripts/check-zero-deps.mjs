#!/usr/bin/env node
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const packagesDir = path.join(rootDir, 'packages');

const errors = [];

if (existsSync(path.join(packagesDir, 'cli'))) {
  errors.push(
    'Forbidden package packages/cli detected: per ADR 0065 the official duniverse CLI lives exclusively in code-visionary/d.universe-rs.',
  );
}

const packageDirs = existsSync(packagesDir)
  ? readdirSync(packagesDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
  : [];

for (const dirName of packageDirs) {
  const pkgPath = path.join(packagesDir, dirName, 'package.json');
  if (!existsSync(pkgPath)) continue;

  const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
  const deps = pkg.dependencies ? Object.keys(pkg.dependencies) : [];
  const optionalDeps = pkg.optionalDependencies ? Object.keys(pkg.optionalDependencies) : [];

  if (pkg.name === '@code-visionary/d-universe-core') {
    if (deps.length > 0 || optionalDeps.length > 0) {
      errors.push(
        `@code-visionary/d-universe-core MUST have zero runtime dependencies (found dependencies=${JSON.stringify(deps)}, optionalDependencies=${JSON.stringify(optionalDeps)}).`,
      );
    }
  } else if (pkg.name === '@code-visionary/d-universe-api') {
    const forbidden = deps.filter((d) => d !== '@code-visionary/d-universe-core');
    if (forbidden.length > 0 || optionalDeps.length > 0) {
      errors.push(
        `@code-visionary/d-universe-api may depend ONLY on @code-visionary/d-universe-core (found forbidden=${JSON.stringify(forbidden)}, optionalDependencies=${JSON.stringify(optionalDeps)}).`,
      );
    }
    if (!deps.includes('@code-visionary/d-universe-core')) {
      errors.push(
        '@code-visionary/d-universe-api must declare @code-visionary/d-universe-core in dependencies.',
      );
    }
  }
}

if (errors.length > 0) {
  for (const err of errors) {
    console.error(`ERROR: ${err}`);
  }
  process.exit(1);
}

console.log(`Zero-third-party-runtime-dependency check passed (${packageDirs.join(', ')}).`);
