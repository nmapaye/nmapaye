import type { APIRoute } from 'astro';
import { getPublishedWriting } from '../data/writing';

const xmlEntities: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&apos;',
};

export const GET: APIRoute = async ({ site }) => {
  const posts = await getPublishedWriting();
  const paths = ['/', '/about/', '/writing/', ...posts.map(({ slug }) => `/writing/${slug}/`).sort()];
  const urls = paths.map((path) => {
    const url = new URL(path, site).href.replace(/[&<>"']/g, (character) => xmlEntities[character]);
    return `  <url><loc>${url}</loc></url>`;
  });

  return new Response([
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls,
    '</urlset>',
    '',
  ].join('\n'), { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
