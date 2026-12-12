import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { normalizeSemver, stampVersion } from './stamp-version.mjs';

describe('scripts/stamp-version.mjs', () => {
  describe('normalizeSemver', () => {
    it('accepts valid SemVer strings with or without leading v', () => {
      expect(normalizeSemver('v0.1.0')).toBe('0.1.0');
      expect(normalizeSemver('0.2.0')).toBe('0.2.0');
      expect(normalizeSemver('v1.2.3-rc.1')).toBe('1.2.3-rc.1');
      expect(normalizeSemver('1.2.3-beta.0+build.42')).toBe('1.2.3-beta.0+build.42');
    });

    it('rejects malformed, leading-zero, whitespace, or shell-injected versions', () => {
      const invalid = [
        '',
        'latest',
        'v1.2',
        '1.2.3.4',
        'v01.2.3',
        'vv1.0.0',
        ' v1.0.0',
        'v1.0.0\n',
        'v1.0.0; rm -rf /',
        "v1.0.0'; process.exit(1);//",
      ];
      for (const candidate of invalid) {
        expect(() => normalizeSemver(candidate)).toThrow(/Invalid SemVer version/);
      }
    });
  });

  describe('stampVersion', () => {
    it('stamps core/package.json, api/package.json, and core/src/version.ts preserving formatting', () => {
      const tempRoot = mkdtempSync(path.join(tmpdir(), 'd-universe-stamp-'));
      try {
        mkdirSync(path.join(tempRoot, 'packages/core/src'), { recursive: true });
        mkdirSync(path.join(tempRoot, 'packages/api'), { recursive: true });

        const corePkgOriginal = [
          '{',
          '  "name": "@code-visionary/d-universe-core",',
          '  "version": "0.1.0",',
          '  "files": ["dist", "README.md", "LICENSE"],',
          '  "dependencies": {}',
          '}',
          '',
        ].join('\n');

        const apiPkgOriginal = [
          '{',
          '  "name": "@code-visionary/d-universe-api",',
          '  "version": "0.1.0",',
          '  "dependencies": {',
          '    "@code-visionary/d-universe-core": "workspace:*"',
          '  }',
          '}',
          '',
        ].join('\n');

        const versionTsOriginal = [
          "export const SDK_VERSION = '0.1.0';",
          'export const DEFAULT_USER_AGENT = `code-visionary-d-universe-ts/${SDK_VERSION}`;',
          '',
        ].join('\n');

        writeFileSync(path.join(tempRoot, 'packages/core/package.json'), corePkgOriginal);
        writeFileSync(path.join(tempRoot, 'packages/api/package.json'), apiPkgOriginal);
        writeFileSync(path.join(tempRoot, 'packages/core/src/version.ts'), versionTsOriginal);

        const result = stampVersion('v0.2.3', tempRoot);
        expect(result).toEqual({
          version: '0.2.3',
          updatedFiles: [
            'packages/core/package.json',
            'packages/api/package.json',
            'packages/core/src/version.ts',
          ],
        });

        const corePkgAfter = readFileSync(
          path.join(tempRoot, 'packages/core/package.json'),
          'utf8',
        );
        expect(corePkgAfter).toBe(corePkgOriginal.replace('"0.1.0"', '"0.2.3"'));

        const apiPkgAfter = readFileSync(path.join(tempRoot, 'packages/api/package.json'), 'utf8');
        expect(apiPkgAfter).toBe(apiPkgOriginal.replace('"0.1.0"', '"0.2.3"'));
        expect(JSON.parse(apiPkgAfter).dependencies['@code-visionary/d-universe-core']).toBe(
          'workspace:*',
        );

        const versionTsAfter = readFileSync(
          path.join(tempRoot, 'packages/core/src/version.ts'),
          'utf8',
        );
        expect(versionTsAfter).toBe(versionTsOriginal.replace("'0.1.0'", "'0.2.3'"));
      } finally {
        rmSync(tempRoot, { recursive: true, force: true });
      }
    });

    it('throws when a target file is missing', () => {
      const tempRoot = mkdtempSync(path.join(tmpdir(), 'd-universe-stamp-missing-'));
      try {
        expect(() => stampVersion('v0.2.0', tempRoot)).toThrow();
      } finally {
        rmSync(tempRoot, { recursive: true, force: true });
      }
    });
  });
});
