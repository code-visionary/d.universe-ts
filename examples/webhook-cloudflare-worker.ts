/**
 * Cloudflare Worker verifying d. Universe Standard Webhooks using zero-dependency
 * `@code-visionary/d-universe-core/webhooks` (pure Web Crypto `crypto.subtle`).
 */
import { WebhookVerificationError, verifyWebhook } from '@code-visionary/d-universe-core/webhooks';

export interface WorkerEnv {
  readonly D_UNIVERSE_WEBHOOK_SECRET: string;
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    if (request.method !== 'POST') {
      return new Response('Method Not Allowed', { status: 405 });
    }

    const rawBody = new Uint8Array(await request.arrayBuffer());

    try {
      const event = await verifyWebhook(rawBody, request.headers, env.D_UNIVERSE_WEBHOOK_SECRET);

      switch (event.type) {
        case 'order.paid':
          console.log(`Paid order ${event.data.order_id} (${event.data.currency_code})`);
          break;
        case 'stock.updated':
          console.log(
            `Variant ${event.data.variant_id} stock updated -> available=${event.data.available}`,
          );
          break;
        default:
          console.log(`Handled ${event.type} (${event.id})`);
          break;
      }

      return Response.json({ ok: true, eventId: event.id }, { status: 200 });
    } catch (error: unknown) {
      if (error instanceof WebhookVerificationError) {
        return Response.json({ error: error.reason, message: error.message }, { status: 401 });
      }
      console.error('Unexpected error verifying d. Universe webhook:', error);
      return Response.json({ error: 'internal_error' }, { status: 500 });
    }
  },
};
