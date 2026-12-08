import {
  mkdir,
  mkdtemp,
  readFile,
  rename,
  rm,
  writeFile,
} from 'node:fs/promises';
import { dirname, join } from 'node:path';

export const releasesUrl = 'https://github.com/coyote-ci/coyote-ci/releases';
const apiUrl = 'https://api.github.com/repos/coyote-ci/coyote-ci/releases';
const paginationAlias =
  'https://api.github.com/repositories/1185560385/releases';

interface Release {
  tag: string;
  name?: string;
  publishedAt: string;
  prerelease: boolean;
  url: string;
}

interface Snapshot {
  latestStableTag: string | null;
  releases: Release[];
}

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw Error('Expected a release metadata object.');
  return value as Record<string, unknown>;
}

function publication(value: unknown): string {
  if (
    typeof value === 'string' &&
    /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(value)
  ) {
    const date = new Date(value);
    if (Number.isFinite(date.getTime())) {
      const canonical = date.toISOString();
      if (value === canonical || value === canonical.replace('.000Z', 'Z'))
        return canonical;
    }
  }
  throw Error(`Invalid release publication timestamp: ${String(value)}`);
}

function release({
  tag,
  name,
  publishedAt,
  prerelease,
  url,
}: Record<string, unknown>): Release {
  if (typeof tag !== 'string' || !tag || /[\s\p{Cc}]/u.test(tag))
    throw Error('Invalid release tag.');
  if (name != null && typeof name !== 'string')
    throw Error(`Invalid release name for ${tag}.`);
  if (typeof prerelease !== 'boolean')
    throw Error(`Invalid prerelease status for ${tag}.`);

  const prefix = `${releasesUrl}/tag/`;
  const encoded = `${prefix}${encodeURIComponent(tag)}`;
  const path = `${prefix}${tag.split('/').map(encodeURIComponent).join('/')}`;
  if (
    typeof url !== 'string' ||
    (url !== encoded && url !== path) ||
    new URL(url).href !== url
  )
    throw Error(`Invalid GitHub release URL for ${tag}.`);

  const displayName = name?.trim();
  return {
    tag,
    ...(displayName && displayName !== tag ? { name: displayName } : {}),
    publishedAt: publication(publishedAt),
    prerelease,
    url,
  };
}

function compare(left: Release, right: Release): number {
  if (left.publishedAt !== right.publishedAt)
    return left.publishedAt > right.publishedAt ? -1 : 1;
  return left.tag < right.tag ? -1 : Number(left.tag > right.tag);
}

function snapshotObject(
  input: unknown,
  keys: string[],
): Record<string, unknown> {
  const value = object(input);
  if (Object.keys(value).some((key) => !keys.includes(key)))
    throw Error('Unexpected field in release snapshot.');
  return value;
}

export function validateSnapshot(input: unknown): Snapshot {
  const { latestStableTag, releases } = snapshotObject(input, [
    'latestStableTag',
    'releases',
  ]);
  if (
    (latestStableTag !== null && typeof latestStableTag !== 'string') ||
    !Array.isArray(releases)
  )
    throw Error('Invalid release snapshot structure.');

  const entries = releases.map((value: unknown) =>
    release(
      snapshotObject(value, [
        'tag',
        'name',
        'publishedAt',
        'prerelease',
        'url',
      ]),
    ),
  );
  const byTag = new Map(entries.map((entry) => [entry.tag, entry]));
  if (entries.length !== byTag.size)
    throw Error('Duplicate release tags in snapshot.');
  if (
    entries.some(
      (entry, index) => index > 0 && compare(entries[index - 1]!, entry) > 0,
    )
  )
    throw Error('Release snapshot is not in publication order.');
  if (
    latestStableTag !== null &&
    byTag.get(latestStableTag)?.prerelease !== false
  )
    throw Error(
      'Latest stable designation must identify a stable release in the snapshot.',
    );
  return { latestStableTag, releases: entries };
}

function published(value: unknown): (Release & { id: number }) | undefined {
  const { id, draft, tag_name, name, published_at, prerelease, html_url } =
    object(value);
  if (draft === true) return undefined;
  if (
    draft !== false ||
    typeof id !== 'number' ||
    !Number.isSafeInteger(id) ||
    id < 1
  )
    throw Error('Invalid GitHub release identity or draft status.');
  return {
    id,
    ...release({
      tag: tag_name,
      name,
      publishedAt: published_at,
      prerelease,
      url: html_url,
    }),
  };
}

function nextPage(header: string | null): string | undefined {
  if (!header) return undefined;
  let next: string | undefined;
  for (const link of header.split(',')) {
    const match = /^\s*<([^>]+)>;\s*rel="([^"]+)"\s*$/.exec(link);
    if (!match) throw Error('Invalid GitHub release pagination header.');
    if (match[2] !== 'next') continue;
    const url = URL.parse(match[1]!);
    if (!url) throw Error('Invalid GitHub release pagination URL.');
    const page = url.searchParams.get('page');
    if (
      next ||
      ![apiUrl, paginationAlias].includes(`${url.origin}${url.pathname}`) ||
      url.hash ||
      url.username ||
      url.password ||
      url.searchParams.size !== 2 ||
      url.searchParams.get('per_page') !== '100' ||
      !page ||
      !/^[1-9]\d*$/.test(page)
    )
      throw Error('Invalid GitHub release pagination URL.');
    next = `${apiUrl}?per_page=100&page=${page}`;
  }
  return next;
}

async function request(fetcher: typeof fetch, url: string): Promise<Response> {
  let response: Response;
  try {
    response = await fetcher(url, {
      headers: {
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
      },
      redirect: 'error',
      signal: AbortSignal.timeout(15_000),
    });
  } catch (error) {
    throw Error(`Could not fetch GitHub releases (${url}): ${String(error)}`, {
      cause: error,
    });
  }
  if (response.ok || (url === `${apiUrl}/latest` && response.status === 404))
    return response;
  const retry = response.headers.get('retry-after');
  const reset = response.headers.get('x-ratelimit-reset');
  const limited =
    response.status === 429 ||
    (response.status === 403 &&
      (retry !== null ||
        response.headers.get('x-ratelimit-remaining') === '0'));
  const advice = retry
    ? ` Retry-After: ${retry}.`
    : reset
      ? ` Rate-limit reset (Unix seconds): ${reset}.`
      : '';
  throw Error(
    `GitHub releases ${limited ? 'rate limit' : 'request failed'} (HTTP ${response.status}, ${url}).${limited ? advice : ''}`,
  );
}

async function json(response: Response, context: string): Promise<unknown> {
  try {
    return await response.json();
  } catch (error) {
    throw Error(`Could not read ${context} from GitHub: ${String(error)}`, {
      cause: error,
    });
  }
}

async function retrieve(fetcher: typeof fetch): Promise<Snapshot> {
  const ids = new Map<number, string>();
  const tags = new Set<string>();
  const releases: Release[] = [];
  const visited = new Set<string>();
  let page: string | undefined = `${apiUrl}?per_page=100&page=1`;
  while (page) {
    if (visited.has(page))
      throw Error('Repeated GitHub release pagination URL.');
    visited.add(page);
    const response = await request(fetcher, page);
    const records = await json(response, 'release inventory');
    if (!Array.isArray(records))
      throw Error('Expected an array of GitHub releases.');
    for (const value of records) {
      const entry = published(value);
      if (!entry) continue;
      const { id, ...metadata } = entry;
      if (ids.has(id) || tags.has(metadata.tag))
        throw Error('Duplicate GitHub release ID or tag.');
      ids.set(id, metadata.tag);
      tags.add(metadata.tag);
      releases.push(metadata);
    }
    page = nextPage(response.headers.get('link'));
  }

  const response = await request(fetcher, `${apiUrl}/latest`);
  let latestStableTag: string | null = null;
  if (response.status !== 404) {
    const latest = published(await json(response, 'latest release'));
    if (!latest || latest.prerelease || ids.get(latest.id) !== latest.tag)
      throw Error(
        'GitHub latest release does not match the published stable inventory.',
      );
    latestStableTag = latest.tag;
  }
  return validateSnapshot({
    latestStableTag,
    releases: releases.sort(compare),
  });
}

export async function readSnapshot(file: string): Promise<Snapshot> {
  return validateSnapshot(JSON.parse(await readFile(file, 'utf8')));
}

export async function syncReleases(
  file: string,
  fetcher: typeof fetch = fetch,
): Promise<boolean> {
  const snapshot = await retrieve(fetcher);
  const output = `${JSON.stringify(snapshot, null, 2)}\n`;
  try {
    if ((await readFile(file, 'utf8')) === output) return false;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }

  const directory = dirname(file);
  await mkdir(directory, { recursive: true });
  const staging = await mkdtemp(join(directory, '.releases-'));
  const pending = join(staging, 'snapshot.json');
  try {
    await writeFile(pending, output, 'utf8');
    await rename(pending, file);
  } finally {
    await rm(staging, { recursive: true, force: true });
  }
  return true;
}
