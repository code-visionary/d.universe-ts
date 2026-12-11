import type { RequestOptions } from '@code-visionary/d-universe-core';
import type { OpFormBody, OpSuccessJson } from '../types.js';
import { BaseResource } from './base.js';

/** OAuth 2.0 token issuance and Ed25519 JWKS discovery endpoints (2 operations). */
export class OAuthResource extends BaseResource {
  /** Issue a short-lived EdDSA JWT access token using `client_credentials` (`IssueUniverseOAuthToken`). */
  issueToken(
    body: OpFormBody<'IssueUniverseOAuthToken'>,
    options?: RequestOptions,
  ): Promise<OpSuccessJson<'IssueUniverseOAuthToken'>> {
    return this.transport.request({
      ...options,
      method: 'POST',
      path: '/oauth/token',
      body,
      contentType: 'form',
      auth: false,
    });
  }

  /** Retrieve the published Ed25519 JSON Web Key Set (`GetUniverseJWKS`). */
  getJwks(options?: RequestOptions): Promise<OpSuccessJson<'GetUniverseJWKS'>> {
    return this.transport.request({
      ...options,
      method: 'GET',
      path: '/.well-known/jwks.json',
      auth: false,
    });
  }
}
