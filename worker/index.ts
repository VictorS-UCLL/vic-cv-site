// THE BACKUP. Runs at Cloudflare, between the visitor and my laptop. The page still comes from vicLab first.
// Only when that gives no answer, the visitor gets the copy that is stored here.

interface Env {
  /** The files in site/, a copy of what is in the container image. */
  COPY: { fetch(request: Request): Promise<Response> };
}

/** Longer than this is no answer. Without it, a visitor would wait more than a minute for a laptop that hangs. */
const PATIENCE = 5000;

/** The same as in nginx.conf, because that isn't there to add them. index.test.ts compares the two. */
export const HEADERS = {
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; object-src 'none'; base-uri 'self'; form-action 'none'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
};

export default {
  async fetch(request: Request, env: Env, context: { passThroughOnException(): void }): Promise<Response> {
    // If there is a mistake in this file, Cloudflare acts as if the file isn't there.
    context.passThroughOnException();
    // Files in _astro/ have a piece of their contents in their name, so the copy is the same file. But vicLab can be a
    // version behind, and then its page asks for files that aren't in the copy. Those come from vicLab.
    if (new URL(request.url).pathname.startsWith('/_astro/')) {
      const file = await env.COPY.fetch(request);
      if (file.status !== 404) return file;
    }
    return (await askVicLab(request)) ?? (await useCopy(request, env));
  },
};

/** Returns null when vicLab is down. */
async function askVicLab(request: Request): Promise<Response | null> {
  const patience = new AbortController();
  const timer = setTimeout(() => patience.abort(), PATIENCE);
  try {
    const answer = await fetch(request, { signal: patience.signal });
    // 530: Cloudflare finds no tunnel, so the laptop is off or has no internet. 502: the tunnel is there, but the
    // website isn't. The website itself only hands out files, so it has no errors of its own that start with a 5.
    return answer.status >= 500 ? null : answer;
  } catch {
    return null;
  } finally {
    clearTimeout(timer); // only for the wait until it answers, not for a slow download after that
  }
}

async function useCopy(request: Request, env: Env): Promise<Response> {
  // A new request, without the question "is my old version still good?". That was about the page from vicLab.
  const file = await env.COPY.fetch(new Request(request.url, { method: request.method }));
  const headers = new Headers(file.headers);
  for (const [name, value] of Object.entries(HEADERS)) headers.set(name, value);
  // Never kept, so the real page is back as soon as vicLab is. no-transform: see nginx.conf.
  headers.set('Cache-Control', 'no-store, no-transform');
  headers.delete('ETag');
  if (!file.headers.get('Content-Type')?.startsWith('text/html')) return new Response(file.body, { status: file.status, headers });

  // The page looks at this class to know that it is the backup copy.
  const page = (await file.text()).replace('<html ', '<html class="from-backup" ');
  return new Response(page, { status: file.status, headers });
}
