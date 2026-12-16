import assert from 'node:assert/strict';
import test from 'node:test';

import worker from '../deployment/sites-worker.mjs';

test('Sites worker resolves Astro directory routes to their index files', async () => {
  const requestedPaths = [];

  for (const { path, method = 'GET' } of [
    { path: '/' },
    { path: '/writing/' },
    { path: '/writing' },
    {
      path: '/writing/aurora-private-caffeine-tracking?ref=portfolio',
      method: 'HEAD',
    },
  ]) {
    await worker.fetch(new Request(`https://portfolio.example${path}`, { method }), {
      ASSETS: {
        fetch(input) {
          const url = new URL(input.url);
          requestedPaths.push(`${url.pathname}${url.search}`);
          return new Response('ok', { status: 200 });
        },
      },
    });
  }

  assert.deepEqual(requestedPaths, [
    '/index.html',
    '/writing/index.html',
    '/writing/index.html',
    '/writing/aurora-private-caffeine-tracking/index.html?ref=portfolio',
  ]);
});

test('Sites worker delegates direct asset requests unchanged', async () => {
  const request = new Request('https://portfolio.example/_astro/index.css');
  const expected = new Response('ok', { status: 200 });
  let received;

  const response = await worker.fetch(request, {
    ASSETS: {
      fetch(input) {
        received = input;
        return expected;
      },
    },
  });

  assert.equal(received, request);
  assert.equal(response, expected);
});

test('Sites worker preserves upstream redirects and errors other than 404', async () => {
  for (const expected of [
    new Response(null, { status: 301, headers: { Location: '/' } }),
    new Response('Unavailable', { status: 503 }),
  ]) {
    const response = await worker.fetch(new Request('https://portfolio.example/writing/', {
      headers: { Accept: 'text/html' },
    }), { ASSETS: { fetch: () => expected } });
    assert.equal(response, expected);
  }
});

test('Sites worker preserves the original 404 when the fallback asset is missing', async () => {
  const original = new Response('Original miss', { status: 404 });
  const response = await worker.fetch(new Request('https://portfolio.example/nope', {
    headers: { 'Sec-Fetch-Mode': 'navigate' },
  }), { ASSETS: {
    fetch(input) {
      return new URL(input.url).pathname === '/404.html' ?
        new Response('Fallback unavailable', { status: 404 }) : original;
    },
  } });
  assert.equal(response, original);
});
