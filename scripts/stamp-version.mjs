#!/usr/bin/env node
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const SEMVER_PATTERN =
  /^v?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?(?:\+([0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*))?$/;

const TARGET_PACKAGE_JSONS = ['packages/core/package.json', 'packages/api/package.json'];
const CORE_VERSION_FILE = 'packages/core/src/version.ts';

/**
 * Validates a SemVer string (with optional leading `v`) and returns `X.Y.Z[...]`
 * without the leading `v`.
 *
 * @param {string} rawVersion
 * @returns {string}
 */
export function normalizeSemver(rawVersion) {
  if (typeof rawVersion !== 'string' || !SEMVER_PATTERN.test(rawVersion)) {
    throw new Error(
      `Invalid SemVer version "${String(rawVersion)}". Expected X.Y.Z or vX.Y.Z (e.g. v0.2.0).`,
    );
  }
  return rawVersion.startsWith('v') ? rawVersion.slice(1) : rawVersion;
}

/**
 * Updates the top-level `"version"` field of a package.json file while preserving
 * its existing formatting.
 *
 * @param {string} filePath
 * @param {string} version
 */
function updatePackageJsonVersion(filePath, version) {
  const original = readFileSync(filePath, 'utf8');
  const parsed = JSON.parse(original);
  if (typeof parsed.version !== 'string') {
    throw new Error(`Expected string "version" field in ${filePath}.`);
  }

  const versionLinePattern = /^( {2}"version": )"[^"]*"/m;
  if (!versionLinePattern.test(original)) {
    throw new Error(`Could not locate top-level "version" field in ${filePath}.`);
  }

  const updated = original.replace(versionLinePattern, `$1${JSON.stringify(version)}`);
  const reparsed = JSON.parse(updated);
  if (reparsed.version !== version) {
    throw new Error(`Failed to verify stamped version "${version}" in ${filePath}.`);
  }

  writeFileSync(filePath, updated, 'utf8');
}

/**
 * Updates `packages/core/src/version.ts` with the stamped SDK version.
 *
 * @param {string} filePath
 * @param {string} version
 */
function updateCoreVersionFile(filePath, version) {
  // Ensure the target file exists before overwriting.
  readFileSync(filePath, 'utf8');

  const content = [
    `export const SDK_VERSION = '${version}';`,
    'export const DEFAULT_USER_AGENT = `code-visionary-d-universe-ts/${SDK_VERSION}`;',
    '',
  ].join('\n');

  writeFileSync(filePath, content, 'utf8');
}

/**
 * Stamps `version` into `packages/core/package.json`, `packages/api/package.json`,
 * and `packages/core/src/version.ts`.
 *
 * @param {string} rawVersion
 * @param {string} [rootDir]
 * @returns {{ version: string, updatedFiles: string[] }}
 */
export function stampVersion(rawVersion, rootDir = ROOT_DIR) {
  const version = normalizeSemver(rawVersion);
  const updatedFiles = [];

  for (const relPath of TARGET_PACKAGE_JSONS) {
    const absPath = path.join(rootDir, relPath);
    updatePackageJsonVersion(absPath, version);
    updatedFiles.push(relPath);
  }

  const versionFileAbs = path.join(rootDir, CORE_VERSION_FILE);
  updateCoreVersionFile(versionFileAbs, version);
  updatedFiles.push(CORE_VERSION_FILE);

  return { version, updatedFiles };
}

const isDirectExecution =
  process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;

if (isDirectExecution) {
  const args = process.argv.slice(2);
  if (args.length !== 1) {
    console.error('Usage: node scripts/stamp-version.mjs <version>');
    console.error('Example: node scripts/stamp-version.mjs v0.2.0');
    process.exit(1);
  }

  try {
    const { version, updatedFiles } = stampVersion(args[0]);
    console.log(`Stamped version ${version} into ${updatedFiles.join(', ')}.`);
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  }
}
