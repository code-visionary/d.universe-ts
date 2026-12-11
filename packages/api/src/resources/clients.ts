import type { PageIterable, RequestOptions } from '@code-visionary/d-universe-core';
import type { OpData, OpListItem, OpQuery } from '../types.js';
import { BaseResource } from './base.js';

/** Hub clients and customers endpoints (3 operations). */
export class ClientsResource extends BaseResource {
  /** List clients associated with a hub (`ListAdminHubClients`). */
  list(
    hubId: string,
    query?: OpQuery<'ListAdminHubClients'>,
    options?: RequestOptions,
  ): PageIterable<OpListItem<'ListAdminHubClients'>> {
    return this.paginate(`/api/v1/hubs/${this.encode(hubId)}/clients`, query, options);
  }

  /** Retrieve a single hub client relationship by user UUID (`GetAdminHubClient`). */
  get(
    hubId: string,
    userId: string,
    options?: RequestOptions,
  ): Promise<OpData<'GetAdminHubClient'>> {
    return this.requestData({
      ...options,
      method: 'GET',
      path: `/api/v1/hubs/${this.encode(hubId)}/clients/${this.encode(userId)}`,
    });
  }

  /** List customer summaries for a hub (`ListAdminHubCustomers`). */
  listCustomers(
    hubId: string,
    query?: OpQuery<'ListAdminHubCustomers'>,
    options?: RequestOptions,
  ): PageIterable<OpListItem<'ListAdminHubCustomers'>> {
    return this.paginate(`/api/v1/hubs/${this.encode(hubId)}/customers`, query, options);
  }
}
