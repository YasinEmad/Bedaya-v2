import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiFetchJson } from '../../../src/lib/api.js';

describe('apiFetchJson (Node/Vitest)', () => {
  beforeEach(() => {
    vi.stubGlobal('sessionStorage', {
      getItem: () => 'fake-token',
      setItem: () => {},
      removeItem: () => {},
      clear: () => {},
      length: 0,
      key: () => null,
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('returns parsed JSON on success', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve({ data: [1, 2, 3] }),
      }),
    );
    const result = await apiFetchJson<{ data: number[] }>('/api/test');
    expect(result).toEqual({ data: [1, 2, 3] });
  });

  it('throws ApiError with server message and details', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 422,
        text: () =>
          Promise.resolve(
            JSON.stringify({ success: false, message: 'Validation', details: { field: 'name' } }),
          ),
      }),
    );

    await expect(apiFetchJson('/api/test')).rejects.toBeInstanceOf(ApiError);
    await expect(apiFetchJson('/api/test')).rejects.toMatchObject({
      status: 422,
      message: 'Validation',
      details: { field: 'name' },
    });
  });
});
