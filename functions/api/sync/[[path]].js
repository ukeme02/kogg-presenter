// Keep browser authentication and text sync on the Presenter origin.
const supabase = 'https://ibzbtthorsjtkvlmzsps.supabase.co';
const routes = new Map([
  ['/auth/v1/signup', ['POST']],
  ['/auth/v1/token', ['POST']],
  ['/auth/v1/user', ['GET', 'PUT']],
  ['/auth/v1/logout', ['POST']],
  ['/auth/v1/recover', ['POST']],
  ['/rest/v1/libraries', ['GET', 'HEAD', 'POST', 'PATCH']],
  ['/rest/v1/community_members', ['GET', 'HEAD']],
  ['/rest/v1/community_packs', ['GET', 'HEAD', 'POST', 'PATCH']],
  ['/rest/v1/community_resources', ['GET', 'HEAD', 'POST', 'PATCH']],
  ['/rest/v1/community_catalog', ['GET', 'HEAD']],
  ['/rest/v1/community_inbox', ['GET', 'HEAD']],
  ['/rest/v1/rpc/community_activity', ['POST']],
  ['/rest/v1/rpc/submit_guest_pack', ['POST']],
]);
const requestHeaders = [
  'accept', 'apikey', 'authorization', 'content-type', 'prefer', 'range', 'range-unit',
  'x-client-info', 'x-supabase-api-version', 'x-idempotency-key',
];
const responseHeaders = [
  'content-type', 'content-range', 'range-unit', 'retry-after', 'x-sb-error-code',
  'x-supabase-api-version',
];
const error = (message, status) => Response.json({message}, {
  status, headers: {'Cache-Control': 'no-store'},
});

function copyHeaders(source, allowed) {
  const headers = new Headers();
  for (const key of allowed) {
    const value = source.get(key);
    if (value !== null) headers.set(key, value);
  }
  return headers;
}

export async function onRequest({request}) {
  const url = new URL(request.url);
  const route = url.pathname.slice('/api/sync'.length);
  const methods = routes.get(route);
  if (!methods) return error('Sync endpoint unavailable.', 404);
  if (!methods.includes(request.method)) return error('Sync method unavailable.', 405);
  const origin = request.headers.get('Origin');
  if ((origin && origin !== url.origin) || request.headers.get('Sec-Fetch-Site') === 'cross-site') {
    return error('Open Presenter to connect to Sync.', 403);
  }
  if (!request.headers.has('apikey')) return error('Sync requires a public project key.', 401);
  const options = {
    method: request.method,
    headers: copyHeaders(request.headers, requestHeaders),
    redirect: 'manual',
    cache: 'no-store',
    signal: AbortSignal.timeout(route==='/rest/v1/rpc/submit_guest_pack'?42000:18000),
  };
  if (request.body) {
    options.body = request.body;
    options.duplex = 'half';
  }
  try {
    const response = await fetch(supabase + route + url.search, options);
    if (response.status >= 300 && response.status < 400) return error('Sync is temporarily unavailable.', 502);
    const type = response.headers.get('Content-Type') || '';
    if (response.body && !/^application\/(?:[\w.-]+\+)?json\b/i.test(type)) {
      return error('Sync is temporarily unavailable.', 502);
    }
    const headers = copyHeaders(response.headers, responseHeaders);
    headers.set('Cache-Control', 'no-store');
    headers.set('X-Content-Type-Options', 'nosniff');
    return new Response(response.body, {status: response.status, headers});
  } catch {
    return error('Could not reach Sync. Please try again.', 503);
  }
}
