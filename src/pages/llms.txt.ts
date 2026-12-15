import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import manifest from '../../docs/upstream-docs.json';
import { renderLlmsIndex } from '../lib/llms.ts';

export const GET: APIRoute = async ({ site }) => {
  if (!site)
    throw Error('The canonical Astro site URL is required for llms.txt.');

  const entries = await getCollection('docs');
  return new Response(renderLlmsIndex(site, manifest.pages, entries), {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
};
