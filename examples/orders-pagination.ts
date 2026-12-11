/**
 * Lazy AsyncIterable auto-pagination over d. Universe orders.
 *
 * Run with:
 *   D_UNIVERSE_CLIENT_ID=... D_UNIVERSE_CLIENT_SECRET=... npx tsx examples/orders-pagination.ts
 */
import { DUniverse } from '@code-visionary/d-universe-api';

export async function acknowledgePendingPaidOrders(hubIds: readonly string[]): Promise<number> {
  const client = new DUniverse({
    clientId: process.env.D_UNIVERSE_CLIENT_ID ?? '',
    clientSecret: process.env.D_UNIVERSE_CLIENT_SECRET ?? '',
    environment: 'production',
    scopes: ['read:orders', 'update:orders'],
  });

  let acknowledgedCount = 0;

  // `client.orders.list(...)` returns a lazy PageIterable<AdminOrder>.
  // Pages are fetched on demand as you iterate; `break` stops fetching immediately.
  for await (const order of client.orders.list({
    hub_id: [...hubIds],
    status: ['completed'],
    sort_by: 'created_at',
    sort_direction: 'asc',
    limit: 50,
  })) {
    if (order.acknowledgement) {
      continue;
    }

    await client.orders.acknowledge(order.id);
    acknowledgedCount += 1;
    console.log(
      `Acknowledged order ${order.id} (total=${order.total_amount.cent_amount} ${order.total_amount.currency})`,
    );
  }

  return acknowledgedCount;
}
