import {
  PageIterable,
  type PaginatedEnvelopeRaw,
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
    return encodeURIComponent(segment);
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
    query?: QueryParams,
    options?: RequestOptions,
  ): PageIterable<T> {
    const initialLimit =
      typeof query?.limit === 'number' && Number.isInteger(query.limit) ? query.limit : undefined;
    const initialOffset =
      typeof query?.offset === 'number' && Number.isInteger(query.offset)
        ? query.offset
        : undefined;

    return new PageIterable<T>(
      async ({ limit, offset }) => {
        const envelope = await this.transport.request<PaginatedEnvelopeRaw<T>>({
          ...options,
          method: 'GET',
          path,
          query: {
            ...query,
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
