import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { generateOpenApiTypes, generateWebhooksSource } from './sync-openapi.mjs';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

describe('scripts/sync-openapi.mjs', () => {
  it('deterministically regenerates packages/core/src/webhooks/events.gen.ts matching disk', () => {
    const contract = JSON.parse(
      readFileSync(path.join(ROOT_DIR, 'spec/dapp-api-universe-webhooks.json'), 'utf8'),
    );
    const expected = readFileSync(
      path.join(ROOT_DIR, 'packages/core/src/webhooks/events.gen.ts'),
      'utf8',
    );
    const actual = generateWebhooksSource(contract);
    expect(actual).toBe(expected);
  });

  it('generates valid TypeScript OpenAPI types from spec/dapp-api-universe.yml via openapi-typescript', async () => {
    const generated = await generateOpenApiTypes(path.join(ROOT_DIR, 'spec/dapp-api-universe.yml'));
    expect(generated).toContain('export type paths =');
    expect(generated).toContain('"/oauth/token"');
    expect(generated).toContain('"/.well-known/jwks.json"');
    expect(generated).toContain('"/api/v1/orders"');
    expect(generated).toContain('"/api/v1/variants/{id}/stock/reconcile"');
    expect(generated).toContain('ReconcileAdminVariantStockRequest');
  });
});
