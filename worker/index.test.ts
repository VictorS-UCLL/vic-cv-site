import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import worker, { HEADERS } from './index';

const PAGE = '<!DOCTYPE html><html lang="en"><body>My CV</body></html>';
const env = {
  COPY: {
    fetch: async ({ url }: Request) =>
      new URL(url).pathname === '/'
        ? new Response(PAGE, { headers: { 'Content-Type': 'text/html; charset=utf-8', ETag: '"copy"' } })
        : new Response(null, { status: new URL(url).pathname === '/_astro/in-both.js' ? 200 : 404 }),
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

  test('hands out scripts and styles itself, without asking vicLab', async () => {
    vicLab.mockClear();
    expect((await visit('/_astro/in-both.js')).status).toBe(200);
    expect(vicLab).not.toHaveBeenCalled();
  });

  test('gets a file that only the older version on vicLab has from there', async () => {
    const answer = new Response('old script');
    vicLab.mockResolvedValue(answer);
    expect(await visit('/_astro/older.js')).toBe(answer);
  });

  test('never lets the browser remember that a file is missing', async () => {
    vicLab.mockResolvedValue(new Response(null, { status: 530 }));
    const missing = await visit('/_astro/older.js');
    expect(missing.status).toBe(404);
    expect(missing.headers.get('Cache-Control')).toBe('no-store, no-transform');
  });

  test('is asked for every file, also the ones in _astro/', () => {
    expect(readFileSync(new URL('./wrangler.jsonc', import.meta.url), 'utf8')).toMatch(/"run_worker_first": true/);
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
