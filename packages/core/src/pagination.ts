export interface Page<T> {
  readonly data: readonly T[];
  readonly total: number;
  readonly limit: number;
  readonly offset: number;
  readonly hasMore: boolean;
}

export interface PaginationMetadataRaw {
  readonly total: number;
  readonly limit: number;
  readonly offset: number;
  readonly has_more: boolean;
}

export interface PaginatedEnvelopeRaw<T> {
  readonly data: readonly T[] | null | undefined;
  readonly metadata: PaginationMetadataRaw;
}

/**
 * Normalize a d. Universe paginated API envelope (`{ data, metadata }`) into a `Page<T>`.
 */
export function toPage<T>(envelope: PaginatedEnvelopeRaw<T>): Page<T> {
  return {
    data: envelope.data ?? [],
    total: envelope.metadata.total,
    limit: envelope.metadata.limit,
    offset: envelope.metadata.offset,
    hasMore: envelope.metadata.has_more,
  };
}

export interface PageFetchParams {
  readonly limit: number;
  readonly offset: number;
}

export type PageFetcher<T> = (params: PageFetchParams) => Promise<Page<T>>;

export interface PageIterableOptions {
  /** Page size passed to each fetch call (default: `20`). */
  readonly limit?: number;
  /** Initial zero-based offset (default: `0`). */
  readonly offset?: number;
}

/**
 * Lazy `AsyncIterable<T>` wrapper over offset-paginated d. Universe endpoints (ADR 0063).
 *
 * Supports:
 * - `for await (const item of iterable)` — lazy item-by-item auto-pagination
 * - `await iterable.page()` — fetch a single `Page<T>` at the configured offset/limit
 * - `for await (const page of iterable.pages())` — lazy page-by-page iteration
 * - `await iterable.toArray()` — materialize all remaining items into an array
 */
export class PageIterable<T> implements AsyncIterable<T> {
  readonly #fetchPage: PageFetcher<T>;
  readonly #initialLimit: number;
  readonly #initialOffset: number;

  constructor(fetchPage: PageFetcher<T>, options?: PageIterableOptions) {
    const limit = options?.limit ?? 20;
    const offset = options?.offset ?? 0;

    if (!Number.isInteger(limit) || limit <= 0) {
      throw new RangeError('Pagination limit must be a positive integer.');
    }
    if (!Number.isInteger(offset) || offset < 0) {
      throw new RangeError('Pagination offset must be a non-negative integer.');
    }

    this.#fetchPage = fetchPage;
    this.#initialLimit = limit;
    this.#initialOffset = offset;
  }

  /** Fetch a single page at the initial `offset` and `limit`. */
  page(): Promise<Page<T>> {
    return this.#fetchPage({
      limit: this.#initialLimit,
      offset: this.#initialOffset,
    });
  }

  /** Lazily yield each `Page<T>` until `hasMore` is `false` or an empty page is returned. */
  async *pages(): AsyncIterableIterator<Page<T>> {
    let offset = this.#initialOffset;
    const limit = this.#initialLimit;

    while (true) {
      const current = await this.#fetchPage({ limit, offset });
      yield current;

      if (!current.hasMore || current.data.length === 0) {
        return;
      }

      const nextOffset = current.offset + current.data.length;
      if (nextOffset <= offset) {
        return;
      }
      offset = nextOffset;
    }
  }

  /** Lazily yield each item `T` across all pages. */
  async *[Symbol.asyncIterator](): AsyncIterableIterator<T> {
    for await (const current of this.pages()) {
      for (const item of current.data) {
        yield item;
      }
    }
  }

  /** Collect all items across all pages into an array. */
  async toArray(): Promise<T[]> {
    const items: T[] = [];
    for await (const item of this) {
      items.push(item);
    }
    return items;
  }
}
