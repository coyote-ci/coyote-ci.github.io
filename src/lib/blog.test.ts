import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  articlePath,
  blogSchema,
  createBlogFeed,
  formatPublicationDate,
  selectPublished,
  utcDate,
} from './blog.ts';

const valid = {
  title: ' Title ',
  description: ' Summary ',
  author: ' Byline ',
  slug: 'example',
  publishedAt: '2024-02-29',
};

function entry(id: string, overrides: Record<string, unknown> = {}) {
  return { id, data: blogSchema.parse({ ...valid, ...overrides }) };
}

test('validates required fields and defaults to draft', () => {
  assert.deepEqual(blogSchema.parse(valid), {
    ...valid,
    title: 'Title',
    description: 'Summary',
    author: 'Byline',
    draft: true,
    tags: [],
  });
  for (const field of Object.keys(valid)) {
    assert.equal(
      blogSchema.safeParse({ ...valid, [field]: undefined }).success,
      false,
      field,
    );
  }
  for (const invalid of [
    { title: ' ' },
    { description: ' ' },
    { author: ' ' },
    { slug: 'Not a slug' },
    { tags: [' '] },
    { draft: 'false' },
    { publishedAt: '2023-02-29' },
    { publishedAt: '2024-04-31' },
    { publishedAt: '2024-2-29' },
    { publishedAt: new Date('2024-02-29') },
    { publishAt: '2024-02-29' },
  ]) {
    assert.equal(blogSchema.safeParse({ ...valid, ...invalid }).success, false);
  }
});

test('publishes explicitly opted-in entries in stable UTC order', () => {
  const entries = [
    entry('z.md', { slug: 'z', draft: false }),
    entry('draft.md', { slug: 'draft', draft: true }),
    entry('older.md', {
      slug: 'older',
      publishedAt: '2024-02-28',
      draft: false,
    }),
    entry('default.md', { slug: 'default' }),
    entry('future.md', {
      slug: 'future',
      publishedAt: '2024-03-01',
      draft: false,
    }),
    entry('a.md', { slug: 'a', draft: false }),
  ];
  const before = utcDate(new Date('2024-02-29T00:30:00+01:00'));
  const after = utcDate(new Date('2024-02-28T23:30:00-01:00'));
  assert.deepEqual(
    selectPublished(entries, before).map(({ id }) => id),
    ['older.md'],
  );
  assert.deepEqual(
    selectPublished(entries, after).map(({ data }) => articlePath(data.slug)),
    ['/blog/a/', '/blog/z/', '/blog/older/'],
  );
  assert.equal(formatPublicationDate(valid.publishedAt), 'February 29, 2024');
});

test('rejects duplicate slugs before filtering unpublished entries', () => {
  assert.throws(
    () =>
      selectPublished(
        [
          entry('draft.md'),
          entry('nested/future.md', {
            publishedAt: '2100-01-01',
            draft: false,
          }),
        ],
        '2024-02-29',
      ),
    /Duplicate blog slug "example": draft\.md and nested\/future\.md/,
  );
});

test('serializes a display byline as escaped creator text and uses canonical links', async () => {
  const site = new URL('https://coyote-ci.com');
  const response = await createBlogFeed(
    [
      entry('post.md', {
        author: 'A & B <editor> > &lt;',
        title: 'A & B <title>',
        description: 'A & B <summary>',
        tags: ['A & B'],
      }),
    ],
    site,
  );
  const xml = await response.text();
  assert.match(
    xml,
    /<dc:creator>A &amp; B &lt;editor&gt; &gt; &amp;lt;<\/dc:creator>/,
  );
  assert.match(xml, /<title>A &amp; B &lt;title&gt;<\/title>/);
  assert.match(xml, /<description>A &amp; B &lt;summary&gt;<\/description>/);
  assert.match(xml, /<category>A &amp; B<\/category>/);
  assert.match(xml, /<link>https:\/\/coyote-ci\.com\/blog\/<\/link>/);
  assert.match(
    xml,
    /<guid isPermaLink="true">https:\/\/coyote-ci\.com\/blog\/example\/<\/guid>/,
  );
  assert.match(xml, /<pubDate>Thu, 29 Feb 2024 00:00:00 GMT<\/pubDate>/);
  assert.doesNotMatch(xml, /<author>|<editor>|<summary>/);
  assert.doesNotMatch(
    await (await createBlogFeed([], site)).text(),
    /<item[\s>]/,
  );
});
