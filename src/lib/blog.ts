import rss from '@astrojs/rss';
import { z } from 'astro/zod';

const nonblank = z.string().trim().min(1);

export const blogSchema = z.strictObject({
  title: nonblank,
  description: nonblank,
  author: nonblank,
  publishedAt: z.iso.date(),
  slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  tags: z.array(nonblank).default([]),
  draft: z.boolean().default(true),
});

type BlogEntry = { id: string; data: z.infer<typeof blogSchema> };

export function selectPublished<Entry extends BlogEntry>(
  entries: readonly Entry[],
  cutoff: string,
): Entry[] {
  const bySlug = new Map<string, string>();
  for (const { id, data } of entries) {
    const previous = bySlug.get(data.slug);
    if (previous !== undefined) {
      throw new Error(
        `Duplicate blog slug "${data.slug}": ${previous} and ${id}`,
      );
    }
    bySlug.set(data.slug, id);
  }

  return entries
    .filter(({ data }) => !data.draft && data.publishedAt <= cutoff)
    .sort(({ data: left }, { data: right }) => {
      if (left.publishedAt !== right.publishedAt) {
        return left.publishedAt > right.publishedAt ? -1 : 1;
      }
      return left.slug < right.slug ? -1 : 1;
    });
}

export const blogPath = '/blog/';
export const feedPath = '/blog/rss.xml';
export const feedTitle = 'Coyote CI Engineering Blog';
export const blogDescription =
  'Architecture, engineering decisions, and lessons from building an open-source CI platform.';

export function articlePath(slug: string): string {
  return `${blogPath}${slug}/`;
}

export function utcDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

const dateFormatter = new Intl.DateTimeFormat('en', {
  dateStyle: 'long',
  timeZone: 'UTC',
});

export function formatPublicationDate(date: string): string {
  return dateFormatter.format(new Date(date));
}

export function createBlogFeed(entries: readonly BlogEntry[], site: URL) {
  return rss({
    title: feedTitle,
    description: blogDescription,
    site: new URL(blogPath, site),
    xmlns: {
      atom: 'http://www.w3.org/2005/Atom',
      dc: 'http://purl.org/dc/elements/1.1/',
    },
    customData: `<language>en</language><atom:link href="${new URL(feedPath, site)}" rel="self" type="application/rss+xml" />`,
    items: entries.map(({ data }) => ({
      title: data.title,
      description: data.description,
      link: new URL(articlePath(data.slug), site).href,
      pubDate: new Date(data.publishedAt),
      categories: data.tags,
      customData: `<dc:creator>${data.author.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')}</dc:creator>`,
    })),
  });
}
