import {
  OAuthTokenManager,
  type TokenProvider,
  Transport,
  type UniverseEnvironment,
  resolveBaseUrl,
  verifyWebhook,
} from '@code-visionary/d-universe-core';
import { AgendasResource } from './resources/agendas.js';
import { CatalogResource } from './resources/catalog.js';
import { ClientsResource } from './resources/clients.js';
import { ExternalRefsResource } from './resources/external-refs.js';
import { FinanceResource } from './resources/finance.js';
import { FulfillmentsResource } from './resources/fulfillments.js';
import { HubsResource } from './resources/hubs.js';
import { OAuthResource } from './resources/oauth.js';
import { OrdersResource } from './resources/orders.js';
import { RawResource } from './resources/raw.js';
import { SettingsResource } from './resources/settings.js';
import { StockResource } from './resources/stock.js';

export interface DUniverseBaseOptions {
  /** Target d. Universe environment preset (defaults to `'production'`). */
  readonly environment?: UniverseEnvironment;
  /** Explicit base URL override (e.g. local development, proxy, or mock test server). */
  readonly baseUrl?: string;
  /** Optional RFC 6749 OAuth `scope` downscoping. */
  readonly scopes?: string | readonly string[];
  /** Maximum transient retries for safe or idempotent requests (default: `2`). */
  readonly maxRetries?: number;
  /** Default per-attempt HTTP timeout in milliseconds (default: `30_000`). */
  readonly timeoutMs?: number;
  /** Proactive OAuth token refresh lead time in seconds (default: `60`). */
  readonly refreshBufferSeconds?: number;
  /** Custom User-Agent header value. */
  readonly userAgent?: string;
  /** Extra default headers sent on every API request. */
  readonly defaultHeaders?: Readonly<Record<string, string>>;
  /** Custom `fetch` implementation (defaults to `globalThis.fetch`). */
  readonly fetch?: typeof globalThis.fetch;
  /** Deterministic epoch-millisecond clock for testing. */
  readonly clock?: () => number;
  /** Injectable sleep function for deterministic retry tests. */
  readonly sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
  /** Injectable random source `[0, 1)` for deterministic jitter tests. */
  readonly random?: () => number;
}

export interface DUniverseClientCredentialsOptions extends DUniverseBaseOptions {
  readonly clientId: string;
  readonly clientSecret: string;
  readonly tokenProvider?: never;
  readonly auth?: never;
}

export interface DUniverseTokenProviderOptions extends DUniverseBaseOptions {
  readonly tokenProvider: TokenProvider;
  readonly clientId?: never;
  readonly clientSecret?: never;
  readonly auth?: never;
}

export interface DUniverseUnauthenticatedOptions extends DUniverseBaseOptions {
  /** Explicitly construct an unauthenticated client (for public endpoints such as `oauth.getJwks()`). */
  readonly auth: 'none';
  readonly clientId?: never;
  readonly clientSecret?: never;
  readonly tokenProvider?: never;
}

export type DUniverseOptions =
  | DUniverseClientCredentialsOptions
  | DUniverseTokenProviderOptions
  | DUniverseUnauthenticatedOptions;

/**
 * Official TypeScript SDK client for **d. Universe** covering all 122 Integration-callable
 * operations across 9 public API tags plus Standard Webhooks verification.
 */
export class DUniverse {
  /** Standard Webhooks verification utilities (`DUniverse.webhooks.verify(...)`). */
  static readonly webhooks = Object.freeze({
    verify: verifyWebhook,
  });

  readonly baseUrl: string;
  readonly orders: OrdersResource;
  readonly stock: StockResource;
  readonly externalRefs: ExternalRefsResource;
  readonly catalog: CatalogResource;
  readonly fulfillments: FulfillmentsResource;
  readonly agendas: AgendasResource;
  readonly hubs: HubsResource;
  readonly settings: SettingsResource;
  readonly clients: ClientsResource;
  readonly finance: FinanceResource;
  readonly oauth: OAuthResource;
  readonly raw: RawResource;

  readonly #transport: Transport;

  constructor(options: DUniverseOptions) {
    this.baseUrl = resolveBaseUrl({
      environment: options.environment,
      baseUrl: options.baseUrl,
    });

    let tokenProvider: TokenProvider | undefined;
    if ('tokenProvider' in options && options.tokenProvider !== undefined) {
      tokenProvider = options.tokenProvider;
    } else if ('clientId' in options && options.clientId !== undefined) {
      tokenProvider = new OAuthTokenManager({
        baseUrl: this.baseUrl,
        clientId: options.clientId,
        clientSecret: options.clientSecret,
        scopes: options.scopes,
        refreshBufferSeconds: options.refreshBufferSeconds,
        timeoutMs: options.timeoutMs,
        userAgent: options.userAgent,
        fetch: options.fetch,
        clock: options.clock,
      });
    } else if (!('auth' in options && options.auth === 'none')) {
      throw new TypeError(
        'DUniverse requires `{ clientId, clientSecret }`, `{ tokenProvider }`, or `{ auth: "none" }`.',
      );
    }

    this.#transport = new Transport({
      baseUrl: this.baseUrl,
      tokenProvider,
      maxRetries: options.maxRetries,
      timeoutMs: options.timeoutMs,
      userAgent: options.userAgent,
      defaultHeaders: options.defaultHeaders,
      fetch: options.fetch,
      clock: options.clock,
      sleep: options.sleep,
      random: options.random,
    });

    this.orders = new OrdersResource(this.#transport);
    this.stock = new StockResource(this.#transport);
    this.externalRefs = new ExternalRefsResource(this.#transport);
    this.catalog = new CatalogResource(this.#transport, options.fetch);
    this.fulfillments = new FulfillmentsResource(this.#transport);
    this.agendas = new AgendasResource(this.#transport);
    this.hubs = new HubsResource(this.#transport);
    this.settings = new SettingsResource(this.#transport);
    this.clients = new ClientsResource(this.#transport);
    this.finance = new FinanceResource(this.#transport);
    this.oauth = new OAuthResource(this.#transport);
    this.raw = new RawResource(this.#transport);
  }
}
