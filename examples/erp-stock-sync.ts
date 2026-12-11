/**
 * Idempotent ERP -> d. Universe stock reconciliation example.
 *
 * Exported as `syncErpStock(snapshots)` so you can import it directly into a worker or cron job.
 */
import { ConflictError, DUniverse } from '@code-visionary/d-universe-api';

interface ErpStockSnapshot {
  readonly erpSku: string;
  readonly onHand: number;
  readonly syncRunId: string;
}

export async function syncErpStock(snapshots: readonly ErpStockSnapshot[]): Promise<void> {
  const client = new DUniverse({
    clientId: process.env.D_UNIVERSE_CLIENT_ID ?? '',
    clientSecret: process.env.D_UNIVERSE_CLIENT_SECRET ?? '',
    environment: 'staging',
    // External Refs endpoints are integration-scoped (no extra OAuth scope required);
    // `update:stock` covers `stock.reconcile`.
    scopes: ['update:stock'],
  });

  // 1. Resolve ERP SKUs -> d.App variant UUIDs in one batch lookup.
  const refs = await client.externalRefs.lookup({
    entity_type: 'variant',
    external_ids: snapshots.map((s) => s.erpSku),
  });

  const skuToVariantId = new Map(refs.map((ref) => [ref.external_id, ref.internal_id]));

  // 2. Reconcile physical on-hand stock idempotently.
  //    `client.stock.reconcile` automatically enables safe transient retries when
  //    `idempotency_key` is set.
  for (const snapshot of snapshots) {
    const variantId = skuToVariantId.get(snapshot.erpSku);
    if (!variantId) {
      console.warn(`Unmapped ERP SKU "${snapshot.erpSku}" — skipping.`);
      continue;
    }

    const idempotencyKey = `erp-stock:${snapshot.syncRunId}:${snapshot.erpSku}`;
    try {
      const balance = await client.stock.reconcile(variantId, {
        on_hand: snapshot.onHand,
        idempotency_key: idempotencyKey,
        note: `ERP sync run ${snapshot.syncRunId}`,
      });
      console.log(
        `Reconciled ${snapshot.erpSku} (${variantId}): on_hand=${balance.on_hand}, available=${balance.available}`,
      );
    } catch (error: unknown) {
      if (error instanceof ConflictError && error.key === 'STOCK_MOVEMENT_KEY_CONFLICT') {
        console.error(
          `Idempotency key conflict for ${snapshot.erpSku} (${idempotencyKey}) — check ERP run IDs.`,
        );
        continue;
      }
      throw error;
    }
  }
}
