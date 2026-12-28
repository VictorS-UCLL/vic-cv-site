import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import worker, { HEADERS } from './index';

const PAGE = '<!DOCTYPE html><html lang="en"><body>My CV</body></html>';
const env = {
  COPY: {
    fetch: async ({ url }: Request) =>
      new URL(url).pathname === '/'
        ? new Response(PAGE, { headers: { 'Content-Type': 'text/html; charset=utf-8', ETag: '"copy"' } })
        : new Response(null, { status: 404 }),
  },
};
const visit = (path = '/') => worker.fetch(new Request(`https://vic-lab.dev${path}`), env, { passThroughOnException() {} });
const vicLab = vi.fn<typeof fetch>();

beforeEach(() => vi.stubGlobal('fetch', vicLab));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('the backup', () => {
  test('stays out of the way while vicLab answers', async () => {
    const answer = new Response(PAGE);
    vicLab.mockResolvedValue(answer);
    expect(await visit()).toBe(answer);
  });

  test('also leaves a page that does not exist to vicLab', async () => {
    vicLab.mockResolvedValue(new Response('Not found', { status: 404 }));
    expect(await (await visit('/nothing')).text()).toBe('Not found');
  });

  test.each([530, 502, 503, 522, 524])('gives the copy when Cloudflare says %i', async (status) => {
    vicLab.mockResolvedValue(new Response('error code: 1033', { status }));
    const answer = await visit();
    expect(answer.status).toBe(200);
    expect(await answer.text()).toContain('<html class="from-backup" lang="en">');
  });

  test('gives the copy when there is no connection at all', async () => {
    vicLab.mockRejectedValue(new TypeError('Network connection lost'));
    expect(await (await visit()).text()).toContain('from-backup');
  });

  test('stops waiting after 5 seconds', async () => {
    vi.useFakeTimers();
    vicLab.mockImplementation(
      (_, init) => new Promise((_, reject) => init!.signal!.addEventListener('abort', () => reject(new Error('stopped')))),
    );
    const answer = visit();
    await vi.advanceTimersByTimeAsync(5000);
    expect(await (await answer).text()).toContain('from-backup');
  });

  test('is never kept by the browser, so the real page comes back by itself', async () => {
    vicLab.mockResolvedValue(new Response(null, { status: 530 }));
    const { headers } = await visit();
    expect(headers.get('Cache-Control')).toBe('no-store, no-transform');
    expect(headers.get('ETag')).toBeNull();
  });

  test('is as strict about what the page may load as nginx.conf', () => {
    const nginx = readFileSync(new URL('../nginx.conf', import.meta.url), 'utf8');
    for (const [name, value] of Object.entries(HEADERS)) expect(nginx).toMatch(new RegExp(`add_header ${name} "?${escape(value)}"? always;`));
  });
});

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
