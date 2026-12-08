import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { createBlogFeed, selectPublished } from '../../lib/blog.ts';

export const GET: APIRoute = async ({ site }) => {
  if (!site)
    throw new Error(
      'The canonical Astro site URL is required for the blog feed.',
    );

  const articles = selectPublished(
    await getCollection('blog'),
    import.meta.env.BLOG_BUILD_DATE,
  );
  return createBlogFeed(articles, site);
};
