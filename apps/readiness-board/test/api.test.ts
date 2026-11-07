import { describe, expect, it, vi } from 'vitest';
import { api, ApiError, safeHref } from '../src/api';

describe('api', () => {
  it('encodes app names in the URL', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}', { status: 200 }));
    await api.getApp('a/b');
    expect(fetchSpy).toHaveBeenCalledWith('/api/v1/apps/a%2Fb', expect.anything());
  });

  it('surfaces the problem detail from error responses', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ detail: 'No application named "x"' }), { status: 404 }),
    );
    await expect(api.getApp('x')).rejects.toEqual(new ApiError(404, 'No application named "x"'));
  });

  it('falls back to a generic message for non-JSON errors', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('<html>bad gateway</html>', { status: 502 }));
    await expect(api.listApps()).rejects.toThrow('Request failed (502)');
  });
});

describe('safeHref', () => {
  it.each([
    ['https://ci.example.com/run/1', 'https://ci.example.com/run/1'],
    ['http://intranet/report', 'http://intranet/report'],
    ['javascript:alert(1)', undefined],
    ['data:text/html,hi', undefined],
    ['not a url', undefined],
    [undefined, undefined],
  ])('%s -> %s', (input, expected) => {
    expect(safeHref(input)).toBe(expected);
  });
});
