import { describe, expect, it } from 'vitest';
import { UNIVERSES, resolveBaseUrl } from '../src/config.js';

describe('config / resolveBaseUrl', () => {
  it('exposes production and staging environment presets', () => {
    expect(UNIVERSES.production).toBe('https://management.vaidapp.com.br');
    expect(UNIVERSES.staging).toBe('https://management.dgas.app');
  });

  it('defaults to production when called without options', () => {
    expect(resolveBaseUrl()).toBe('https://management.vaidapp.com.br');
    expect(resolveBaseUrl({})).toBe('https://management.vaidapp.com.br');
  });

  it('resolves staging environment preset', () => {
    expect(resolveBaseUrl({ environment: 'staging' })).toBe('https://management.dgas.app');
  });

  it('prefers explicit baseUrl and strips trailing slashes', () => {
    expect(resolveBaseUrl({ environment: 'staging', baseUrl: 'http://127.0.0.1:8080///' })).toBe(
      'http://127.0.0.1:8080',
    );
    expect(resolveBaseUrl({ baseUrl: '  https://proxy.example.com/universe/ ' })).toBe(
      'https://proxy.example.com/universe',
    );
  });

  it('rejects empty, malformed, or non-http(s) baseUrl values', () => {
    expect(() => resolveBaseUrl({ baseUrl: '' })).toThrow(TypeError);
    expect(() => resolveBaseUrl({ baseUrl: '   ' })).toThrow(TypeError);
    expect(() => resolveBaseUrl({ baseUrl: 'not-a-url' })).toThrow(TypeError);
    expect(() => resolveBaseUrl({ baseUrl: 'ftp://example.com' })).toThrow(TypeError);
  });

  it('rejects unknown environment names', () => {
    expect(() => resolveBaseUrl({ environment: 'local' as unknown as 'production' })).toThrow(
      TypeError,
    );
  });
});
