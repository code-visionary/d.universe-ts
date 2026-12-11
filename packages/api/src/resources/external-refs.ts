import type { PageIterable, RequestOptions } from '@code-visionary/d-universe-core';
import type { OpJsonBody, OpListItem, OpQuery, operations } from '../types.js';
import { BaseResource } from './base.js';

export type ExternalRefEntityType =
  operations['DeleteCurrentIntegrationExternalRef']['parameters']['path']['entityType'];

/** Integration-scoped external reference mapping endpoints (4 operations). */
export class ExternalRefsResource extends BaseResource {
  /** List external references belonging to the current integration (`ListCurrentIntegrationExternalRefs`). */
  list(
    query?: OpQuery<'ListCurrentIntegrationExternalRefs'>,
    options?: RequestOptions,
  ): PageIterable<OpListItem<'ListCurrentIntegrationExternalRefs'>> {
    return this.paginate('/api/v1/integrations/current/external-refs', query, options);
  }

  /** Atomically upsert a batch of external references (`UpsertCurrentIntegrationExternalRefs`). */
  upsertBatch(
    body: OpJsonBody<'UpsertCurrentIntegrationExternalRefs'>,
    options?: RequestOptions,
  ): Promise<OpListItem<'UpsertCurrentIntegrationExternalRefs'>[]> {
    return this.requestList({
      ...options,
      method: 'PUT',
      path: '/api/v1/integrations/current/external-refs',
      body,
    });
  }

  /** Look up external references by internal entity IDs or external IDs (`LookupCurrentIntegrationExternalRefs`). */
  lookup(
    body: OpJsonBody<'LookupCurrentIntegrationExternalRefs'>,
    options?: RequestOptions,
  ): Promise<OpListItem<'LookupCurrentIntegrationExternalRefs'>[]> {
    return this.requestList({
      ...options,
      method: 'POST',
      path: '/api/v1/integrations/current/external-refs/lookup',
      body,
    });
  }

  /** Delete a single external reference mapping (`DeleteCurrentIntegrationExternalRef`). */
  delete(
    entityType: ExternalRefEntityType,
    externalId: string,
    options?: RequestOptions,
  ): Promise<void> {
    return this.requestVoid({
      ...options,
      method: 'DELETE',
      path: `/api/v1/integrations/current/external-refs/${this.encode(entityType)}/${this.encode(externalId)}`,
      responseType: 'void',
    });
  }
}
