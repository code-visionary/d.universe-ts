import type { PageIterable, RequestOptions } from '@code-visionary/d-universe-core';
import type { OpData, OpJsonBody, OpListItem, OpQuery } from '../types.js';
import { BaseResource } from './base.js';

/** Hub operational settings, availability, fulfillment methods, and work-area endpoints (17 operations). */
export class SettingsResource extends BaseResource {
  /** List availability exceptions across hubs (`ListAdminHubSettingsExceptions`). */
  listExceptions(
    query?: OpQuery<'ListAdminHubSettingsExceptions'>,
    options?: RequestOptions,
  ): PageIterable<OpListItem<'ListAdminHubSettingsExceptions'>> {
    return this.paginate('/api/v1/settings/exceptions', query, options);
  }

  /** Get a single availability exception (`GetAdminHubSettingsException`). */
  getException(
    id: string,
    options?: RequestOptions,
  ): Promise<OpData<'GetAdminHubSettingsException'>> {
    return this.requestData({
      ...options,
      method: 'GET',
      path: `/api/v1/settings/exceptions/${this.encode(id)}`,
    });
  }

  /** Update a single availability exception (`UpdateAdminHubSettingsException`). */
  updateException(
    id: string,
    body: OpJsonBody<'UpdateAdminHubSettingsException'>,
    options?: RequestOptions,
  ): Promise<OpData<'UpdateAdminHubSettingsException'>> {
    return this.requestData({
      ...options,
      method: 'PUT',
      path: `/api/v1/settings/exceptions/${this.encode(id)}`,
      body,
    });
  }

  /** List hub fulfillment method configs (`ListAdminHubSettingsMethods`). */
  listMethods(
    query?: OpQuery<'ListAdminHubSettingsMethods'>,
    options?: RequestOptions,
  ): PageIterable<OpListItem<'ListAdminHubSettingsMethods'>> {
    return this.paginate('/api/v1/settings/methods', query, options);
  }

  /** Get a single hub fulfillment method config (`GetAdminHubSettingsMethod`). */
  getMethod(id: string, options?: RequestOptions): Promise<OpData<'GetAdminHubSettingsMethod'>> {
    return this.requestData({
      ...options,
      method: 'GET',
      path: `/api/v1/settings/methods/${this.encode(id)}`,
    });
  }

  /** Update a single hub fulfillment method config (`UpdateAdminHubSettingsMethod`). */
  updateMethod(
    id: string,
    body: OpJsonBody<'UpdateAdminHubSettingsMethod'>,
    options?: RequestOptions,
  ): Promise<OpData<'UpdateAdminHubSettingsMethod'>> {
    return this.requestData({
      ...options,
      method: 'PUT',
      path: `/api/v1/settings/methods/${this.encode(id)}`,
      body,
    });
  }

  /** List hub availability windows (`ListAdminHubSettingsWindows`). */
  listWindows(
    query?: OpQuery<'ListAdminHubSettingsWindows'>,
    options?: RequestOptions,
  ): PageIterable<OpListItem<'ListAdminHubSettingsWindows'>> {
    return this.paginate('/api/v1/settings/windows', query, options);
  }

  /** Get a single hub availability window (`GetAdminHubSettingsWindow`). */
  getWindow(id: string, options?: RequestOptions): Promise<OpData<'GetAdminHubSettingsWindow'>> {
    return this.requestData({
      ...options,
      method: 'GET',
      path: `/api/v1/settings/windows/${this.encode(id)}`,
    });
  }

  /** Update a single hub availability window (`UpdateAdminHubSettingsWindow`). */
  updateWindow(
    id: string,
    body: OpJsonBody<'UpdateAdminHubSettingsWindow'>,
    options?: RequestOptions,
  ): Promise<OpData<'UpdateAdminHubSettingsWindow'>> {
    return this.requestData({
      ...options,
      method: 'PUT',
      path: `/api/v1/settings/windows/${this.encode(id)}`,
      body,
    });
  }

  /** Get operational settings for a hub (`GetAdminHubSettings`). */
  get(
    hubId: string,
    query?: OpQuery<'GetAdminHubSettings'>,
    options?: RequestOptions,
  ): Promise<OpData<'GetAdminHubSettings'>> {
    return this.requestData({
      ...options,
      method: 'GET',
      path: `/api/v1/settings/${this.encode(hubId)}`,
      query: this.query(query, ['include']),
    });
  }

  /** Update operational settings for a hub (`UpdateAdminHubSettings`). */
  update(
    hubId: string,
    body: OpJsonBody<'UpdateAdminHubSettings'>,
    options?: RequestOptions,
  ): Promise<OpData<'UpdateAdminHubSettings'>> {
    return this.requestData({
      ...options,
      method: 'PUT',
      path: `/api/v1/settings/${this.encode(hubId)}`,
      body,
    });
  }

  /** Replace a hub's availability windows and availability exceptions (`ReplaceAdminHubAvailability`). */
  replaceAvailability(
    hubId: string,
    body: OpJsonBody<'ReplaceAdminHubAvailability'>,
    query?: OpQuery<'ReplaceAdminHubAvailability'>,
    options?: RequestOptions,
  ): Promise<OpData<'ReplaceAdminHubAvailability'>> {
    return this.requestData({
      ...options,
      method: 'PUT',
      path: `/api/v1/settings/${this.encode(hubId)}/availability`,
      query: this.query(query),
      body,
    });
  }

  /** Replace a hub's fulfillment methods (`ReplaceAdminHubFulfillmentMethods`). */
  replaceMethods(
    hubId: string,
    body: OpJsonBody<'ReplaceAdminHubFulfillmentMethods'>,
    query?: OpQuery<'ReplaceAdminHubFulfillmentMethods'>,
    options?: RequestOptions,
  ): Promise<OpData<'ReplaceAdminHubFulfillmentMethods'>> {
    return this.requestData({
      ...options,
      method: 'PUT',
      path: `/api/v1/settings/${this.encode(hubId)}/methods`,
      query: this.query(query),
      body,
    });
  }

  /** Delete a hub's service/delivery work area (`DeleteAdminHubWorkArea`). */
  deleteWorkArea(
    hubId: string,
    query?: OpQuery<'DeleteAdminHubWorkArea'>,
    options?: RequestOptions,
  ): Promise<OpData<'DeleteAdminHubWorkArea'>> {
    return this.requestData({
      ...options,
      method: 'DELETE',
      path: `/api/v1/settings/${this.encode(hubId)}/work-area`,
      query: this.query(query),
    });
  }

  /** Get a hub's service/delivery work area (`GetAdminHubWorkArea`). */
  getWorkArea(hubId: string, options?: RequestOptions): Promise<OpData<'GetAdminHubWorkArea'>> {
    return this.requestData({
      ...options,
      method: 'GET',
      path: `/api/v1/settings/${this.encode(hubId)}/work-area`,
    });
  }

  /** Save a hub's service/delivery work area (`SaveAdminHubWorkArea`). */
  saveWorkArea(
    hubId: string,
    body: OpJsonBody<'SaveAdminHubWorkArea'>,
    options?: RequestOptions,
  ): Promise<OpData<'SaveAdminHubWorkArea'>> {
    return this.requestData({
      ...options,
      method: 'PUT',
      path: `/api/v1/settings/${this.encode(hubId)}/work-area`,
      body,
    });
  }

  /** List city borders intersecting a hub's work area (`ListAdminHubWorkAreaCities`). */
  listWorkAreaCities(
    hubId: string,
    options?: RequestOptions,
  ): Promise<OpListItem<'ListAdminHubWorkAreaCities'>[]> {
    return this.requestList({
      ...options,
      method: 'GET',
      path: `/api/v1/settings/${this.encode(hubId)}/work-area/cities`,
    });
  }
}
