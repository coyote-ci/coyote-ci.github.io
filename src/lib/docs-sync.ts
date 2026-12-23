import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, posix } from 'node:path';
import Slugger, { slug as githubSlug } from 'github-slugger';
import type { Nodes, Root } from 'mdast';
import remarkGfm from 'remark-gfm';
import remarkParse from 'remark-parse';
import { unified } from 'unified';
import { parse as parseYaml } from 'yaml';

export const repository = 'https://github.com/coyote-ci/coyote-ci';
export const generatedDir = 'src/content/docs/upstream';
export const licenseOutput = 'public/licenses/coyote-ci-upstream.txt';
export const manifestPath = 'docs/upstream-docs.json';
export const lockPath = 'docs/upstream-docs.lock.json';

const revisionPattern = /^[a-f0-9]{40}$/;
const sourcePattern = /^(?:[a-z\d][a-z\d._-]*\/)*[a-z\d][a-z\d._-]*$/i;
const slugPattern =
  /^docs\/(?:[a-z\d]+(?:-[a-z\d]+)*\/)*[a-z\d]+(?:-[a-z\d]+)*$/;
const markdown = unified().use(remarkParse).use(remarkGfm);
const owner = 'docs:sync';
const docsExtension = /\.(?:markdown|mdown|mkdn|mkd|mdwn|md|mdx)$/;

type Page = {
  source: string;
  slug: string;
  title: string;
  description: string;
};
type Manifest = {
  repository: string;
  commit: string;
  pages: Page[];
  upstreamLinks: string[];
  license: string;
  assets: [];
};
type ReadBlob = (path: string) => string;
type Output = { source: string; path: string; content: string };
type LockEntry = { source: string; path: string; sha256: string };
type Lock = {
  owner: string;
  repository: string;
  commit: string;
  manifestSha256: string;
  files: LockEntry[];
};

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw Error('Expected an object');
  return value as Record<string, unknown>;
}

function text(value: unknown, label: string): string {
  if (typeof value !== 'string' || !value.trim() || hasControls(value)) {
    throw Error(`Invalid ${label}`);
  }
  return value;
}

function hasControls(value: string): boolean {
  return [...value].some(
    (character) =>
      character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127,
  );
}

function sourcePath(value: unknown): string {
  const path = text(value, 'source path');
  if (!sourcePattern.test(path)) throw Error(`Invalid source path: ${path}`);
  return path;
}

function revision(value: unknown): string {
  const commit = text(value, 'commit');
  if (!revisionPattern.test(commit))
    throw Error('Expected a full immutable commit SHA');
  return commit;
}

function unique(values: string[], kind: string): void {
  if (new Set(values).size !== values.length) throw Error(`Duplicate ${kind}`);
}

function outputPath(slug: string): string {
  return `${generatedDir}/${posix.basename(slug)}.md`;
}

export function validateManifest(value: unknown): Manifest {
  const input = object(value);
  if (input.repository !== repository)
    throw Error(`Expected upstream repository ${repository}`);
  const commit = revision(input.commit);
  if (!Array.isArray(input.pages) || input.pages.length === 0)
    throw Error('Expected explicit pages');
  if (!Array.isArray(input.assets) || input.assets.length !== 0)
    throw Error('Assets are not supported');
  if (!Array.isArray(input.upstreamLinks))
    throw Error('Expected explicit upstream-only link targets');
  if (input.license !== 'LICENSE') throw Error('Expected the upstream LICENSE');
  const pages = (input.pages as unknown[]).map((entry) => {
    const page = object(entry);
    const source = sourcePath(page.source);
    const slug = text(page.slug, 'slug');
    if (!source.endsWith('.md'))
      throw Error(`Expected a Markdown source: ${source}`);
    if (!slugPattern.test(slug))
      throw Error(`Invalid documentation slug: ${slug}`);
    return {
      source,
      slug,
      title: text(page.title, 'title'),
      description: text(page.description, 'description'),
    };
  });
  const upstreamLinks = (input.upstreamLinks as unknown[]).map(sourcePath);
  unique(
    [...pages.map(({ source }) => source), ...upstreamLinks, input.license],
    'source path',
  );
  unique(
    pages.map(({ slug }) => slug),
    'slug',
  );
  unique(
    pages.map(({ slug }) => outputPath(slug)),
    'generated path',
  );
  return {
    repository,
    commit,
    pages,
    upstreamLinks,
    license: input.license,
    assets: [],
  };
}

function git(directory: string, args: string[]): Buffer {
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_')),
  );
  return execFileSync(
    'git',
    [
      '--literal-pathspecs',
      '-c',
      'credential.helper=',
      '-C',
      directory,
      ...args,
    ],
    {
      env: {
        ...env,
        GIT_CONFIG_NOSYSTEM: '1',
        GIT_CONFIG_GLOBAL: '/dev/null',
        GIT_TERMINAL_PROMPT: '0',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
      maxBuffer: 8 * 1024 * 1024,
    },
  );
}

export function withFetchedSource<T>(
  commit: string,
  use: (read: ReadBlob) => T,
  remote = `${repository}.git`,
): T {
  revision(commit);
  const directory = mkdtempSync(join(tmpdir(), 'coyote-docs-source-'));
  try {
    git(directory, ['init', '--bare', '--quiet', '--template=']);
    git(directory, [
      'fetch',
      '--quiet',
      '--no-tags',
      '--depth=1',
      '--',
      remote,
      commit,
    ]);
    if (
      git(directory, ['rev-parse', 'FETCH_HEAD^{commit}']).toString().trim() !==
      commit
    ) {
      throw Error(`Fetched revision does not match ${commit}`);
    }
    return use((source) => {
      const path = sourcePath(source);
      const [entry, tail, extra] = git(directory, [
        'ls-tree',
        '-z',
        commit,
        '--',
        path,
      ])
        .toString()
        .split('\0');
      const match = /^100(?:644|755) blob ([a-f\d]{40})\t(.+)$/.exec(entry);
      if (!match || match[2] !== path || tail !== '' || extra !== undefined)
        throw Error(`Missing or non-regular upstream blob: ${path}`);
      if (entry.startsWith('100755'))
        throw Error(`Executable upstream blob: ${path}`);
      return new TextDecoder('utf-8', { fatal: true }).decode(
        git(directory, ['cat-file', 'blob', match[1]]),
      );
    });
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

function walk(node: Nodes, visit: (node: Nodes) => void): void {
  visit(node);
  if ('children' in node) for (const child of node.children) walk(child, visit);
}

function headingText(node: Nodes): string {
  if ('children' in node) return node.children.map(headingText).join('');
  if (node.type === 'image') return node.alt ?? '';
  return node.type === 'text' || node.type === 'inlineCode' ? node.value : '';
}

function fragments(root: Root, upstreamOnly: boolean): Set<string> {
  const slugger = new Slugger();
  const anchors = new Set<string>();
  walk(root, (node) => {
    if (node.type === 'heading') anchors.add(slugger.slug(headingText(node)));
    if (upstreamOnly && node.type === 'html') {
      for (const anchor of node.value.matchAll(
        /<a\s+(?:id|name)=["']([a-z\d_-]+)["']\s*>/gi,
      )) {
        anchors.add(anchor[1]);
      }
    }
  });
  return anchors;
}

export function hash(content: string): string {
  return createHash('sha256').update(content).digest('hex');
}

function parsePage(
  content: string,
  source: string,
): { root: Root; headingEnd: number } {
  const root = markdown.parse(content);
  const heading = root.children[0];
  const headingEnd = heading?.position?.end.offset;
  if (
    heading?.type !== 'heading' ||
    heading.depth !== 1 ||
    headingEnd === undefined
  ) {
    throw Error(`Expected a leading H1: ${source}`);
  }
  walk(root, (node) => {
    if (
      node.type === 'html' ||
      node.type === 'image' ||
      node.type === 'imageReference' ||
      (node.type === 'code' && node.lang?.toLowerCase() === 'mermaid') ||
      (node.type === 'heading' && node.depth === 1 && node !== heading)
    ) {
      throw Error(`Unsupported Markdown (${node.type}): ${source}`);
    }
  });
  root.children.shift();
  return { root, headingEnd };
}

function resolveLink(
  href: string,
  page: Page,
  manifest: Manifest,
  getFragments: (path: string) => Set<string>,
): string {
  if (
    /\s|\\/u.test(href) ||
    hasControls(href) ||
    href.startsWith('/') ||
    !href
  ) {
    throw Error(`Invalid link in ${page.source}: ${href}`);
  }
  if (/^[a-z][a-z\d+.-]*:/i.test(href)) {
    const url = new URL(href);
    if (!/^https?:\/\//i.test(href) || url.username || url.password)
      throw Error(`Unsafe URL: ${href}`);
    return href;
  }
  const [relative, fragment, extra] = href.split('#');
  if (extra !== undefined) throw Error(`Invalid fragment: ${href}`);
  const decoded = decodeURIComponent(relative);
  if (decoded.startsWith('/')) throw Error(`Invalid source path: ${href}`);
  const target = relative
    ? sourcePath(posix.join(posix.dirname(page.source), decoded))
    : page.source;
  if (
    target === 'deploy/docs/single-host-compose.md' &&
    (fragment === undefined || fragment === 'first-installation')
  ) {
    return `/docs/install/docker-compose/${fragment ? `#${fragment}` : ''}`;
  }
  const published = manifest.pages.find(({ source }) => source === target);
  if (!published && !manifest.upstreamLinks.includes(target))
    throw Error(`Unreviewed upstream link: ${target}`);
  if (
    fragment !== undefined &&
    !getFragments(target).has(decodeURIComponent(fragment))
  ) {
    throw Error(`Missing heading fragment: ${target}#${fragment}`);
  }
  const suffix = fragment === undefined ? '' : `#${fragment}`;
  if (!relative) return suffix;
  return published
    ? `/${published.slug}/${suffix}`
    : `${repository}/blob/${manifest.commit}/${target}${suffix}`;
}

export function generate(manifest: Manifest, read: ReadBlob): Output[] {
  const pages = new Map(
    manifest.pages.map((page) => {
      const content = read(page.source).replace(/\r\n/g, '\n');
      return [page.source, { content, ...parsePage(content, page.source) }];
    }),
  );
  const anchors = new Map<string, Set<string>>();
  const getFragments = (path: string) => {
    const cached = anchors.get(path);
    if (cached) return cached;
    const page = pages.get(path);
    const result = page
      ? fragments(page.root, false)
      : fragments(markdown.parse(read(path)), true);
    anchors.set(path, result);
    return result;
  };
  for (const path of manifest.upstreamLinks) getFragments(path);
  const outputs = manifest.pages.map((page) => {
    const parsed = pages.get(page.source)!;
    const edits: { start: number; end: number; value: string }[] = [];
    walk(parsed.root, (node) => {
      if (node.type !== 'link' && node.type !== 'definition') return;
      const value = resolveLink(node.url, page, manifest, getFragments);
      if (value === node.url) return;
      const start = node.position?.start.offset;
      const end = node.position?.end.offset;
      if (start === undefined || end === undefined)
        throw Error(`Missing link position: ${page.source}`);
      const labelEnd =
        node.type === 'link'
          ? (node.children.at(-1)?.position?.end.offset ?? start + 1)
          : start;
      const match = (
        node.type === 'link'
          ? /^\]\(\s*(<[^<>]*>|[^\s)]+)/
          : /^\[[^\]]+\]:\s*(<[^<>]*>|[^\s]+)/
      ).exec(parsed.content.slice(labelEnd, end));
      if (!match || (match[1] !== node.url && match[1] !== `<${node.url}>`)) {
        throw Error(
          `Unsupported relative link syntax: ${page.source}: ${node.url}`,
        );
      }
      const targetEnd = labelEnd + match[0].length;
      edits.push({ start: targetEnd - match[1].length, end: targetEnd, value });
    });
    let body = parsed.content;
    for (const edit of edits.sort((left, right) => right.start - left.start)) {
      body = body.slice(0, edit.start) + edit.value + body.slice(edit.end);
    }
    const sourceUrl = `${repository}/blob/${manifest.commit}/${page.source}`;
    const frontmatter = `---\ntitle: ${JSON.stringify(page.title)}\ndescription: ${JSON.stringify(page.description)}\nslug: ${page.slug}\n---`;
    return {
      source: page.source,
      path: outputPath(page.slug),
      content: `${frontmatter}\n\n${body.slice(parsed.headingEnd).replace(/^\n+|\n+$/g, '')}\n\nMechanically adapted from the [upstream source](${sourceUrl}).\n`,
    };
  });
  const license = read(manifest.license);
  if (!license.includes('Apache License') || !license.includes('Version 2.0'))
    throw Error('Invalid upstream Apache 2.0 license');
  outputs.push({
    source: manifest.license,
    path: licenseOutput,
    content: license,
  });
  return outputs;
}

function snapshotLock(manifest: Manifest, files: LockEntry[]): Lock {
  return {
    owner,
    repository,
    commit: manifest.commit,
    manifestSha256: hash(JSON.stringify(manifest)),
    files,
  };
}

function metadata(manifest: Manifest): { source: string; path: string }[] {
  return [
    ...manifest.pages.map(({ source, slug }) => ({
      source,
      path: outputPath(slug),
    })),
    { source: manifest.license, path: licenseOutput },
  ];
}

function digest(value: unknown): string {
  if (typeof value !== 'string' || !/^[a-f\d]{64}$/.test(value))
    throw Error('Invalid snapshot hash');
  return value;
}

function readLock(content: string): Lock {
  const input = object(JSON.parse(content));
  if (
    input.owner !== owner ||
    input.repository !== repository ||
    !Array.isArray(input.files)
  ) {
    throw Error('Invalid snapshot lock ownership');
  }
  const files = (input.files as unknown[]).map((entry) => {
    const file = object(entry);
    const source = sourcePath(file.source);
    const path = sourcePath(file.path);
    const doc =
      path.startsWith(`${generatedDir}/`) &&
      /^[a-z\d]+(?:-[a-z\d]+)*\.md$/.test(path.slice(generatedDir.length + 1));
    if (
      !(doc && source.endsWith('.md')) &&
      !(path === licenseOutput && source === 'LICENSE')
    ) {
      throw Error(`Invalid generated ownership path: ${path}`);
    }
    return { source, path, sha256: digest(file.sha256) };
  });
  unique(
    files.map(({ path }) => path),
    'locked path',
  );
  unique(
    files.map(({ source }) => source),
    'locked source',
  );
  return {
    owner,
    repository,
    commit: revision(input.commit),
    manifestSha256: digest(input.manifestSha256),
    files,
  };
}

function inspect(
  root: string,
  path: string,
  kind: 'file' | 'directory',
): boolean {
  const parts = path.split('/');
  let location = root;
  for (const [index, part] of parts.entries()) {
    location = join(location, part);
    const stat = lstatSync(location, { throwIfNoEntry: false });
    if (!stat) return false;
    const directory = index < parts.length - 1 || kind === 'directory';
    if (
      stat.isSymbolicLink() ||
      (directory ? !stat.isDirectory() : !stat.isFile())
    ) {
      throw Error(
        `Unexpected file type or symlink: ${parts.slice(0, index + 1).join('/')}`,
      );
    }
  }
  return true;
}

function ownedSnapshot(root: string): Lock | undefined {
  const lock = inspect(root, lockPath, 'file')
    ? readLock(readFileSync(join(root, lockPath), 'utf8'))
    : undefined;
  const files = lock?.files ?? [];
  const paths = new Set(files.map(({ path }) => path));
  if (inspect(root, generatedDir, 'directory')) {
    for (const name of readdirSync(join(root, generatedDir))) {
      if (!paths.has(`${generatedDir}/${name}`))
        throw Error(`Unexpected generated file: ${generatedDir}/${name}`);
    }
  }
  if (inspect(root, licenseOutput, 'file') && !paths.has(licenseOutput)) {
    throw Error(`Unexpected generated file: ${licenseOutput}`);
  }
  for (const { path, sha256 } of files) {
    if (!inspect(root, path, 'file'))
      throw Error(`Missing generated file: ${path}`);
    if (
      createHash('sha256')
        .update(readFileSync(join(root, path)))
        .digest('hex') !== sha256
    ) {
      throw Error(`Modified generated file: ${path}`);
    }
  }
  return lock;
}

function checkRoutes(root: string, manifest: Manifest): void {
  const proposed = new Set(manifest.pages.map(({ slug }) => slug));
  const check = (slug: string, path: string) => {
    if (proposed.has(slug.toLowerCase().replace(/^\/+|\/+$/g, '')))
      throw Error(
        `Generated route collides with website-owned content: ${path}`,
      );
  };
  const scan = (directory: string, visit: (path: string) => void) => {
    if (!inspect(root, directory, 'directory')) return;
    for (const entry of readdirSync(join(root, directory), {
      withFileTypes: true,
    })) {
      const path = `${directory}/${entry.name}`;
      if (path === generatedDir) continue;
      if (entry.isSymbolicLink()) throw Error(`Unexpected symlink: ${path}`);
      if (entry.isDirectory()) scan(path, visit);
      else if (entry.isFile()) visit(path);
    }
  };
  const collection = 'src/content/docs';
  scan(collection, (path) => {
    const relative = path.slice(collection.length + 1);
    if (
      !docsExtension.test(relative) ||
      posix.basename(relative).startsWith('_')
    )
      return;
    const content = readFileSync(join(root, path), 'utf8');
    const frontmatter =
      /^\uFEFF?---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(content);
    const data: unknown = frontmatter ? parseYaml(frontmatter[1]) : null;
    const explicit =
      data && typeof data === 'object' && 'slug' in data
        ? data.slug
        : undefined;
    const fallback = relative
      .replace(docsExtension, '')
      .split('/')
      .map((part) => githubSlug(part))
      .join('/')
      .replace(/\/index$/, '');
    check(explicit ? String(explicit) : fallback, path);
  });
  for (const base of ['src/pages', 'public']) {
    scan(`${base}/docs`, (path) => {
      if (base === 'src/pages' && /[[\]]/.test(path))
        throw Error(`Cannot reserve dynamic docs route: ${path}`);
      const relative = path.slice(base.length + 1);
      const slug = (
        base === 'src/pages'
          ? relative.replace(/\.[a-z]+$/i, '')
          : relative.replace(/\.html$/i, '')
      ).replace(/\/index$/, '');
      check(slug, path);
    });
  }
}

export function readManifest(root: string): Manifest {
  if (!inspect(root, manifestPath, 'file'))
    throw Error(`Missing ${manifestPath}`);
  return validateManifest(
    JSON.parse(readFileSync(join(root, manifestPath), 'utf8')),
  );
}

export function checkSnapshot(
  root: string,
  manifest = readManifest(root),
): void {
  checkRoutes(root, manifest);
  const lock = ownedSnapshot(root);
  const expected = snapshotLock(manifest, lock?.files ?? []);
  const matches =
    lock &&
    lock.commit === expected.commit &&
    lock.manifestSha256 === expected.manifestSha256 &&
    JSON.stringify(lock.files.map(({ source, path }) => ({ source, path }))) ===
      JSON.stringify(metadata(manifest));
  if (!matches)
    throw Error(
      'Documentation manifest and generated snapshot do not match; run docs:sync',
    );
}

export function synchronize(
  root: string,
  manifest: Manifest,
  read: ReadBlob,
  dryRun = false,
): string[] {
  checkRoutes(root, manifest);
  const previous = ownedSnapshot(root);
  const outputs = generate(manifest, read);
  const next = snapshotLock(
    manifest,
    outputs.map(({ source, path, content }) => ({
      source,
      path,
      sha256: hash(content),
    })),
  );
  const changes = outputs.filter(
    ({ path, content }) =>
      previous?.files.find((entry) => entry.path === path)?.sha256 !==
      hash(content),
  );
  const stale = (previous?.files ?? []).filter(
    ({ path }) => !outputs.some((output) => output.path === path),
  );
  const lockChanged = JSON.stringify(previous) !== JSON.stringify(next);
  const actions = [
    ...changes.map(({ path }) => `Write ${path}`),
    ...stale.map(({ path }) => `Remove ${path}`),
  ];
  if (lockChanged) actions.push(`Write ${lockPath}`);
  if (dryRun || actions.length === 0) return actions;

  const stage = mkdtempSync(join(root, '.coyote-docs-'));
  try {
    const stagedLock = join(stage, 'lock');
    for (const [index, { content }] of changes.entries())
      writeFileSync(join(stage, String(index)), content, { flag: 'wx' });
    if (lockChanged)
      writeFileSync(stagedLock, `${JSON.stringify(next, null, 2)}\n`, {
        flag: 'wx',
      });
    checkRoutes(root, manifest);
    if (JSON.stringify(ownedSnapshot(root)) !== JSON.stringify(previous))
      throw Error('Snapshot changed during sync; retry');
    for (const [index, { path }] of changes.entries()) {
      mkdirSync(join(root, posix.dirname(path)), { recursive: true });
      renameSync(join(stage, String(index)), join(root, path));
    }
    for (const { path } of stale) unlinkSync(join(root, path));
    if (lockChanged) {
      mkdirSync(join(root, posix.dirname(lockPath)), { recursive: true });
      renameSync(stagedLock, join(root, lockPath));
    }
  } finally {
    rmSync(stage, { recursive: true, force: true });
  }
  return actions;
}
