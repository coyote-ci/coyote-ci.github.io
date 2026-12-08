import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import {
  readSnapshot,
  releasesUrl,
  syncReleases,
  validateSnapshot,
} from './releases.ts';

const api = 'https://api.github.com/repos/coyote-ci/coyote-ci/releases';
const first = `${api}?per_page=100&page=1`;
const second = `${api}?per_page=100&page=2`;

function record(
  id: number,
  tag: string,
  overrides: Record<string, unknown> = {},
) {
  return {
    id,
    tag_name: tag,
    name: tag,
    published_at: '2026-01-01T00:00:00Z',
    html_url: `${releasesUrl}/tag/${tag}`,
    draft: false,
    prerelease: false,
    ...overrides,
  };
}

function mock(...responses: (Response | Error)[]): typeof fetch {
  return async () => {
    const response = responses.shift();
    if (response instanceof Error) throw response;
    assert.ok(response, 'Unexpected GitHub request');
    return response;
  };
}

const absent = () => new Response(null, { status: 404 });

async function snapshotFile(context: TestContext) {
  const root = await mkdtemp(join(tmpdir(), 'coyote-releases-'));
  context.after(() => rm(root, { recursive: true, force: true }));
  return join(root, 'releases.json');
}

test('syncs empty inventory and does not replace identical output', async (context) => {
  const file = await snapshotFile(context);
  assert.equal(
    await syncReleases(file, mock(Response.json([]), absent())),
    true,
  );
  assert.deepEqual(await readSnapshot(file), {
    latestStableTag: null,
    releases: [],
  });
  const before = await stat(file, { bigint: true });
  assert.equal(
    await syncReleases(file, mock(Response.json([]), absent())),
    false,
  );
  const after = await stat(file, { bigint: true });
  assert.equal(after.ino, before.ino);
  assert.equal(after.mtimeNs, before.mtimeNs);
});

test('follows GitHub designation and orders mixed history by publication then tag', async (context) => {
  const file = await snapshotFile(context);
  const designated = record(1, 'v1', { name: '  First stable  ' });
  const newest = record(2, 'v9', {
    published_at: '2026-02-02T00:00:00Z',
    name: ' ',
  });
  const preview = record(3, 'v2-preview', { prerelease: true, name: null });
  const draft = record(4, 'draft', { draft: true, published_at: null });
  const inventory = [preview, newest, draft, designated];
  await syncReleases(
    file,
    mock(Response.json(inventory), Response.json(designated)),
  );
  const snapshot = await readSnapshot(file);
  assert.equal(snapshot.latestStableTag, 'v1');
  assert.deepEqual(
    snapshot.releases.map(({ tag, name, prerelease }) => [
      tag,
      name,
      prerelease,
    ]),
    [
      ['v9', undefined, false],
      ['v1', 'First stable', false],
      ['v2-preview', undefined, true],
    ],
  );
  assert.equal(
    await syncReleases(
      file,
      mock(Response.json(inventory.reverse()), Response.json(designated)),
    ),
    false,
  );
});

test('follows only the canonical GitHub pagination endpoint', async (context) => {
  const file = await snapshotFile(context);
  const urls: string[] = [];
  const respond = mock(
    Response.json([record(1, 'v1')], {
      headers: {
        Link: `<https://api.github.com/repositories/1185560385/releases?page=2&per_page=100>; rel="next", <${second}>; rel="last"`,
      },
    }),
    Response.json([record(2, 'v2')], {
      headers: { Link: `<${first}>; rel="prev"` },
    }),
    absent(),
  );
  await syncReleases(file, (url, options) => {
    urls.push(String(url));
    assert.equal(options?.redirect, 'error');
    assert.ok(options?.signal);
    return respond(url, options);
  });
  assert.deepEqual(urls, [first, second, `${api}/latest`]);
  assert.deepEqual(
    (await readSnapshot(file)).releases.map(({ tag }) => tag),
    ['v1', 'v2'],
  );
});

test('does not replace the previous snapshot on network failure', async (context) => {
  const file = await snapshotFile(context);
  await writeFile(file, '{"latestStableTag":null,"releases":[]}\n');
  const before = await readFile(file, 'utf8');
  await assert.rejects(
    syncReleases(file, mock(new Error('connection reset'))),
    /Could not fetch GitHub releases.*connection reset/,
  );
  assert.equal(await readFile(file, 'utf8'), before);
});

test('offline validation rejects an inconsistent designation', () => {
  assert.throws(
    () => validateSnapshot({ latestStableTag: 'v1', releases: [] }),
    /must identify a stable release/,
  );
});

test('keeps stable and prerelease inventories unfeatured without a designation', async (context) => {
  const file = await snapshotFile(context);
  for (const prerelease of [true, false]) {
    await syncReleases(
      file,
      mock(Response.json([record(1, 'v1', { prerelease })]), absent()),
    );
    const snapshot = await readSnapshot(file);
    assert.equal(snapshot.latestStableTag, null);
    assert.equal(snapshot.releases[0]?.prerelease, prerelease);
    assert.equal(snapshot.releases[0]?.name, undefined);
  }
});

function pageLink(target: string) {
  return Response.json([], { headers: { Link: `<${target}>; rel="next"` } });
}

test('invalid or incomplete refreshes preserve the existing snapshot', async (context) => {
  const valid = record(1, 'v1');
  const inventory = () => Response.json([valid]);
  const failures: [string, (Response | Error)[], RegExp][] = [
    ['list 404', [absent()], /HTTP 404/],
    [
      'latest 500',
      [inventory(), new Response(null, { status: 500 })],
      /HTTP 500/,
    ],
    [
      'rate limit',
      [new Response(null, { status: 429, headers: { 'Retry-After': '30' } })],
      /rate limit.*Retry-After: 30/,
    ],
    [
      'quota exhausted',
      [
        new Response(null, {
          status: 403,
          headers: { 'X-RateLimit-Remaining': '0', 'X-RateLimit-Reset': '123' },
        }),
      ],
      /rate limit.*reset.*123/,
    ],
    [
      'later page error',
      [pageLink(second), new Response(null, { status: 502 })],
      /HTTP 502/,
    ],
    [
      'third-party link',
      [pageLink('https://example.com/?per_page=100&page=2')],
      /pagination URL/,
    ],
    [
      'another numeric repository',
      [
        pageLink(
          'https://api.github.com/repositories/1/releases?per_page=100&page=2',
        ),
      ],
      /pagination URL/,
    ],
    [
      'unexpected query',
      [pageLink(`${second}&unexpected=1`)],
      /pagination URL/,
    ],
    [
      'malformed link',
      [Response.json([], { headers: { Link: 'not a link' } })],
      /pagination header/,
    ],
    [
      'repeated link',
      [pageLink(second), pageLink(`${api}?page=1&per_page=100`)],
      /Repeated/,
    ],
    [
      'bad JSON',
      [new Response('not JSON')],
      /Could not read release inventory/,
    ],
    ['bad array', [Response.json({})], /Expected an array/],
    ['duplicate ID', [Response.json([valid, record(1, 'v2')])], /Duplicate/],
    ['duplicate tag', [Response.json([valid, record(2, 'v1')])], /Duplicate/],
    [
      'invalid timestamp',
      [
        Response.json([
          record(1, 'v1', { published_at: '2026-02-30T00:00:00Z' }),
        ]),
      ],
      /publication timestamp/,
    ],
    [
      'wrong URL repository',
      [
        Response.json([
          record(1, 'v1', {
            html_url: 'https://github.com/example/coyote-ci/releases/tag/v1',
          }),
        ]),
      ],
      /release URL/,
    ],
    [
      'wrong URL tag',
      [Response.json([record(1, 'v1', { html_url: `${releasesUrl}/tag/v2` })])],
      /release URL/,
    ],
    [
      'wrong ID',
      [inventory(), Response.json(record(2, 'v1'))],
      /does not match/,
    ],
    [
      'wrong tag',
      [inventory(), Response.json(record(1, 'v2'))],
      /does not match/,
    ],
    [
      'designated prerelease',
      [inventory(), Response.json({ ...valid, prerelease: true })],
      /does not match/,
    ],
    [
      'inventory prerelease',
      [Response.json([{ ...valid, prerelease: true }]), Response.json(valid)],
      /must identify a stable release/,
    ],
    [
      'designated draft',
      [inventory(), Response.json({ ...valid, draft: true })],
      /does not match/,
    ],
  ];
  const file = await snapshotFile(context);
  await syncReleases(file, mock(inventory(), Response.json(valid)));
  const before = await readFile(file, 'utf8');
  for (const [label, responses, error] of failures) {
    await assert.rejects(syncReleases(file, mock(...responses)), error, label);
    assert.equal(await readFile(file, 'utf8'), before, label);
  }
});

test('offline validation checks structure, metadata, duplicate tags and ordering', () => {
  const older = {
    tag: 'v1',
    url: `${releasesUrl}/tag/v1`,
    publishedAt: '2026-01-01T00:00:00Z',
    prerelease: false,
  };
  const newer = {
    ...older,
    tag: 'v2',
    url: `${releasesUrl}/tag/v2`,
    publishedAt: '2026-02-01T00:00:00Z',
  };
  const cases: [unknown, RegExp][] = [
    [null, /metadata object/],
    [{ releases: [] }, /snapshot structure/],
    [
      { latestStableTag: null, releases: [], fetchedAt: '' },
      /Unexpected field/,
    ],
    [{ latestStableTag: null, releases: [older, older] }, /Duplicate/],
    [{ latestStableTag: null, releases: [older, newer] }, /publication order/],
    [
      {
        latestStableTag: null,
        releases: [{ ...older, url: `${older.url}?bad=1` }],
      },
      /release URL/,
    ],
    [
      {
        latestStableTag: null,
        releases: [{ ...older, publishedAt: '2026-01-01' }],
      },
      /publication timestamp/,
    ],
    [
      { latestStableTag: null, releases: [{ ...older, prerelease: 'false' }] },
      /prerelease status/,
    ],
    [
      { latestStableTag: null, releases: [{ ...older, tag: '' }] },
      /release tag/,
    ],
    [
      { latestStableTag: null, releases: [{ ...older, name: 123 }] },
      /release name/,
    ],
  ];
  for (const [value, error] of cases)
    assert.throws(() => validateSnapshot(value), error);
  assert.equal(
    validateSnapshot({ latestStableTag: 'v1', releases: [newer, older] })
      .latestStableTag,
    'v1',
  );
});
