import type { HttpMethod, RequestOptions, TransportRequest } from '@code-visionary/d-universe-core';
import type { PathMethod, PathOperation, paths } from '../types.js';
import { BaseResource } from './base.js';

type OperationPathParams<Op> = Op extends { parameters: { path: infer P } }
  ? [P] extends [never]
    ? undefined
    : P
  : undefined;

type OperationQueryParams<Op> = Op extends { parameters: { query?: infer Q } } ? Q : never;

type OperationBody<Op> = Op extends { requestBody: { content: infer C } }
  ? C[keyof C]
  : Op extends { requestBody?: { content: infer C } }
    ? C[keyof C] | undefined
    : undefined;

type HasRequiredPathParams<Op> = OperationPathParams<Op> extends undefined ? false : true;
type HasRequiredBody<Op> = Op extends { requestBody: { content: unknown } } ? true : false;

type OperationResponse<Op> = Op extends {
  responses: { 200: { content: { 'application/json': infer R } } };
}
  ? R
  : Op extends { responses: { 201: { content: { 'application/json': infer R } } } }
    ? R
    : Op extends { responses: { 200: { content: { 'text/csv': infer R } } } }
      ? R
      : Op extends { responses: { 204: unknown } }
        ? undefined
        : unknown;

type PathParamsOption<Op> = HasRequiredPathParams<Op> extends true
  ? { readonly pathParams: OperationPathParams<Op> }
  : { readonly pathParams?: never };

type BodyOption<Op> = HasRequiredBody<Op> extends true
  ? { readonly body: OperationBody<Op> }
  : { readonly body?: OperationBody<Op> };

export type TypedRawRequestOptions<
  P extends keyof paths,
  M extends PathMethod<P>,
> = RequestOptions &
  PathParamsOption<PathOperation<P, M>> &
  BodyOption<PathOperation<P, M>> & {
    readonly query?: OperationQueryParams<PathOperation<P, M>>;
    readonly contentType?: TransportRequest['contentType'];
    readonly responseType?: TransportRequest['responseType'];
    readonly auth?: boolean;
  };

type RawRequestArgs<P extends keyof paths, M extends PathMethod<P>> = HasRequiredPathParams<
  PathOperation<P, M>
> extends true
  ? [options: TypedRawRequestOptions<P, M>]
  : HasRequiredBody<PathOperation<P, M>> extends true
    ? [options: TypedRawRequestOptions<P, M>]
    : [options?: TypedRawRequestOptions<P, M>];

function interpolatePath(template: string, pathParams?: Record<string, unknown>): string {
  return template.replace(/\{([^}]+)\}/g, (_match, key: string) => {
    const value = pathParams?.[key];
    if (value === undefined || value === null) {
      throw new TypeError(`Missing required path parameter "${key}" for "${template}".`);
    }
    const str = String(value);
    const trimmed = str.trim();
    if (trimmed.length === 0 || trimmed === '.' || trimmed === '..') {
      throw new TypeError(`Invalid path parameter "${key}": "${str}" for "${template}".`);
    }
    return encodeURIComponent(str);
  });
}

/**
 * Typed escape hatch allowing callers to invoke any OpenAPI path directly (with typed path,
 * query, body, and response inference) or call newly released endpoints via `raw.fetch(...)`.
 */
export class RawResource extends BaseResource {
  /** Execute a typed request against any path & method in the OpenAPI schema. */
  request<P extends keyof paths, M extends PathMethod<P>>(
    method: M,
    path: P,
    ...args: RawRequestArgs<P, M>
  ): Promise<OperationResponse<PathOperation<P, M>>> {
    const options = args[0];
    const pathStr = String(path);
    const resolvedPath = interpolatePath(
      pathStr,
      options?.pathParams as Record<string, unknown> | undefined,
    );
    const isCsv = pathStr.endsWith('.csv');
    const responseType = options?.responseType ?? (isCsv ? 'text' : undefined);
    const headers = isCsv ? { Accept: 'text/csv', ...options?.headers } : options?.headers;

    return this.transport.request<OperationResponse<PathOperation<P, M>>>({
      signal: options?.signal,
      timeoutMs: options?.timeoutMs,
      headers,
      idempotencyKey: options?.idempotencyKey,
      idempotent: options?.idempotent,
      maxRetries: options?.maxRetries,
      method: String(method).toUpperCase() as HttpMethod,
      path: resolvedPath,
      query: this.query(options?.query as object | undefined),
      body: options?.body,
      contentType: options?.contentType,
      responseType,
      auth: options?.auth,
    });
  }

  /** Execute an untyped request against any arbitrary path (e.g. brand-new API endpoints). */
  fetch<T = unknown>(request: TransportRequest): Promise<T> {
    return this.transport.request<T>(request);
  }
}
