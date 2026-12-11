import type { PageIterable, RequestOptions } from '@code-visionary/d-universe-core';
import type { OpData, OpJsonBody, OpListItem, OpQuery } from '../types.js';
import { BaseResource } from './base.js';

/** Stock balance, movement history, and idempotent stock reconciliation endpoints (6 operations). */
export class StockResource extends BaseResource {
  /** List tracked variants at or below the hub low-stock threshold (`ListAdminHubLowStock`). */
  listLowStock(
    hubId: string,
    query?: OpQuery<'ListAdminHubLowStock'>,
    options?: RequestOptions,
  ): PageIterable<OpListItem<'ListAdminHubLowStock'>> {
    return this.paginate(`/api/v1/hubs/${this.encode(hubId)}/low-stock`, query, options);
  }

  /** List current stock balances for every tracked variant of a unit (`ListAdminUnitStock`). */
  listUnitStock(
    unitId: string,
    options?: RequestOptions,
  ): Promise<OpListItem<'ListAdminUnitStock'>[]> {
    return this.requestList({
      ...options,
      method: 'GET',
      path: `/api/v1/units/${this.encode(unitId)}/stock`,
    });
  }

  /** List stock movement history for a unit (`ListAdminUnitStockMovements`). */
  listMovements(
    unitId: string,
    query?: OpQuery<'ListAdminUnitStockMovements'>,
    options?: RequestOptions,
  ): PageIterable<OpListItem<'ListAdminUnitStockMovements'>> {
    return this.paginate(`/api/v1/units/${this.encode(unitId)}/stock/movements`, query, options);
  }

  /**
   * Apply a relative stock delta adjustment to a variant (`AdjustAdminVariantStock`).
   * Automatically marks the request retry-safe when `body.idempotency_key` is present.
   */
  adjust(
    variantId: string,
    body: OpJsonBody<'AdjustAdminVariantStock'>,
    options?: RequestOptions,
  ): Promise<OpData<'AdjustAdminVariantStock'>> {
    const hasIdempotencyKey =
      typeof body.idempotency_key === 'string' && body.idempotency_key.trim().length > 0;

    return this.requestData({
      ...options,
      method: 'POST',
      path: `/api/v1/variants/${this.encode(variantId)}/stock/adjust`,
      body,
      idempotent: options?.idempotent ?? hasIdempotencyKey,
    });
  }

  /**
   * Record newly received stock inventory for a variant (`ReceiveAdminVariantStock`).
   * Automatically marks the request retry-safe when `body.idempotency_key` is present.
   */
  receive(
    variantId: string,
    body: OpJsonBody<'ReceiveAdminVariantStock'>,
    options?: RequestOptions,
  ): Promise<OpData<'ReceiveAdminVariantStock'>> {
    const hasIdempotencyKey =
      typeof body.idempotency_key === 'string' && body.idempotency_key.trim().length > 0;

    return this.requestData({
      ...options,
      method: 'POST',
      path: `/api/v1/variants/${this.encode(variantId)}/stock/receive`,
      body,
      idempotent: options?.idempotent ?? hasIdempotencyKey,
    });
  }

  /**
   * Idempotently reconcile a variant's physical `on_hand` stock count (`ReconcileAdminVariantStock`).
   * Automatically marks the request retry-safe when `body.idempotency_key` is present.
   */
  reconcile(
    variantId: string,
    body: OpJsonBody<'ReconcileAdminVariantStock'>,
    options?: RequestOptions,
  ): Promise<OpData<'ReconcileAdminVariantStock'>> {
    const hasIdempotencyKey =
      typeof body.idempotency_key === 'string' && body.idempotency_key.trim().length > 0;

    return this.requestData({
      ...options,
      method: 'POST',
      path: `/api/v1/variants/${this.encode(variantId)}/stock/reconcile`,
      body,
      idempotent: options?.idempotent ?? hasIdempotencyKey,
    });
  }
}
