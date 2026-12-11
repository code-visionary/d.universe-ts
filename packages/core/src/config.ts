export type UniverseEnvironment = 'production' | 'staging';

export const UNIVERSES: Readonly<Record<UniverseEnvironment, string>> = Object.freeze({
  production: 'https://management.vaidapp.com.br',
  staging: 'https://management.dgas.app',
});

export interface BaseUrlOptions {
  /** Target d. Universe environment preset (defaults to `'production'`). */
  readonly environment?: UniverseEnvironment;
  /** Explicit base URL override (e.g. local development, proxy, or mock test server). */
  readonly baseUrl?: string;
}

/**
 * Resolve the d. Universe API base URL from an explicit override or environment preset.
 * Trailing slashes are stripped so callers can safely join paths starting with `/`.
 */
export function resolveBaseUrl(options?: BaseUrlOptions): string {
  if (options?.baseUrl !== undefined) {
    const trimmed = options.baseUrl.trim();
    if (trimmed.length === 0) {
      throw new TypeError('baseUrl must be a non-empty http(s) URL.');
    }

    let parsed: URL;
    try {
      parsed = new URL(trimmed);
    } catch {
      throw new TypeError(
        `Invalid baseUrl: "${options.baseUrl}". Expected an absolute http(s) URL.`,
      );
    }

    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      throw new TypeError(
        `Invalid baseUrl protocol "${parsed.protocol}". Expected "https:" or "http:".`,
      );
    }

    return trimmed.replace(/\/+$/, '');
  }

  const environment = options?.environment ?? 'production';
  const preset = UNIVERSES[environment];
  if (!preset) {
    throw new TypeError(
      `Unknown d. Universe environment "${String(environment)}". Expected "production" or "staging".`,
    );
  }

  return preset;
}
