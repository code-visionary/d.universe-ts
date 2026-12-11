import { writeFileSync } from 'node:fs';
import { defineConfig } from 'tsup';

export default defineConfig([
  {
    entry: ['src/**/*.ts'],
    format: ['esm'],
    bundle: false,
    dts: true,
    sourcemap: true,
    clean: true,
    target: 'es2022',
    outDir: 'dist/esm',
  },
  {
    entry: ['src/**/*.ts'],
    format: ['cjs'],
    bundle: false,
    dts: true,
    sourcemap: true,
    clean: false,
    target: 'es2022',
    outDir: 'dist/cjs',
    outExtension: () => ({ js: '.js' }),
    onSuccess: async () => {
      writeFileSync('dist/cjs/package.json', '{"type":"commonjs"}\n', 'utf8');
    },
  },
]);
