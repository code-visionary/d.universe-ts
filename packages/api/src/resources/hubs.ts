import type { PageIterable, RequestOptions } from '@code-visionary/d-universe-core';
import type { OpData, OpListItem, OpQuery } from '../types.js';
import { BaseResource } from './base.js';

/** Hub listing, details, and dashboard metrics endpoints (3 operations). */
export class HubsResource extends BaseResource {
  /** List hubs accessible to the integration (`ListAdminHubs`). */
  list(
    query?: OpQuery<'ListAdminHubs'>,
    options?: RequestOptions,
  ): PageIterable<OpListItem<'ListAdminHubs'>> {
    return this.paginate('/api/v1/hubs', query, options);
  }

  /** Retrieve a single hub by UUID (`GetAdminHub`). */
  get(id: string, options?: RequestOptions): Promise<OpData<'GetAdminHub'>> {
    return this.requestData({
      ...options,
      method: 'GET',
      path: `/api/v1/hubs/${this.encode(id)}`,
    });
  }

  /** Retrieve operational dashboard metrics for a hub (`GetAdminHubDashboard`). */
  getDashboard(
    id: string,
    query: OpQuery<'GetAdminHubDashboard'>,
    options?: RequestOptions,
  ): Promise<OpData<'GetAdminHubDashboard'>> {
    return this.requestData({
      ...options,
      method: 'GET',
      path: `/api/v1/hubs/${this.encode(id)}/dashboard`,
      query: this.query(query),
    });
  }
}
