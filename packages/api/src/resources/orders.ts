import type { PageIterable, RequestOptions } from '@code-visionary/d-universe-core';
import type { OpData, OpJsonBody, OpListItem, OpQuery } from '../types.js';
import { BaseResource } from './base.js';

/** Orders and sales representative commission endpoints (6 operations). */
export class OrdersResource extends BaseResource {
  /** List orders with filtering, sorting, search, and lazy auto-pagination (`ListAdminOrders`). */
  list(
    query?: OpQuery<'ListAdminOrders'>,
    options?: RequestOptions,
  ): PageIterable<OpListItem<'ListAdminOrders'>> {
    return this.paginate('/api/v1/orders', query, options);
  }

  /** Retrieve a single order by UUID (`GetAdminOrder`). */
  get(
    id: string,
    query?: OpQuery<'GetAdminOrder'>,
    options?: RequestOptions,
  ): Promise<OpData<'GetAdminOrder'>> {
    return this.requestData({
      ...options,
      method: 'GET',
      path: `/api/v1/orders/${this.encode(id)}`,
      query: this.query(query, ['include']),
    });
  }

  /** Acknowledge a paid order (`AcknowledgeAdminOrder`). */
  acknowledge(id: string, options?: RequestOptions): Promise<OpData<'AcknowledgeAdminOrder'>> {
    return this.requestData({
      ...options,
      method: 'POST',
      path: `/api/v1/orders/${this.encode(id)}/acknowledgement`,
    });
  }

  /** Update line-item picking state on an order (`UpdateAdminOrderPicking`). */
  updatePicking(
    id: string,
    lineItemId: string,
    body: OpJsonBody<'UpdateAdminOrderPicking'>,
    options?: RequestOptions,
  ): Promise<OpData<'UpdateAdminOrderPicking'>> {
    return this.requestData({
      ...options,
      method: 'PUT',
      path: `/api/v1/orders/${this.encode(id)}/line-items/${this.encode(lineItemId)}/picking`,
      body,
    });
  }

  /** Update an order's lifecycle status (`UpdateAdminOrderStatus`). */
  updateStatus(
    id: string,
    body: OpJsonBody<'UpdateAdminOrderStatus'>,
    options?: RequestOptions,
  ): Promise<OpData<'UpdateAdminOrderStatus'>> {
    return this.requestData({
      ...options,
      method: 'PUT',
      path: `/api/v1/orders/${this.encode(id)}/status`,
      body,
    });
  }

  /** Summarize sales representative commissions for a date window (`SummarizeAdminSalesRepCommissions`). */
  salesRepCommissionsSummary(
    query: OpQuery<'SummarizeAdminSalesRepCommissions'>,
    options?: RequestOptions,
  ): Promise<OpData<'SummarizeAdminSalesRepCommissions'>> {
    return this.requestData({
      ...options,
      method: 'GET',
      path: '/api/v1/sales-rep-commissions/summary',
      query: this.query(query),
    });
  }
}
