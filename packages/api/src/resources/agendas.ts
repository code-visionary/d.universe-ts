import type { PageIterable, RequestOptions } from '@code-visionary/d-universe-core';
import type { OpData, OpJsonBody, OpListItem, OpQuery } from '../types.js';
import { BaseResource } from './base.js';

/** Service agendas and attendant commission endpoints (6 operations). */
export class AgendasResource extends BaseResource {
  /** Retrieve a single agenda by UUID (`GetAdminAgenda`). */
  get(id: string, options?: RequestOptions): Promise<OpData<'GetAdminAgenda'>> {
    return this.requestData({
      ...options,
      method: 'GET',
      path: `/api/v1/agendas/${this.encode(id)}`,
    });
  }

  /** Update an agenda's name, attendant, status, and services (`UpdateAdminAgenda`). */
  update(
    id: string,
    body: OpJsonBody<'UpdateAdminAgenda'>,
    options?: RequestOptions,
  ): Promise<OpData<'UpdateAdminAgenda'>> {
    return this.requestData({
      ...options,
      method: 'PUT',
      path: `/api/v1/agendas/${this.encode(id)}`,
      body,
    });
  }

  /** Replace an agenda's availability windows and availability exceptions (`ReplaceAdminAgendaAvailability`). */
  replaceAvailability(
    id: string,
    body: OpJsonBody<'ReplaceAdminAgendaAvailability'>,
    options?: RequestOptions,
  ): Promise<OpData<'ReplaceAdminAgendaAvailability'>> {
    return this.requestData({
      ...options,
      method: 'PUT',
      path: `/api/v1/agendas/${this.encode(id)}/availability`,
      body,
    });
  }

  /** Get the combined day agenda view for a hub (`GetAdminHubAgenda`). */
  getHubAgenda(
    hubId: string,
    query: OpQuery<'GetAdminHubAgenda'>,
    options?: RequestOptions,
  ): Promise<OpData<'GetAdminHubAgenda'>> {
    return this.requestData({
      ...options,
      method: 'GET',
      path: `/api/v1/hubs/${this.encode(hubId)}/agenda`,
      query: this.query(query),
    });
  }

  /** List agendas configured on a hub (`ListAdminHubAgendas`). */
  listHubAgendas(
    hubId: string,
    query?: OpQuery<'ListAdminHubAgendas'>,
    options?: RequestOptions,
  ): PageIterable<OpListItem<'ListAdminHubAgendas'>> {
    return this.paginate(`/api/v1/hubs/${this.encode(hubId)}/agendas`, query, options, ['status']);
  }

  /** Summarize attendant commissions over a date range (`SummarizeAdminAttendantCommissions`). */
  attendantCommissionsSummary(
    query: OpQuery<'SummarizeAdminAttendantCommissions'>,
    options?: RequestOptions,
  ): Promise<OpData<'SummarizeAdminAttendantCommissions'>> {
    return this.requestData({
      ...options,
      method: 'GET',
      path: '/api/v1/attendant-commissions/summary',
      query: this.query(query),
    });
  }
}
