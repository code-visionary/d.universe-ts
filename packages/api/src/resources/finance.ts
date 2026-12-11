import type { PageIterable, RequestOptions } from '@code-visionary/d-universe-core';
import type { OpData, OpListItem, OpQuery } from '../types.js';
import { BaseResource } from './base.js';

/** Hub finance summary and statement ledger endpoints (3 operations). */
export class FinanceResource extends BaseResource {
  /** Get a hub's current financial summary (`GetAdminHubFinance`). */
  get(hubId: string, options?: RequestOptions): Promise<OpData<'GetAdminHubFinance'>> {
    return this.requestData({
      ...options,
      method: 'GET',
      path: `/api/v1/hubs/${this.encode(hubId)}/finance`,
    });
  }

  /** List paginated financial statement lines for a hub (`ListAdminHubStatement`). */
  listStatement(
    hubId: string,
    query?: OpQuery<'ListAdminHubStatement'>,
    options?: RequestOptions,
  ): PageIterable<OpListItem<'ListAdminHubStatement'>> {
    return this.paginate(`/api/v1/hubs/${this.encode(hubId)}/finance/statement`, query, options);
  }

  /** Export a hub's financial statement as raw CSV text (`ExportAdminHubStatementCSV`). */
  exportStatementCsv(
    hubId: string,
    query?: OpQuery<'ExportAdminHubStatementCSV'>,
    options?: RequestOptions,
  ): Promise<string> {
    return this.transport.request<string>({
      ...options,
      method: 'GET',
      path: `/api/v1/hubs/${this.encode(hubId)}/finance/statement.csv`,
      query: this.query(query),
      responseType: 'text',
      headers: {
        Accept: 'text/csv',
        ...options?.headers,
      },
    });
  }
}
