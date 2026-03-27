import { describe, it, expect, mock, beforeEach, afterEach } from 'bun:test';

/* We test apiFetchJson and ApiError. Since these only use globalThis.fetch and
   sessionStorage, no jsdom is needed — we mock both. */

beforeEach(() => {
  (globalThis as any).sessionStorage = {
    getItem: () => 'fake-token',
    setItem: () => {},
    removeItem: () => {},
    clear: () => {},
    length: 0,
    key: () => null,
  };
});

afterEach(() => {
  delete (globalThis as any).sessionStorage;
});

describe('apiFetchJson', () => {
  it('returns parsed JSON on success', async () => {
    globalThis.fetch = mock(() =>
      Promise.resolve({
        ok: true,
        status: 200,
        json: () => Promise.resolve({ data: [1, 2, 3] }),
      } as any),
    );

    const { apiFetchJson } = await import('../../src/lib/api.js');
    const result = await apiFetchJson<{ data: number[] }>('/api/test');
    expect(result).toEqual({ data: [1, 2, 3] });
  });

  it('throws ApiError with server message on error response', async () => {
    globalThis.fetch = mock(() =>
      Promise.resolve({
        ok: false,
        status: 400,
        text: () => Promise.resolve(JSON.stringify({ success: false, message: 'Invalid input' })),
      } as any),
    );

    const { apiFetchJson, ApiError } = await import('../../src/lib/api.js');
    try {
      await apiFetchJson('/api/test');
      throw new Error('should have thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(ApiError);
      expect((err as InstanceType<typeof ApiError>).status).toBe(400);
      expect((err as InstanceType<typeof ApiError>).message).toBe('Invalid input');
    }
  });

  it('throws ApiError with fallback message when body is not JSON', async () => {
    globalThis.fetch = mock(() =>
      Promise.resolve({
        ok: false,
        status: 500,
        text: () => Promise.resolve('Internal Server Error'),
      } as any),
    );

    const { apiFetchJson, ApiError } = await import('../../src/lib/api.js');
    try {
      await apiFetchJson('/api/test');
      throw new Error('should have thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(ApiError);
      expect((err as InstanceType<typeof ApiError>).status).toBe(500);
      expect((err as InstanceType<typeof ApiError>).message).toBe('Request failed: 500');
    }
  });

  it('includes details from server error response', async () => {
    globalThis.fetch = mock(() =>
      Promise.resolve({
        ok: false,
        status: 422,
        text: () =>
          Promise.resolve(
            JSON.stringify({ success: false, message: 'Validation', details: { field: 'name' } }),
          ),
      } as any),
    );

    const { apiFetchJson, ApiError } = await import('../../src/lib/api.js');
    try {
      await apiFetchJson('/api/test');
      throw new Error('should have thrown');
    } catch (err) {
      expect((err as InstanceType<typeof ApiError>).details).toEqual({ field: 'name' });
    }
  });
});
