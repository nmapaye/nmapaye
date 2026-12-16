function isHtmlNavigation(request) {
  const mode = request.headers.get('Sec-Fetch-Mode');
  if (mode) return mode === 'navigate';

  return (request.headers.get('Accept') ?? '').split(',').some((entry) => {
    const [type, ...parameters] = entry.trim().toLowerCase().split(';');
    const quality = parameters.find((value) => value.trim().startsWith('q='));
    return type.trim() === 'text/html' && (!quality || Number(quality.trim().slice(2)) > 0);
  });
}

const worker = {
  async fetch(request, env) {
    const url = new URL(request.url);
    const lastPathSegment = url.pathname.split('/').at(-1);
    const isRead = request.method === 'GET' || request.method === 'HEAD';

    if (isRead && !lastPathSegment?.includes('.')) {
      url.pathname += url.pathname.endsWith('/') ? 'index.html' : '/index.html';
    }

    const asset = url.href === request.url ? request : new Request(url, request);
    const response = await env.ASSETS.fetch(asset);

    if (response.status !== 404 || !isRead || !isHtmlNavigation(request)) return response;

    const fallbackUrl = new URL('/404.html', request.url);
    const fallback = await env.ASSETS.fetch(new Request(fallbackUrl, { method: request.method }));
    if (!fallback.ok) return response;

    return new Response(request.method === 'HEAD' ? null : fallback.body, {
      status: 404,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'Vary': 'Accept, Sec-Fetch-Mode',
      },
    });
  },
};

export default worker;
