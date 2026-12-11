import type { QueryParams } from '@code-visionary/d-universe-core';
import type { components, operations, paths } from './generated/schema.js';

export type { components, operations, paths };

/** Convenience alias for OpenAPI component schemas (`Schemas['AdminOrder']`, etc.). */
export type Schemas = components['schemas'];

/** Extract the query parameter object type of an OpenAPI operation. */
export type OpQuery<K extends keyof operations> = operations[K] extends {
  parameters: { query?: infer Q };
}
  ? NonNullable<Q> & QueryParams
  : never;

/** Extract the `application/json` request body type of an OpenAPI operation. */
export type OpJsonBody<K extends keyof operations> = operations[K] extends {
  requestBody: { content: { 'application/json': infer B } };
}
  ? B
  : operations[K] extends {
        requestBody?: { content: { 'application/json': infer B } };
      }
    ? B
    : never;

/** Extract the `application/x-www-form-urlencoded` request body type of an OpenAPI operation. */
export type OpFormBody<K extends keyof operations> = operations[K] extends {
  requestBody: { content: { 'application/x-www-form-urlencoded': infer B } };
}
  ? B
  : never;

/** Extract the 200 or 201 `application/json` response envelope type of an OpenAPI operation. */
export type OpSuccessJson<K extends keyof operations> = operations[K] extends {
  responses: { 200: { content: { 'application/json': infer R } } };
}
  ? R
  : operations[K] extends {
        responses: { 201: { content: { 'application/json': infer R } } };
      }
    ? R
    : never;

/** Unwrap `{ data: T }` single-item envelopes from d. Universe responses. */
export type OpData<K extends keyof operations> = OpSuccessJson<K> extends { data: infer D }
  ? D
  : OpSuccessJson<K>;

/** Extract the element type `T` from list or paginated `{ data: T[] | null }` envelopes. */
export type OpListItem<K extends keyof operations> = OpSuccessJson<K> extends {
  data: (infer Item)[] | null;
}
  ? Item
  : OpSuccessJson<K> extends { data: (infer Item)[] }
    ? Item
    : never;

/** Extract supported HTTP methods for a given OpenAPI path template. */
export type PathMethod<P extends keyof paths> = {
  [M in 'get' | 'post' | 'put' | 'patch' | 'delete' | 'head' | 'options']: paths[P][M] extends
    | undefined
    | never
    ? never
    : M;
}['get' | 'post' | 'put' | 'patch' | 'delete' | 'head' | 'options'];

/** Extract the operation definition for a `(path, method)` pair. */
export type PathOperation<P extends keyof paths, M extends PathMethod<P>> = NonNullable<
  paths[P][M]
>;
