import {
  type PageIterable,
  type RequestOptions,
  type Transport,
  createErrorFromResponse,
} from '@code-visionary/d-universe-core';
import type { OpData, OpJsonBody, OpListItem, OpQuery } from '../types.js';
import { BaseResource } from './base.js';

/** Catalog categories endpoints (2 operations). */
export class CategoriesResource extends BaseResource {
  /** List categories (`ListAdminCategories`). */
  list(
    query?: OpQuery<'ListAdminCategories'>,
    options?: RequestOptions,
  ): PageIterable<OpListItem<'ListAdminCategories'>> {
    return this.paginate('/api/v1/categories', query, options);
  }

  /** Retrieve a category by UUID (`GetAdminCategory`). */
  get(id: string, options?: RequestOptions): Promise<OpData<'GetAdminCategory'>> {
    return this.requestData({
      ...options,
      method: 'GET',
      path: `/api/v1/categories/${this.encode(id)}`,
    });
  }
}

/** Content categories endpoints (3 operations). */
export class ContentCategoriesResource extends BaseResource {
  /** List content categories (`ListAdminContentCategories`). */
  list(
    query?: OpQuery<'ListAdminContentCategories'>,
    options?: RequestOptions,
  ): PageIterable<OpListItem<'ListAdminContentCategories'>> {
    return this.paginate('/api/v1/content-categories', query, options);
  }

  /** Retrieve a content category by UUID (`GetAdminContentCategory`). */
  get(id: string, options?: RequestOptions): Promise<OpData<'GetAdminContentCategory'>> {
    return this.requestData({
      ...options,
      method: 'GET',
      path: `/api/v1/content-categories/${this.encode(id)}`,
    });
  }

  /** List properties attached to a content category (`GetAdminContentCategoryProperties`). */
  getProperties(
    id: string,
    query?: OpQuery<'GetAdminContentCategoryProperties'>,
    options?: RequestOptions,
  ): Promise<OpListItem<'GetAdminContentCategoryProperties'>[]> {
    return this.requestList({
      ...options,
      method: 'GET',
      path: `/api/v1/content-categories/${this.encode(id)}/properties`,
      query: this.query(query),
    });
  }
}

/** Catalog properties and property values endpoints (6 operations). */
export class PropertiesResource extends BaseResource {
  /** List catalog properties (`ListAdminProperties`). */
  list(
    query?: OpQuery<'ListAdminProperties'>,
    options?: RequestOptions,
  ): PageIterable<OpListItem<'ListAdminProperties'>> {
    return this.paginate('/api/v1/properties', query, options);
  }

  /** Resolve or create a catalog property by name (`ResolveAdminProperty`). */
  resolve(
    body: OpJsonBody<'ResolveAdminProperty'>,
    options?: RequestOptions,
  ): Promise<OpData<'ResolveAdminProperty'>> {
    return this.requestData({
      ...options,
      method: 'POST',
      path: '/api/v1/properties/resolve',
      body,
    });
  }

  /** Retrieve a catalog property by UUID (`GetAdminProperty`). */
  get(
    id: string,
    query?: OpQuery<'GetAdminProperty'>,
    options?: RequestOptions,
  ): Promise<OpData<'GetAdminProperty'>> {
    return this.requestData({
      ...options,
      method: 'GET',
      path: `/api/v1/properties/${this.encode(id)}`,
      query: this.query(query),
    });
  }

  /** Find the main color property value closest to a hex color (`GetAdminPropertyMainColor`). */
  getMainColor(
    id: string,
    query: OpQuery<'GetAdminPropertyMainColor'>,
    options?: RequestOptions,
  ): Promise<OpData<'GetAdminPropertyMainColor'>> {
    return this.requestData({
      ...options,
      method: 'GET',
      path: `/api/v1/properties/${this.encode(id)}/main-color`,
      query: this.query(query),
    });
  }

  /** List values for a catalog property (`ListAdminPropertyValues`). */
  listValues(
    id: string,
    query?: OpQuery<'ListAdminPropertyValues'>,
    options?: RequestOptions,
  ): PageIterable<OpListItem<'ListAdminPropertyValues'>> {
    return this.paginate(`/api/v1/properties/${this.encode(id)}/values`, query, options);
  }

  /** Resolve or create a value for a catalog property (`ResolveAdminPropertyValue`). */
  resolveValue(
    id: string,
    body: OpJsonBody<'ResolveAdminPropertyValue'>,
    options?: RequestOptions,
  ): Promise<OpData<'ResolveAdminPropertyValue'>> {
    return this.requestData({
      ...options,
      method: 'POST',
      path: `/api/v1/properties/${this.encode(id)}/values/resolve`,
      body,
    });
  }
}

/** Catalog templates endpoints (2 operations). */
export class TemplatesResource extends BaseResource {
  /** List catalog templates (`ListAdminTemplates`). */
  list(
    query?: OpQuery<'ListAdminTemplates'>,
    options?: RequestOptions,
  ): PageIterable<OpListItem<'ListAdminTemplates'>> {
    return this.paginate('/api/v1/templates', query, options);
  }

  /** Retrieve a catalog template by UUID (`GetAdminTemplate`). */
  get(id: string, options?: RequestOptions): Promise<OpData<'GetAdminTemplate'>> {
    return this.requestData({
      ...options,
      method: 'GET',
      path: `/api/v1/templates/${this.encode(id)}`,
    });
  }
}

/** Organization-level catalog unit endpoints (14 operations). */
export class OrgUnitsResource extends BaseResource {
  /** List organization catalog units (`ListAdminOrgUnits`). */
  list(
    orgId: string,
    query?: OpQuery<'ListAdminOrgUnits'>,
    options?: RequestOptions,
  ): PageIterable<OpListItem<'ListAdminOrgUnits'>> {
    return this.paginate(`/api/v1/organizations/${this.encode(orgId)}/units`, query, options);
  }

  /** Create a new organization catalog unit (`CreateAdminOrgUnit`). */
  create(
    orgId: string,
    body: OpJsonBody<'CreateAdminOrgUnit'>,
    options?: RequestOptions,
  ): Promise<OpData<'CreateAdminOrgUnit'>> {
    return this.requestData({
      ...options,
      method: 'POST',
      path: `/api/v1/organizations/${this.encode(orgId)}/units`,
      body,
    });
  }

  /** Promote an existing hub unit into an organization catalog unit (`PromoteAdminHubUnitToOrgUnit`). */
  promote(
    orgId: string,
    body: OpJsonBody<'PromoteAdminHubUnitToOrgUnit'>,
    options?: RequestOptions,
  ): Promise<OpData<'PromoteAdminHubUnitToOrgUnit'>> {
    return this.requestData({
      ...options,
      method: 'POST',
      path: `/api/v1/organizations/${this.encode(orgId)}/units/promote`,
      body,
    });
  }

  /** Delete an organization catalog unit (`DeleteAdminOrgUnit`). */
  delete(orgId: string, id: string, options?: RequestOptions): Promise<void> {
    return this.requestVoid({
      ...options,
      method: 'DELETE',
      path: `/api/v1/organizations/${this.encode(orgId)}/units/${this.encode(id)}`,
      responseType: 'void',
    });
  }

  /** Retrieve an organization catalog unit (`GetAdminOrgUnit`). */
  get(orgId: string, id: string, options?: RequestOptions): Promise<OpData<'GetAdminOrgUnit'>> {
    return this.requestData({
      ...options,
      method: 'GET',
      path: `/api/v1/organizations/${this.encode(orgId)}/units/${this.encode(id)}`,
    });
  }

  /** Update an organization catalog unit (`UpdateAdminOrgUnit`). */
  update(
    orgId: string,
    id: string,
    body: OpJsonBody<'UpdateAdminOrgUnit'>,
    options?: RequestOptions,
  ): Promise<OpData<'UpdateAdminOrgUnit'>> {
    return this.requestData({
      ...options,
      method: 'PUT',
      path: `/api/v1/organizations/${this.encode(orgId)}/units/${this.encode(id)}`,
      body,
    });
  }

  /** List hub publication status for an organization unit (`ListAdminOrgUnitHubs`). */
  listHubs(
    orgId: string,
    id: string,
    options?: RequestOptions,
  ): Promise<OpListItem<'ListAdminOrgUnitHubs'>[]> {
    return this.requestList({
      ...options,
      method: 'GET',
      path: `/api/v1/organizations/${this.encode(orgId)}/units/${this.encode(id)}/hubs`,
    });
  }

  /** Publish an organization unit to one or more hubs (`PublishAdminOrgUnitToHubs`). */
  publishToHubs(
    orgId: string,
    id: string,
    body: OpJsonBody<'PublishAdminOrgUnitToHubs'>,
    options?: RequestOptions,
  ): Promise<OpListItem<'PublishAdminOrgUnitToHubs'>[]> {
    return this.requestList({
      ...options,
      method: 'POST',
      path: `/api/v1/organizations/${this.encode(orgId)}/units/${this.encode(id)}/hubs`,
      body,
    });
  }

  /** Replace the exact set of hubs an organization unit is published to (`SetAdminOrgUnitHubs`). */
  setHubs(
    orgId: string,
    id: string,
    body: OpJsonBody<'SetAdminOrgUnitHubs'>,
    options?: RequestOptions,
  ): Promise<OpListItem<'SetAdminOrgUnitHubs'>[]> {
    return this.requestList({
      ...options,
      method: 'PUT',
      path: `/api/v1/organizations/${this.encode(orgId)}/units/${this.encode(id)}/hubs`,
      body,
    });
  }

  /** Unpublish an organization unit from a specific hub (`UnpublishAdminOrgUnitFromHub`). */
  unpublishFromHub(
    orgId: string,
    id: string,
    hubId: string,
    options?: RequestOptions,
  ): Promise<OpData<'UnpublishAdminOrgUnitFromHub'>> {
    return this.requestData({
      ...options,
      method: 'DELETE',
      path: `/api/v1/organizations/${this.encode(orgId)}/units/${this.encode(id)}/hubs/${this.encode(hubId)}`,
    });
  }

  /** Publish multiple organization units to a single hub (`PublishAdminOrgUnitsToHub`). */
  publishUnitsToHub(
    orgId: string,
    hubId: string,
    body: OpJsonBody<'PublishAdminOrgUnitsToHub'>,
    options?: RequestOptions,
  ): Promise<OpListItem<'PublishAdminOrgUnitsToHub'>[]> {
    return this.requestList({
      ...options,
      method: 'POST',
      path: `/api/v1/organizations/${this.encode(orgId)}/hubs/${this.encode(hubId)}/publish-units`,
      body,
    });
  }

  /** Link an existing hub unit to an organization unit (`LinkAdminHubUnitToOrgUnit`). */
  linkHubUnit(
    orgId: string,
    id: string,
    body: OpJsonBody<'LinkAdminHubUnitToOrgUnit'>,
    options?: RequestOptions,
  ): Promise<OpData<'LinkAdminHubUnitToOrgUnit'>> {
    return this.requestData({
      ...options,
      method: 'POST',
      path: `/api/v1/organizations/${this.encode(orgId)}/units/${this.encode(id)}/link-hub-unit`,
      body,
    });
  }

  /** Preview linking a hub unit to an organization unit (`PreviewAdminLinkHubUnitToOrgUnit`). */
  previewLinkHubUnit(
    orgId: string,
    id: string,
    body: OpJsonBody<'PreviewAdminLinkHubUnitToOrgUnit'>,
    options?: RequestOptions,
  ): Promise<OpData<'PreviewAdminLinkHubUnitToOrgUnit'>> {
    return this.requestData({
      ...options,
      method: 'POST',
      path: `/api/v1/organizations/${this.encode(orgId)}/units/${this.encode(id)}/link-hub-unit/preview`,
      body,
    });
  }

  /** Replace the variants matrix of an organization unit (`ReplaceAdminOrgUnitVariants`). */
  replaceVariants(
    orgId: string,
    id: string,
    body: OpJsonBody<'ReplaceAdminOrgUnitVariants'>,
    options?: RequestOptions,
  ): Promise<OpData<'ReplaceAdminOrgUnitVariants'>> {
    return this.requestData({
      ...options,
      method: 'PUT',
      path: `/api/v1/organizations/${this.encode(orgId)}/units/${this.encode(id)}/variants`,
      body,
    });
  }
}

/** Hub catalog unit endpoints (9 operations). */
export class UnitsResource extends BaseResource {
  /** List hub catalog units (`ListAdminUnits`). */
  list(
    query?: OpQuery<'ListAdminUnits'>,
    options?: RequestOptions,
  ): PageIterable<OpListItem<'ListAdminUnits'>> {
    return this.paginate('/api/v1/units', query, options);
  }

  /** Create a hub catalog unit (`CreateAdminUnit`). */
  create(
    body: OpJsonBody<'CreateAdminUnit'>,
    options?: RequestOptions,
  ): Promise<OpData<'CreateAdminUnit'>> {
    return this.requestData({
      ...options,
      method: 'POST',
      path: '/api/v1/units',
      body,
    });
  }

  /** Delete a hub catalog unit (`DeleteAdminUnit`). */
  delete(id: string, options?: RequestOptions): Promise<void> {
    return this.requestVoid({
      ...options,
      method: 'DELETE',
      path: `/api/v1/units/${this.encode(id)}`,
      responseType: 'void',
    });
  }

  /** Retrieve a hub catalog unit (`GetAdminUnit`). */
  get(id: string, options?: RequestOptions): Promise<OpData<'GetAdminUnit'>> {
    return this.requestData({
      ...options,
      method: 'GET',
      path: `/api/v1/units/${this.encode(id)}`,
    });
  }

  /** Update a hub catalog unit (`UpdateAdminUnit`). */
  update(
    id: string,
    body: OpJsonBody<'UpdateAdminUnit'>,
    options?: RequestOptions,
  ): Promise<OpData<'UpdateAdminUnit'>> {
    return this.requestData({
      ...options,
      method: 'PUT',
      path: `/api/v1/units/${this.encode(id)}`,
      body,
    });
  }

  /** Update hub-specific offer overrides for a published org unit (`UpdateAdminUnitHubOffer`). */
  updateHubOffer(
    id: string,
    body: OpJsonBody<'UpdateAdminUnitHubOffer'>,
    options?: RequestOptions,
  ): Promise<OpData<'UpdateAdminUnitHubOffer'>> {
    return this.requestData({
      ...options,
      method: 'PATCH',
      path: `/api/v1/units/${this.encode(id)}/hub-offer`,
      body,
    });
  }

  /** Update a unit's storefront slug (`UpdateAdminUnitSlug`). */
  updateSlug(
    id: string,
    body: OpJsonBody<'UpdateAdminUnitSlug'>,
    options?: RequestOptions,
  ): Promise<OpData<'UpdateAdminUnitSlug'>> {
    return this.requestData({
      ...options,
      method: 'PUT',
      path: `/api/v1/units/${this.encode(id)}/slug`,
      body,
    });
  }

  /** Check storefront slug availability for a unit (`GetAdminUnitSlugAvailability`). */
  getSlugAvailability(
    id: string,
    query?: OpQuery<'GetAdminUnitSlugAvailability'>,
    options?: RequestOptions,
  ): Promise<OpData<'GetAdminUnitSlugAvailability'>> {
    return this.requestData({
      ...options,
      method: 'GET',
      path: `/api/v1/units/${this.encode(id)}/slug-availability`,
      query: this.query(query),
    });
  }

  /** Replace the variants matrix of a hub unit (`ReplaceAdminUnitVariants`). */
  replaceVariants(
    id: string,
    body: OpJsonBody<'ReplaceAdminUnitVariants'>,
    options?: RequestOptions,
  ): Promise<OpData<'ReplaceAdminUnitVariants'>> {
    return this.requestData({
      ...options,
      method: 'PUT',
      path: `/api/v1/units/${this.encode(id)}/variants`,
      body,
    });
  }
}

/** Unit-level fulfillment settings and capacity conflict endpoints (4 operations). */
export class UnitFulfillmentSettingsResource extends BaseResource {
  /** Retrieve fulfillment settings overrides for a unit (`GetAdminUnitFulfillmentSettings`). */
  get(
    unitId: string,
    options?: RequestOptions,
  ): Promise<OpData<'GetAdminUnitFulfillmentSettings'>> {
    return this.requestData({
      ...options,
      method: 'GET',
      path: `/api/v1/units/${this.encode(unitId)}/fulfillment-settings`,
    });
  }

  /** Update fulfillment settings overrides for a unit (`UpdateAdminUnitFulfillmentSettings`). */
  update(
    unitId: string,
    body: OpJsonBody<'UpdateAdminUnitFulfillmentSettings'>,
    options?: RequestOptions,
  ): Promise<OpData<'UpdateAdminUnitFulfillmentSettings'>> {
    return this.requestData({
      ...options,
      method: 'PUT',
      path: `/api/v1/units/${this.encode(unitId)}/fulfillment-settings`,
      body,
    });
  }

  /** Remove fulfillment settings overrides for a unit (`DeleteAdminUnitFulfillmentSettings`). */
  delete(
    unitId: string,
    options?: RequestOptions,
  ): Promise<OpData<'DeleteAdminUnitFulfillmentSettings'>> {
    return this.requestData({
      ...options,
      method: 'DELETE',
      path: `/api/v1/units/${this.encode(unitId)}/fulfillment-settings`,
    });
  }

  /** List booking capacity conflicts for a unit's fulfillment settings (`ListAdminUnitCapacityConflicts`). */
  listCapacityConflicts(
    unitId: string,
    query?: OpQuery<'ListAdminUnitCapacityConflicts'>,
    options?: RequestOptions,
  ): Promise<OpListItem<'ListAdminUnitCapacityConflicts'>[]> {
    return this.requestList({
      ...options,
      method: 'GET',
      path: `/api/v1/units/${this.encode(unitId)}/fulfillment-settings/capacity-conflicts`,
      query: this.query(query),
    });
  }
}

/** Catalog variant endpoints (6 operations). */
export class VariantsResource extends BaseResource {
  /** List variants (`ListAdminVariants`). */
  list(
    query?: OpQuery<'ListAdminVariants'>,
    options?: RequestOptions,
  ): PageIterable<OpListItem<'ListAdminVariants'>> {
    return this.paginate('/api/v1/variants', query, options);
  }

  /** Create a variant (`CreateAdminVariant`). */
  create(
    body: OpJsonBody<'CreateAdminVariant'>,
    options?: RequestOptions,
  ): Promise<OpData<'CreateAdminVariant'>> {
    return this.requestData({
      ...options,
      method: 'POST',
      path: '/api/v1/variants',
      body,
    });
  }

  /** Delete a variant (`DeleteAdminVariant`). */
  delete(id: string, options?: RequestOptions): Promise<void> {
    return this.requestVoid({
      ...options,
      method: 'DELETE',
      path: `/api/v1/variants/${this.encode(id)}`,
      responseType: 'void',
    });
  }

  /** Retrieve a variant by UUID (`GetAdminVariant`). */
  get(id: string, options?: RequestOptions): Promise<OpData<'GetAdminVariant'>> {
    return this.requestData({
      ...options,
      method: 'GET',
      path: `/api/v1/variants/${this.encode(id)}`,
    });
  }

  /** Update a variant (`UpdateAdminVariant`). */
  update(
    id: string,
    body: OpJsonBody<'UpdateAdminVariant'>,
    options?: RequestOptions,
  ): Promise<OpData<'UpdateAdminVariant'>> {
    return this.requestData({
      ...options,
      method: 'PUT',
      path: `/api/v1/variants/${this.encode(id)}`,
      body,
    });
  }

  /** Mark a variant as the default variant for its unit (`SetAdminDefaultVariant`). */
  setDefault(id: string, options?: RequestOptions): Promise<OpData<'SetAdminDefaultVariant'>> {
    return this.requestData({
      ...options,
      method: 'POST',
      path: `/api/v1/variants/${this.encode(id)}/default`,
    });
  }
}

/** Variant pricing endpoints (4 operations). */
export class PricesResource extends BaseResource {
  /** List prices (`ListAdminPrices`). */
  list(
    query?: OpQuery<'ListAdminPrices'>,
    options?: RequestOptions,
  ): PageIterable<OpListItem<'ListAdminPrices'>> {
    return this.paginate('/api/v1/prices', query, options, ['ids', 'city_ids', 'hub_ids']);
  }

  /** Create a price (`CreateAdminPrice`). */
  create(
    body: OpJsonBody<'CreateAdminPrice'>,
    options?: RequestOptions,
  ): Promise<OpData<'CreateAdminPrice'>> {
    return this.requestData({
      ...options,
      method: 'POST',
      path: '/api/v1/prices',
      body,
    });
  }

  /** Retrieve a price by UUID (`GetAdminPrice`). */
  get(id: string, options?: RequestOptions): Promise<OpData<'GetAdminPrice'>> {
    return this.requestData({
      ...options,
      method: 'GET',
      path: `/api/v1/prices/${this.encode(id)}`,
    });
  }

  /** Update a price (`UpdateAdminPrice`). */
  update(
    id: string,
    body: OpJsonBody<'UpdateAdminPrice'>,
    options?: RequestOptions,
  ): Promise<OpData<'UpdateAdminPrice'>> {
    return this.requestData({
      ...options,
      method: 'PUT',
      path: `/api/v1/prices/${this.encode(id)}`,
      body,
    });
  }
}

export type UploadMediaBytesParams = Omit<
  OpJsonBody<'UploadAdminEntityMedia'>,
  'upload_key' | 'filename'
> & {
  /** File name shown in the media gallery (e.g. `banner.jpg`). */
  readonly filename: string;
  /** Exact raw file bytes to upload to the presigned storage URL. */
  readonly bytes: Uint8Array;
  /** Optional MIME type passed to `createUpload` (inferred from extension when omitted). */
  readonly contentType?: string;
};

/** Catalog and entity media management endpoints (10 operations + presigned upload helper). */
export class MediaResource extends BaseResource {
  readonly #fetch: typeof globalThis.fetch;

  constructor(transport: Transport, fetchImpl?: typeof globalThis.fetch) {
    super(transport);
    this.#fetch = fetchImpl ?? globalThis.fetch;
  }

  /** List media across entities (`ListAdminEntitiesMedia`). */
  list(
    query?: OpQuery<'ListAdminEntitiesMedia'>,
    options?: RequestOptions,
  ): PageIterable<OpListItem<'ListAdminEntitiesMedia'>> {
    return this.paginate('/api/v1/media', query, options, ['entity_ids', 'media_categories']);
  }

  /** List media attached to a specific entity (`ListAdminEntityMedia`). */
  listForEntity(
    entityType: string,
    entityId: string,
    query?: OpQuery<'ListAdminEntityMedia'>,
    options?: RequestOptions,
  ): PageIterable<OpListItem<'ListAdminEntityMedia'>> {
    return this.paginate(
      `/api/v1/media/entity/${this.encode(entityType)}/${this.encode(entityId)}`,
      query,
      options,
      ['mediaCategories'],
    );
  }

  /** Bulk delete media attached to a specific entity (`BulkDeleteAdminEntityMedia`). */
  bulkDeleteForEntity(
    entityType: string,
    entityId: string,
    options?: RequestOptions,
  ): Promise<void> {
    return this.requestVoid({
      ...options,
      method: 'DELETE',
      path: `/api/v1/media/entity/${this.encode(entityType)}/${this.encode(entityId)}`,
      responseType: 'void',
    });
  }

  /**
   * Register an uploaded media asset for an entity (`UploadAdminEntityMedia`).
   * Send the `upload_key` returned by `createUpload` after uploading the raw file bytes
   * to `upload_url` (or use `uploadBytes` to run all three steps automatically).
   */
  upload(
    entityType: string,
    entityId: string,
    body: OpJsonBody<'UploadAdminEntityMedia'>,
    options?: RequestOptions,
  ): Promise<OpData<'UploadAdminEntityMedia'>> {
    return this.requestData({
      ...options,
      method: 'POST',
      path: `/api/v1/media/entity/${this.encode(entityType)}/${this.encode(entityId)}`,
      body,
    });
  }

  /**
   * Register a batch of uploaded media assets for an entity (`UploadAdminEntityMediaBatch`).
   */
  uploadBatch(
    entityType: string,
    entityId: string,
    body: OpJsonBody<'UploadAdminEntityMediaBatch'>,
    options?: RequestOptions,
  ): Promise<OpListItem<'UploadAdminEntityMediaBatch'>[]> {
    return this.requestList({
      ...options,
      method: 'POST',
      path: `/api/v1/media/entity/${this.encode(entityType)}/${this.encode(entityId)}/batch`,
      body,
    });
  }

  /**
   * Execute the spec-backed 3-step presigned media upload flow:
   * 1. Request a presigned upload ticket (`createUpload`)
   * 2. Upload raw bytes directly to `upload_url` with exact signed `headers` (never sending `Authorization`)
   * 3. Register the uploaded `upload_key` on the entity (`upload`)
   */
  async uploadBytes(
    entityType: string,
    entityId: string,
    params: UploadMediaBytesParams,
    options?: RequestOptions,
  ): Promise<OpData<'UploadAdminEntityMedia'>> {
    const { filename, bytes, contentType, ...metadata } = params;

    const ticket = await this.createUpload(
      entityType,
      entityId,
      {
        filename,
        file_size: bytes.byteLength,
        ...(contentType !== undefined ? { content_type: contentType } : {}),
      },
      options,
    );

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(ticket.upload_url);
    } catch {
      throw new TypeError(`Invalid presigned upload_url: "${ticket.upload_url}".`);
    }
    if (
      (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') ||
      parsedUrl.host.length === 0
    ) {
      throw new TypeError(
        `Presigned upload_url must be an absolute http(s) URL with a non-empty host: "${ticket.upload_url}".`,
      );
    }

    const method = ticket.method?.trim() || 'PUT';
    const headers = new Headers();
    for (const [key, value] of Object.entries(ticket.headers ?? {})) {
      headers.set(key, value);
    }

    const bodyBytes = new Uint8Array(new ArrayBuffer(bytes.byteLength));
    bodyBytes.set(bytes);

    const uploadResponse = await this.#fetch(parsedUrl.toString(), {
      method,
      headers,
      body: bodyBytes,
      signal: options?.signal,
    });

    if (!uploadResponse.ok) {
      const errorBody = await uploadResponse.text();
      throw createErrorFromResponse(uploadResponse, errorBody);
    }
    await uploadResponse.body?.cancel().catch(() => undefined);

    return this.upload(
      entityType,
      entityId,
      {
        ...metadata,
        upload_key: ticket.upload_key,
        filename,
      },
      options,
    );
  }

  /** Reorder gallery media for an entity (`ReorderAdminEntityMedia`). */
  reorder(
    entityType: string,
    entityId: string,
    body: OpJsonBody<'ReorderAdminEntityMedia'>,
    options?: RequestOptions,
  ): Promise<void> {
    return this.requestVoid({
      ...options,
      method: 'PUT',
      path: `/api/v1/media/entity/${this.encode(entityType)}/${this.encode(entityId)}/reorder`,
      body,
      responseType: 'void',
    });
  }

  /** Create a presigned upload URL for a single media file (`CreateAdminEntityMediaUpload`). */
  createUpload(
    entityType: string,
    entityId: string,
    body: OpJsonBody<'CreateAdminEntityMediaUpload'>,
    options?: RequestOptions,
  ): Promise<OpData<'CreateAdminEntityMediaUpload'>> {
    return this.requestData({
      ...options,
      method: 'POST',
      path: `/api/v1/media/entity/${this.encode(entityType)}/${this.encode(entityId)}/uploads`,
      body,
    });
  }

  /** Create presigned upload URLs for a batch of media files (`CreateAdminEntityMediaUploads`). */
  createUploadsBatch(
    entityType: string,
    entityId: string,
    body: OpJsonBody<'CreateAdminEntityMediaUploads'>,
    options?: RequestOptions,
  ): Promise<OpListItem<'CreateAdminEntityMediaUploads'>[]> {
    return this.requestList({
      ...options,
      method: 'POST',
      path: `/api/v1/media/entity/${this.encode(entityType)}/${this.encode(entityId)}/uploads/batch`,
      body,
    });
  }

  /** Delete a single media asset by UUID (`DeleteAdminMedia`). */
  delete(id: string, options?: RequestOptions): Promise<void> {
    return this.requestVoid({
      ...options,
      method: 'DELETE',
      path: `/api/v1/media/${this.encode(id)}`,
      responseType: 'void',
    });
  }

  /** Update media metadata, category, CTA, or tags (`UpdateAdminMedia`). */
  update(
    id: string,
    body: OpJsonBody<'UpdateAdminMedia'>,
    options?: RequestOptions,
  ): Promise<OpData<'UpdateAdminMedia'>> {
    return this.requestData({
      ...options,
      method: 'PATCH',
      path: `/api/v1/media/${this.encode(id)}`,
      body,
    });
  }
}

/**
 * Grouped Catalog & Media resource covering all 60 catalog operations across 10 sub-resources.
 */
export class CatalogResource {
  readonly categories: CategoriesResource;
  readonly contentCategories: ContentCategoriesResource;
  readonly properties: PropertiesResource;
  readonly templates: TemplatesResource;
  readonly orgUnits: OrgUnitsResource;
  readonly units: UnitsResource;
  readonly unitFulfillmentSettings: UnitFulfillmentSettingsResource;
  readonly variants: VariantsResource;
  readonly prices: PricesResource;
  readonly media: MediaResource;

  constructor(transport: Transport, fetchImpl?: typeof globalThis.fetch) {
    this.categories = new CategoriesResource(transport);
    this.contentCategories = new ContentCategoriesResource(transport);
    this.properties = new PropertiesResource(transport);
    this.templates = new TemplatesResource(transport);
    this.orgUnits = new OrgUnitsResource(transport);
    this.units = new UnitsResource(transport);
    this.unitFulfillmentSettings = new UnitFulfillmentSettingsResource(transport);
    this.variants = new VariantsResource(transport);
    this.prices = new PricesResource(transport);
    this.media = new MediaResource(transport, fetchImpl);
  }
}
