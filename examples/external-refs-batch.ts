/**
 * Batch upsert & lookup of ERP External References in d. Universe.
 */
import { DUniverse } from '@code-visionary/d-universe-api';

export async function syncVariantExternalRefs(
  mappings: ReadonlyArray<{
    readonly erpSku: string;
    readonly variantId: string;
    readonly erpWarehouse: string;
  }>,
): Promise<void> {
  const client = new DUniverse({
    clientId: process.env.D_UNIVERSE_CLIENT_ID ?? '',
    clientSecret: process.env.D_UNIVERSE_CLIENT_SECRET ?? '',
    environment: 'staging',
    scopes: ['read:external_refs', 'write:external_refs'],
  });

  // Upsert up to 100 mappings atomically in one call.
  const upserted = await client.externalRefs.upsertBatch({
    items: mappings.map((item) => ({
      entity_type: 'variant',
      external_id: item.erpSku,
      internal_id: item.variantId,
      external_metadata: { warehouse: item.erpWarehouse },
    })),
  });
  console.log(`Upserted ${upserted.length} external references.`);

  // Reverse-lookup by internal d.App UUIDs.
  const resolved = await client.externalRefs.lookup({
    entity_type: 'variant',
    internal_ids: mappings.map((m) => m.variantId),
  });
  for (const ref of resolved) {
    console.log(`${ref.internal_id} <-> ${ref.external_id}`);
  }
}
