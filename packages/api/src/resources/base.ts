import {
  PageIterable,
  type PaginatedEnvelopeRaw,
  type QueryParamValue,
  type QueryParams,
  type RequestOptions,
  type Transport,
  type TransportRequest,
  toPage,
} from '@code-visionary/d-universe-core';

interface DataEnvelope<T> {
  readonly data: T;
}

interface ListEnvelope<T> {
  readonly data: readonly T[] | null | undefined;
}

/**
 * Shared base helper for d. Universe API resource modules.
 */
export abstract class BaseResource {
  protected readonly transport: Transport;

  constructor(transport: Transport) {
    this.transport = transport;
  }

  protected encode(segment: string): string {
    const trimmed = segment.trim();
    if (trimmed.length === 0 || trimmed === '.' || trimmed === '..') {
      throw new TypeError(`Invalid URL path parameter segment: "${segment}".`);
    }
    return encodeURIComponent(segment);
  }

  /**
   * Convert a typed OpenAPI query object into transport `QueryParams`, joining any
   * `explode: false` array parameters with commas as required by `dapp-api`.
   */
  protected query(params?: object, commaKeys?: readonly string[]): QueryParams | undefined {
    if (!params) {
      return undefined;
    }

    const commaSet = commaKeys && commaKeys.length > 0 ? new Set(commaKeys) : undefined;
    const normalized: Record<string, QueryParamValue> = {};

    for (const [key, value] of Object.entries(params as Record<string, QueryParamValue>)) {
      if (value === undefined || value === null) {
        continue;
      }
      if (commaSet?.has(key) && Array.isArray(value)) {
        const items = value
          .filter((item) => item !== undefined && item !== null)
          .map((item) => String(item));
        if (items.length > 0) {
          normalized[key] = items.join(',');
        }
      } else {
        normalized[key] = value;
      }
    }

    return normalized;
  }

  protected async requestData<T>(request: TransportRequest): Promise<T> {
    const envelope = await this.transport.request<DataEnvelope<T>>(request);
    return envelope.data;
  }

  protected async requestList<T>(request: TransportRequest): Promise<T[]> {
    const envelope = await this.transport.request<ListEnvelope<T>>(request);
    return [...(envelope.data ?? [])];
  }

  protected async requestVoid(request: TransportRequest): Promise<void> {
    await this.transport.request(request);
  }

  protected paginate<T>(
    path: string,
    query?: object,
    options?: RequestOptions,
    commaKeys?: readonly string[],
  ): PageIterable<T> {
    const record = query as Record<string, unknown> | undefined;
    const initialLimit = typeof record?.limit === 'number' ? record.limit : undefined;
    const initialOffset = typeof record?.offset === 'number' ? record.offset : undefined;
    const baseQuery = this.query(query, commaKeys);

    return new PageIterable<T>(
      async ({ limit, offset }) => {
        const envelope = await this.transport.request<PaginatedEnvelopeRaw<T>>({
          ...options,
          method: 'GET',
          path,
          query: {
            ...baseQuery,
            limit,
            offset,
          },
        });
        return toPage(envelope);
      },
      {
        limit: initialLimit,
        offset: initialOffset,
      },
    );
  }
}
