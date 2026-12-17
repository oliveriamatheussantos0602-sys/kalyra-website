// Forwards a request from this Pages site to the KALYRA API hosted on InjectCloud.
// Because the browser only ever talks to *.pages.dev, the login cookie is first-party:
// no CORS, no SameSite=None, and it keeps working with third-party-cookie blocking.
const ALLOWED_METHODS = new Set(['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE']);
const TIMEOUT_MS = 15000;

export async function proxyToApi({ request, env }) {
  const origin = (env.KALYRA_API_ORIGIN || '').replace(/\/+$/, '');
  if (!origin) {
    return Response.json(
      { error: 'KALYRA_API_ORIGIN is not set in the Cloudflare Pages environment variables.' },
      { status: 503 },
    );
  }
  if (!ALLOWED_METHODS.has(request.method)) {
    return Response.json({ error: 'Method not allowed' }, { status: 405 });
  }

  const url = new URL(request.url);
  const headers = new Headers(request.headers);
  headers.set('X-Forwarded-Host', url.host);
  headers.set('X-Forwarded-Proto', 'https');
  // Pass the real visitor IP to the API (overwrites anything the client sent, so it cannot be spoofed
  // through this site). The API needs TRUST_PROXY=2 to read it; without it, rate limits are shared.
  const visitorIp = request.headers.get('cf-connecting-ip');
  if (visitorIp) headers.set('X-Forwarded-For', visitorIp);
  else headers.delete('X-Forwarded-For');
  headers.delete('cf-connecting-ip');

  let upstream;
  try {
    upstream = await fetch(origin + url.pathname + url.search, {
      method: request.method,
      headers,
      body: ['GET', 'HEAD'].includes(request.method) ? undefined : request.body,
      redirect: 'manual', // let the browser follow OAuth redirects itself
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (err) {
    const timedOut = err && (err.name === 'TimeoutError' || err.name === 'AbortError');
    return Response.json({ error: timedOut ? 'API timed out' : 'API unreachable' }, { status: timedOut ? 504 : 502 });
  }

  const response = new Response(upstream.body, upstream);
  response.headers.set('Cache-Control', 'no-store');
  return response;
}
