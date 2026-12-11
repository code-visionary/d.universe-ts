/**
 * Express webhook handler verifying d. Universe Standard Webhooks signatures.
 *
 * Mount with `express.raw({ type: 'application/json' })` so `req.body` is the exact
 * raw bytes signed by d. Universe (never run `express.json()` before verification!).
 */
import {
  DUniverse,
  type UniverseWebhookEvent,
  WebhookVerificationError,
} from '@code-visionary/d-universe-api';

export interface ExpressRawRequest {
  readonly body: Uint8Array | string;
  readonly headers: Readonly<Record<string, string | readonly string[] | undefined>>;
}

export interface ExpressLikeResponse {
  status(code: number): ExpressLikeResponse;
  json(payload: unknown): void;
}

export function createUniverseWebhookHandler(webhookSecret: string) {
  return async function handleUniverseWebhook(
    req: ExpressRawRequest,
    res: ExpressLikeResponse,
  ): Promise<void> {
    let event: UniverseWebhookEvent;
    try {
      event = await DUniverse.webhooks.verify(req.body, req.headers, webhookSecret);
    } catch (error: unknown) {
      if (error instanceof WebhookVerificationError) {
        res.status(401).json({ error: error.reason, message: error.message });
        return;
      }
      console.error('Unexpected error verifying d. Universe webhook:', error);
      res.status(500).json({ error: 'internal_error' });
      return;
    }

    switch (event.type) {
      case 'order.paid':
        console.log('Order paid:', event.data.order_id, event.data.total_cent_amount);
        break;
      case 'stock.low':
        console.log('Low stock alert:', event.data.variant_id, 'available=', event.data.available);
        break;
      case 'fulfillment.delivered':
        console.log('Delivered:', event.data.fulfillment_id, 'order=', event.data.order_id);
        break;
      case 'webhook.test':
        console.log('Webhook ping:', event.data.message);
        break;
      default:
        console.log('Received event:', event.type, event.resource_id);
        break;
    }

    res.status(200).json({ received: true, id: event.id });
  };
}
