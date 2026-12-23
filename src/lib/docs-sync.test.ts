import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs, {
  type PathLike,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import {
  checkSnapshot,
  generate,
  generatedDir,
  hash,
  licenseOutput,
  lockPath,
  manifestPath,
  readManifest,
  repository,
  synchronize,
  validateManifest,
  withFetchedSource,
} from './docs-sync.ts';

const commit = '0123456789abcdef0123456789abcdef01234567';
const first = {
  source: 'docs/first.md',
  slug: 'docs/first',
  title: 'First',
  description: 'First page',
};
const second = {
  source: 'docs/guide/second.md',
  slug: 'docs/guide/second',
  title: 'Second',
  description: 'Second page',
};
const input = {
  repository,
  commit,
  pages: [first, second],
  upstreamLinks: ['README.md'],
  license: 'LICENSE',
  assets: [],
};
const example =
  '```sh\n# heading\nprintf "%s" "[link](../not-a-target.md)"\n```';
const sources = {
  [first.source]: `# Original H1\n\n[second](guide/second.md#options) and [old anchor](../README.md#legacy).\n\n${example}\n`,
  [second.source]:
    '# Second\n\n## Options\n\n[back](../first.md)\n\n| Key | Value |\n| --- | --- |\n| a | b |\n',
  'README.md': '# Upstream\n\n<a id="legacy"></a>\n',
  LICENSE: 'Apache License\nVersion 2.0\n',
};
const read = (path: string, entries: Record<string, string> = sources) => {
  assert.ok(Object.hasOwn(entries, path), `Missing fixture: ${path}`);
  return entries[path];
};

test('transforms only syntax identified by Markdown parsing and records the pinned source', () => {
  const manifest = validateManifest(input);
  const outputs = generate(manifest, read);
  assert.deepEqual(outputs, generate(manifest, read));
  assert.deepEqual(
    outputs.map(({ content }) => hash(content)),
    generate(manifest, read).map(({ content }) => hash(content)),
  );
  assert.match(
    outputs[0].content,
    /^---\ntitle: "First"\ndescription: "First page"\nslug: docs\/first/,
  );
  assert.ok(
    outputs[0].content.includes('[second](/docs/guide/second/#options)'),
  );
  assert.ok(
    outputs[0].content.includes(
      `${repository}/blob/${commit}/README.md#legacy`,
    ),
  );
  assert.ok(
    outputs[0].content.includes(`${repository}/blob/${commit}/${first.source}`),
  );
  assert.ok(outputs[0].content.includes(example));
  assert.ok(!outputs[0].content.includes('# Original H1'));
  assert.ok(
    outputs[1].content.includes('| a | b |') &&
      outputs[1].content.includes('[back](/docs/first/)'),
  );
  assert.equal(outputs[2].content, sources.LICENSE);
});

test('links the historical Compose source to the website-owned install page', () => {
  const body =
    '# H1\n\n[install](../deploy/docs/single-host-compose.md#first-installation) [guide](../deploy/docs/single-host-compose.md)\n';
  const manifest = validateManifest(input);
  const outputs = generate(manifest, (path) =>
    read(path, { ...sources, [first.source]: body }),
  );
  assert.ok(
    outputs[0].content.includes(
      '[install](/docs/install/docker-compose/#first-installation) [guide](/docs/install/docker-compose/)',
    ),
  );
  assert.throws(
    () =>
      generate(manifest, (path) =>
        read(path, {
          ...sources,
          [first.source]: body.replace('#first-installation', '#unknown'),
        }),
      ),
    /Unreviewed upstream link/,
  );
});

test('rewrites link definitions without reformatting labels, titles, or local fragments', () => {
  const body =
    '# H1\n\n## Options\n\n[local](#options) [*second*](<guide/second.md> "a title") [reference][other]\n\n[other]: ../README.md#legacy\n';
  const outputs = generate(validateManifest(input), (path) =>
    read(path, { ...sources, [first.source]: body }),
  );
  assert.ok(
    outputs[0].content.includes(
      '[local](#options) [*second*](/docs/guide/second/ "a title") [reference][other]',
    ),
  );
  assert.ok(
    outputs[0].content.includes(
      `[other]: ${repository}/blob/${commit}/README.md#legacy`,
    ),
  );
});

test('rejects invalid manifest identity, sources, collisions, and unsupported assets', () => {
  for (const [override, error] of [
    [{ repository: 'https://example.com' }, /upstream repository/],
    [{ commit: 'main' }, /immutable commit/],
    [{ pages: [] }, /explicit pages/],
    [{ assets: ['asset.svg'] }, /Assets/],
    [{ license: 'NOTICE' }, /LICENSE/],
    [{ upstreamLinks: null }, /upstream-only link targets/],
    [{ upstreamLinks: ['docs/../README.md'] }, /Invalid source path/],
    [{ pages: [{ ...first, source: 'docs/run.mdx' }] }, /Markdown source/],
    [{ pages: [first, { ...second, slug: first.slug }] }, /Duplicate slug/],
    [
      { pages: [first, { ...second, slug: 'docs/guide/first' }] },
      /Duplicate generated path/,
    ],
    [{ upstreamLinks: [first.source] }, /Duplicate source path/],
    [
      { pages: [{ ...first, slug: 'docs/../index' }] },
      /Invalid documentation slug/,
    ],
    [{ pages: [{ ...first, title: 'Invalid\ntitle' }] }, /Invalid title/],
  ] as const)
    assert.throws(() => validateManifest({ ...input, ...override }), error);
  assert.throws(() => validateManifest(null), /Expected an object/);
});

test('rejects content that cannot be published without a review or correction', () => {
  for (const [body, error] of [
    ['Not a title', /leading H1/],
    ['# H1\n\n<script>alert(1)</script>', /Unsupported Markdown/],
    ['# H1\n\n![image](foo.png)', /Unsupported Markdown/],
    ['# H1\n\n```mermaid\nexample\n```', /Unsupported Markdown/],
    ['# H1\n\n[relative](../../outside.md)', /Invalid source path/],
    ['# H1\n\n[relative](%2FREADME.md)', /Invalid source path/],
    ['# H1\n\n[absolute](//example.com)', /Invalid link/],
    ['# H1\n\n[script](javascript:alert%281%29)', /Unsafe URL/],
    ['# H1\n\n[unreviewed](../unreviewed.md)', /Unreviewed upstream link/],
    [
      '# H1\n\n[bad heading](guide/second.md#nonexistent)',
      /Missing heading fragment/,
    ],
    [
      '# H1\n\n[bad heading](guide/second.md#options#extra)',
      /Invalid fragment/,
    ],
  ] as const) {
    assert.throws(
      () =>
        generate(validateManifest(input), (path) =>
          read(path, { ...sources, [first.source]: body }),
        ),
      error,
    );
  }
});

function workspace(
  use: (root: string, put: (path: string, content: string) => void) => void,
) {
  const root = mkdtempSync(join(tmpdir(), 'coyote-docs-test-'));
  const put = (path: string, content: string) => {
    const file = join(root, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, content);
  };
  try {
    use(root, put);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

test('dry-run and offline checks do not write; sync records hashes and prunes only owned files', () =>
  workspace((root, put) => {
    const index = 'src/content/docs/docs/index.md';
    put(index, '---\ntitle: Website owned\n---\n');
    put(manifestPath, JSON.stringify(input));
    const manifest = readManifest(root);
    assert.throws(() => checkSnapshot(root), /do not match/);
    assert.equal(synchronize(root, manifest, read, true).length, 4);
    for (const path of [generatedDir, licenseOutput, lockPath])
      assert.ok(!existsSync(join(root, path)));
    assert.equal(synchronize(root, manifest, read).length, 4);
    const lock = readFileSync(join(root, lockPath), 'utf8');
    const parsed = JSON.parse(lock);
    assert.equal(parsed.owner, 'docs:sync');
    assert.equal(parsed.commit, commit);
    assert.equal(parsed.repository, repository);
    assert.equal(parsed.files[0].source, first.source);
    assert.equal(
      parsed.files[0].sha256,
      hash(readFileSync(join(root, parsed.files[0].path), 'utf8')),
    );
    checkSnapshot(root);
    assert.deepEqual(synchronize(root, manifest, read, true), []);
    assert.deepEqual(synchronize(root, manifest, read), []);
    assert.equal(readFileSync(join(root, lockPath), 'utf8'), lock);
    const next = {
      ...input,
      pages: [second],
      upstreamLinks: ['README.md', first.source],
    };
    put(manifestPath, JSON.stringify(next));
    assert.throws(() => checkSnapshot(root), /do not match/);
    assert.ok(
      synchronize(root, readManifest(root), read, true).includes(
        `Remove ${generatedDir}/first.md`,
      ),
    );
    assert.ok(existsSync(join(root, generatedDir, 'first.md')));
    synchronize(root, readManifest(root), read);
    checkSnapshot(root);
    assert.deepEqual(readdirSync(join(root, generatedDir)), ['second.md']);
    assert.match(readFileSync(join(root, index), 'utf8'), /Website owned/);
  }));

test('refuses collisions, invalid generated entries, local edits, missing files, and symlinks', () =>
  workspace((root, put) => {
    const manifest = validateManifest(input);
    const route = 'src/content/docs/unrelated.md';
    const file = `${generatedDir}/first.md`;
    put(route, "---\ntitle: Website owned\nslug: 'docs/first'\n---\n");
    assert.throws(() => synchronize(root, manifest, read), /website-owned/);
    assert.ok(!existsSync(join(root, generatedDir)));
    unlinkSync(join(root, route));
    const staticRoute = 'src/pages/docs/first/index.astro';
    put(staticRoute, '<p>Owned</p>');
    assert.throws(() => synchronize(root, manifest, read), /website-owned/);
    unlinkSync(join(root, staticRoute));
    put(licenseOutput, 'Previously unowned');
    assert.throws(
      () => synchronize(root, manifest, read),
      /Unexpected generated file/,
    );
    unlinkSync(join(root, licenseOutput));
    synchronize(root, manifest, read);
    const lock = readFileSync(join(root, lockPath), 'utf8');
    put(lockPath, lock.replace(file, route));
    assert.throws(
      () => checkSnapshot(root, manifest),
      /Invalid generated ownership path/,
    );
    put(lockPath, lock);
    const extra = `${generatedDir}/unowned.md`;
    put(extra, '# Unowned');
    assert.throws(
      () => checkSnapshot(root, manifest),
      /Unexpected generated file/,
    );
    assert.throws(
      () => synchronize(root, manifest, read),
      /Unexpected generated file/,
    );
    assert.equal(readFileSync(join(root, extra), 'utf8'), '# Unowned');
    unlinkSync(join(root, extra));
    put(file, 'local edits');
    const next = validateManifest({
      ...input,
      pages: [second],
      upstreamLinks: ['README.md', first.source],
    });
    assert.throws(
      () => synchronize(root, next, read),
      /Modified generated file/,
    );
    assert.equal(readFileSync(join(root, file), 'utf8'), 'local edits');
    unlinkSync(join(root, file));
    assert.throws(
      () => checkSnapshot(root, manifest),
      /Missing generated file/,
    );
    symlinkSync(join(root, licenseOutput), join(root, file));
    assert.throws(
      () => synchronize(root, manifest, read),
      /Unexpected file type or symlink/,
    );
    assert.equal(readFileSync(join(root, lockPath), 'utf8'), lock);
  }));

test('retains the previous lock when stale-file removal fails', (context) =>
  workspace((root) => {
    synchronize(root, validateManifest(input), read);
    const lock = readFileSync(join(root, lockPath), 'utf8');
    const stale = join(root, generatedDir, 'first.md');
    const next = validateManifest({
      ...input,
      pages: [second],
      upstreamLinks: ['README.md', first.source],
    });
    const failRemoval = (path: PathLike) => {
      assert.equal(path, stale);
      throw Error('Stale-file removal failed');
    };
    const removal = context.mock.method(fs, 'unlinkSync', failRemoval);
    syncBuiltinESMExports();
    try {
      assert.throws(
        () => synchronize(root, next, read),
        /Stale-file removal failed/,
      );
      assert.equal(readFileSync(join(root, lockPath), 'utf8'), lock);
    } finally {
      removal.mock.restore();
      syncBuiltinESMExports();
    }
  }));

test('source or validation failures leave the previously committed snapshot unchanged', () =>
  workspace((root, put) => {
    const manifest = validateManifest(input);
    assert.throws(
      () =>
        synchronize(root, manifest, () => {
          throw Error('missing source');
        }),
      /missing source/,
    );
    assert.ok(!existsSync(join(root, generatedDir)));
    synchronize(root, manifest, read);
    const lock = readFileSync(join(root, lockPath), 'utf8');
    assert.throws(
      () =>
        synchronize(root, manifest, (path) =>
          read(path, { ...sources, LICENSE: 'invalid' }),
        ),
      /Invalid upstream Apache/,
    );
    assert.equal(readFileSync(join(root, lockPath), 'utf8'), lock);
    checkSnapshot(root, manifest);
    put(lockPath, lock.replace('docs:sync', 'unowned'));
    assert.throws(
      () => checkSnapshot(root, manifest),
      /Invalid snapshot lock ownership/,
    );
  }));

test('fetches an exact local Git commit and refuses symlinks, executables, invalid text, and missing paths', () =>
  workspace((root, put) => {
    const git = (...args: string[]) =>
      execFileSync('git', ['-C', root, ...args], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    git('init', '--quiet', '--template=');
    put('docs/good.md', '# Good\n');
    put('docs/script.md', '# Do not execute\n');
    symlinkSync('good.md', join(root, 'docs/link.md'));
    writeFileSync(join(root, 'docs/invalid.md'), Buffer.from([255]));
    git('add', '.');
    git('update-index', '--chmod=+x', 'docs/script.md');
    git(
      '-c',
      'user.name=Test',
      '-c',
      'user.email=test@example.test',
      '-c',
      'commit.gpgsign=false',
      'commit',
      '-qm',
      'Fixture',
    );
    const sha = git('rev-parse', 'HEAD').trim();
    const remote = new URL(`file://${root}`).href;
    withFetchedSource(
      sha,
      (blob) => {
        assert.equal(blob('docs/good.md'), '# Good\n');
        assert.throws(() => blob('docs/missing.md'), /Missing or non-regular/);
        assert.throws(() => blob('docs/link.md'), /Missing or non-regular/);
        assert.throws(() => blob('docs/script.md'), /Executable upstream blob/);
        assert.throws(() => blob('docs/invalid.md'), /encoded data/);
        assert.throws(() => blob('../outside.md'), /Invalid source path/);
      },
      remote,
    );
    assert.throws(
      () =>
        withFetchedSource(
          commit,
          () => assert.fail('Unpinned revision accepted'),
          remote,
        ),
      /fetch/,
    );
  }));
