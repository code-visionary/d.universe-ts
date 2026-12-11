import type {
  HttpMethod,
  QueryParams,
  RequestOptions,
  TransportRequest,
} from '@code-visionary/d-universe-core';
import type { PathMethod, PathOperation, paths } from '../types.js';
import { BaseResource } from './base.js';

type OperationPathParams<Op> = Op extends { parameters: { path: infer P } } ? P : never;
type OperationQueryParams<Op> = Op extends { parameters: { query?: infer Q } } ? Q : never;
type OperationBody<Op> = Op extends { requestBody: { content: infer C } }
  ? C[keyof C]
  : Op extends { requestBody?: { content: infer C } }
    ? C[keyof C] | undefined
    : undefined;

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

export type TypedRawRequestOptions<
  P extends keyof paths,
  M extends PathMethod<P>,
> = RequestOptions & {
  readonly pathParams?: OperationPathParams<PathOperation<P, M>>;
  readonly query?: OperationQueryParams<PathOperation<P, M>> & QueryParams;
  readonly body?: OperationBody<PathOperation<P, M>>;
  readonly contentType?: TransportRequest['contentType'];
  readonly responseType?: TransportRequest['responseType'];
  readonly auth?: boolean;
};

function interpolatePath(template: string, pathParams?: Record<string, unknown>): string {
  return template.replace(/\{([^}]+)\}/g, (_match, key: string) => {
    const value = pathParams?.[key];
    if (value === undefined || value === null) {
      throw new TypeError(`Missing required path parameter "${key}" for "${template}".`);
    }
    return encodeURIComponent(String(value));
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
    options?: TypedRawRequestOptions<P, M>,
  ): Promise<OperationResponse<PathOperation<P, M>>> {
    const resolvedPath = interpolatePath(
      String(path),
      options?.pathParams as Record<string, unknown> | undefined,
    );
    return this.transport.request<OperationResponse<PathOperation<P, M>>>({
      signal: options?.signal,
      timeoutMs: options?.timeoutMs,
      headers: options?.headers,
      idempotencyKey: options?.idempotencyKey,
      idempotent: options?.idempotent,
      maxRetries: options?.maxRetries,
      method: String(method).toUpperCase() as HttpMethod,
      path: resolvedPath,
      query: options?.query,
      body: options?.body,
      contentType: options?.contentType,
      responseType: options?.responseType,
      auth: options?.auth,
    });
  }

  /** Execute an untyped request against any arbitrary path (e.g. brand-new API endpoints). */
  fetch<T = unknown>(request: TransportRequest): Promise<T> {
    return this.transport.request<T>(request);
  }
}
