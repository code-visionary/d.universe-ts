import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { WebhookVerificationError, type WebhookVerificationFailureReason } from '../src/errors.js';
import {
  type UniverseWebhookEvent,
  WEBHOOK_EVENT_CATALOG,
  WEBHOOK_EVENT_TYPES,
  isWebhookEventType,
  verifyWebhook,
} from '../src/webhooks/index.js';

interface ContractVector {
  readonly name: string;
  readonly description: string;
  readonly secret: string;
  readonly webhook_id: string;
  readonly timestamp: number;
  readonly now: number;
  readonly tolerance_seconds: number;
  readonly headers: Record<string, string>;
  readonly payload: string;
  readonly expected_valid: boolean;
  readonly expected_failure_reason: string | null;
}

interface ContractFile {
  readonly events: ReadonlyArray<{
    readonly type: string;
    readonly example_payload: Record<string, unknown>;
  }>;
  readonly signing_test_vectors: readonly ContractVector[];
}

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const CONTRACT_PATH = path.join(ROOT_DIR, 'spec/dapp-api-universe-webhooks.json');
const CONTRACT: ContractFile = JSON.parse(readFileSync(CONTRACT_PATH, 'utf8'));

function mapContractFailureReason(reason: string): WebhookVerificationFailureReason {
  if (reason === 'signature_mismatch') {
    return 'invalid_signature';
  }
  return reason as WebhookVerificationFailureReason;
}

async function signStandardWebhook(
  rawBody: string | Uint8Array,
  secret: string,
  webhookId: string,
  timestamp: number,
): Promise<string> {
  const b64 = secret.replace(/^whsec_/, '');
  const binary = globalThis.atob(b64);
  const keyBytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    keyBytes[i] = binary.charCodeAt(i);
  }
  const key = await globalThis.crypto.subtle.importKey(
    'raw',
    keyBytes,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const encoder = new TextEncoder();
  const prefix = encoder.encode(`${webhookId}.${timestamp}.`);
  const bodyBytes = typeof rawBody === 'string' ? encoder.encode(rawBody) : rawBody;
  const payload = new Uint8Array(prefix.byteLength + bodyBytes.byteLength);
  payload.set(prefix, 0);
  payload.set(bodyBytes, prefix.byteLength);
  const sig = new Uint8Array(await globalThis.crypto.subtle.sign('HMAC', key, payload));
  let sigBin = '';
  for (const byte of sig) {
    sigBin += String.fromCharCode(byte);
  }
  return `v1,${globalThis.btoa(sigBin)}`;
}

describe('webhooks / Standard Webhooks contract vectors', () => {
  it('loads all 8 deterministic vectors from spec/dapp-api-universe-webhooks.json', () => {
    expect(CONTRACT.signing_test_vectors).toHaveLength(8);
  });

  for (const vector of CONTRACT.signing_test_vectors) {
    it(`vector: ${vector.name}`, async () => {
      if (vector.expected_valid) {
        const event = await verifyWebhook(vector.payload, vector.headers, vector.secret, {
          now: vector.now,
          toleranceSeconds: vector.tolerance_seconds,
        });
        expect(event.id).toBe(vector.webhook_id);
        expect(event.type).toBe('order.paid');
        if (event.type === 'order.paid') {
          expect(event.data.currency_code).toBe('BRL');
          expect(event.data.total_cent_amount).toBe(15000);
        }
      } else {
        const expectedReason = mapContractFailureReason(vector.expected_failure_reason!);
        await expect(
          verifyWebhook(vector.payload, vector.headers, vector.secret, {
            now: vector.now,
            toleranceSeconds: vector.tolerance_seconds,
          }),
        ).rejects.toSatisfy(
          (err: unknown) =>
            err instanceof WebhookVerificationError && err.reason === expectedReason,
        );
      }
    });
  }

  it('covers all 20 curated events in generated types, catalog, and round-trip verification', async () => {
    expect(CONTRACT.events).toHaveLength(20);
    expect(WEBHOOK_EVENT_TYPES).toHaveLength(20);

    const secret = 'whsec_ZGFwcC11bml2ZXJzZS10ZXN0LXNlY3JldC1rZXktMDE=';
    const timestamp = 1796990400;

    for (const contractEvent of CONTRACT.events) {
      expect(isWebhookEventType(contractEvent.type)).toBe(true);
      expect(
        WEBHOOK_EVENT_CATALOG[contractEvent.type as keyof typeof WEBHOOK_EVENT_CATALOG],
      ).toBeDefined();

      const rawBody = JSON.stringify(contractEvent.example_payload);
      const webhookId = String(contractEvent.example_payload.id);
      const signature = await signStandardWebhook(rawBody, secret, webhookId, timestamp);

      const verified: UniverseWebhookEvent = await verifyWebhook(
        rawBody,
        new Headers({
          'Webhook-Id': webhookId,
          'Webhook-Timestamp': String(timestamp),
          'Webhook-Signature': signature,
        }),
        secret,
        { now: timestamp },
      );

      expect(verified.type).toBe(contractEvent.type);
      expect(verified.id).toBe(webhookId);
    }
  });

  it('supports Uint8Array bodies with multi-byte UTF-8, case-insensitive headers, Date now, and skips unknown versions', async () => {
    const secret = 'whsec_ZGFwcC11bml2ZXJzZS10ZXN0LXNlY3JldC1rZXktMDE=';
    const timestamp = 1796990400;
    const payload = JSON.stringify({
      id: '01945000-0000-7000-8000-000000000099',
      type: 'unit.created',
      occurred_at: '2026-12-11T12:00:00Z',
      organization_id: '11111111-1111-4111-8111-111111111111',
      hub_id: '22222222-2222-4222-8222-222222222222',
      resource_type: 'unit',
      resource_id: '88888888-8888-4888-8888-888888888881',
      data: {
        unit_id: '88888888-8888-4888-8888-888888888881',
        hub_id: '22222222-2222-4222-8222-222222222222',
        name: 'Gás de Cozinha 13kg — São Paulo',
        kind: 'product',
        status: 'active',
      },
    });
    const rawBytes = new TextEncoder().encode(payload);
    const sig = await signStandardWebhook(
      rawBytes,
      secret,
      '01945000-0000-7000-8000-000000000099',
      timestamp,
    );

    const event = await verifyWebhook(
      rawBytes,
      {
        'WEBHOOK-ID': ['01945000-0000-7000-8000-000000000099'],
        'Webhook-Timestamp': String(timestamp),
        'webhook-signature': ['v2,ignored_future_sig', sig],
      },
      secret,
      { now: new Date((timestamp + 300) * 1000), toleranceSeconds: 300 },
    );

    expect(event.type).toBe('unit.created');
    if (event.type === 'unit.created') {
      expect(event.data.name).toBe('Gás de Cozinha 13kg — São Paulo');
    }
  });

  it('rejects missing headers, invalid timestamps, invalid secrets, and invalid JSON envelopes', async () => {
    const validSecret = 'whsec_ZGFwcC11bml2ZXJzZS10ZXN0LXNlY3JldC1rZXktMDE=';
    const timestamp = 1796990400;

    // Missing header
    await expect(
      verifyWebhook(
        '{}',
        { 'webhook-id': 'id1', 'webhook-timestamp': String(timestamp) },
        validSecret,
        {
          now: timestamp,
        },
      ),
    ).rejects.toSatisfy(
      (err: unknown) => err instanceof WebhookVerificationError && err.reason === 'missing_header',
    );

    // Invalid timestamp
    await expect(
      verifyWebhook(
        '{}',
        {
          'webhook-id': 'id1',
          'webhook-timestamp': '1796990400.5',
          'webhook-signature': 'v1,AAAA',
        },
        validSecret,
        { now: timestamp },
      ),
    ).rejects.toSatisfy(
      (err: unknown) =>
        err instanceof WebhookVerificationError && err.reason === 'invalid_timestamp',
    );

    // Invalid secret (bad base64)
    await expect(
      verifyWebhook(
        '{}',
        {
          'webhook-id': 'id1',
          'webhook-timestamp': String(timestamp),
          'webhook-signature': 'v1,AAAA',
        },
        'whsec_not-valid-base64!!!',
        { now: timestamp },
      ),
    ).rejects.toSatisfy(
      (err: unknown) => err instanceof WebhookVerificationError && err.reason === 'invalid_secret',
    );

    // Signed invalid JSON payload -> invalid_payload
    const badJson = '{not-json';
    const badJsonSig = await signStandardWebhook(badJson, validSecret, 'id1', timestamp);
    await expect(
      verifyWebhook(
        badJson,
        {
          'webhook-id': 'id1',
          'webhook-timestamp': String(timestamp),
          'webhook-signature': badJsonSig,
        },
        validSecret,
        { now: timestamp },
      ),
    ).rejects.toSatisfy(
      (err: unknown) => err instanceof WebhookVerificationError && err.reason === 'invalid_payload',
    );

    // Signed JSON missing required envelope fields -> invalid_payload
    const incompleteJson = JSON.stringify({ id: 'id1', type: 'order.paid' });
    const incompleteSig = await signStandardWebhook(incompleteJson, validSecret, 'id1', timestamp);
    await expect(
      verifyWebhook(
        incompleteJson,
        {
          'webhook-id': 'id1',
          'webhook-timestamp': String(timestamp),
          'webhook-signature': incompleteSig,
        },
        validSecret,
        { now: timestamp },
      ),
    ).rejects.toSatisfy(
      (err: unknown) => err instanceof WebhookVerificationError && err.reason === 'invalid_payload',
    );
  });
});
