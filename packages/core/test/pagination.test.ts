import { describe, expect, it, vi } from 'vitest';
import { type Page, PageIterable, toPage } from '../src/pagination.js';

describe('pagination / PageIterable', () => {
  it('normalizes Go/Huma null data arrays to empty arrays in toPage', () => {
    const page = toPage<{ id: string }>({
      data: null,
      metadata: { total: 0, limit: 10, offset: 0, has_more: false },
    });
    expect(page).toEqual({
      data: [],
      total: 0,
      limit: 10,
      offset: 0,
      hasMore: false,
    });
  });

  it('supports .page(), lazy AsyncIterable iteration, .pages(), and .toArray()', async () => {
    const allItems = ['a', 'b', 'c', 'd', 'e'];
    const calls: Array<{ limit: number; offset: number }> = [];

    const fetchPage = vi.fn(
      async ({ limit, offset }: { limit: number; offset: number }): Promise<Page<string>> => {
        calls.push({ limit, offset });
        const slice = allItems.slice(offset, offset + limit);
        return {
          data: slice,
          total: allItems.length,
          limit,
          offset,
          hasMore: offset + slice.length < allItems.length,
        };
      },
    );

    const iterable = new PageIterable(fetchPage, { limit: 2, offset: 0 });

    // Single page
    const firstPage = await iterable.page();
    expect(firstPage).toEqual({
      data: ['a', 'b'],
      total: 5,
      limit: 2,
      offset: 0,
      hasMore: true,
    });
    expect(calls).toEqual([{ limit: 2, offset: 0 }]);

    // Full toArray() across 3 pages
    calls.length = 0;
    const collected = await iterable.toArray();
    expect(collected).toEqual(['a', 'b', 'c', 'd', 'e']);
    expect(calls).toEqual([
      { limit: 2, offset: 0 },
      { limit: 2, offset: 2 },
      { limit: 2, offset: 4 },
    ]);

    // Early break stops lazily without fetching remaining pages
    calls.length = 0;
    const firstThree: string[] = [];
    for await (const item of iterable) {
      firstThree.push(item);
      if (firstThree.length === 3) {
        break;
      }
    }
    expect(firstThree).toEqual(['a', 'b', 'c']);
    expect(calls).toEqual([
      { limit: 2, offset: 0 },
      { limit: 2, offset: 2 },
    ]);
  });

  it('guards against infinite loops when server returns hasMore=true with empty data or stagnant offset', async () => {
    let emptyCalls = 0;
    const emptyLoop = new PageIterable<string>(
      async ({ limit, offset }) => {
        emptyCalls += 1;
        return { data: [], total: 100, limit, offset, hasMore: true };
      },
      { limit: 10 },
    );
    expect(await emptyLoop.toArray()).toEqual([]);
    expect(emptyCalls).toBe(1);

    let stagnantCalls = 0;
    const stagnantLoop = new PageIterable<string>(
      async ({ limit }) => {
        stagnantCalls += 1;
        // Server always reports offset=0 with 1 item even when asked for offset=1
        return { data: ['x'], total: 100, limit, offset: 0, hasMore: true };
      },
      { limit: 1, offset: 1 },
    );
    expect(await stagnantLoop.toArray()).toEqual(['x']);
    expect(stagnantCalls).toBe(1);
  });

  it('validates positive limit and non-negative offset', () => {
    const noop = async (): Promise<Page<string>> => ({
      data: [],
      total: 0,
      limit: 10,
      offset: 0,
      hasMore: false,
    });
    expect(() => new PageIterable(noop, { limit: 0 })).toThrow(RangeError);
    expect(() => new PageIterable(noop, { limit: -5 })).toThrow(RangeError);
    expect(() => new PageIterable(noop, { offset: -1 })).toThrow(RangeError);
  });
});
