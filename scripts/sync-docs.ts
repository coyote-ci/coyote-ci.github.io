import { fileURLToPath } from 'node:url';
import {
  checkSnapshot,
  readManifest,
  synchronize,
  withFetchedSource,
} from '../src/lib/docs-sync.ts';

try {
  const args = process.argv.slice(2);
  const mode = args[0];
  if (
    args.length > 1 ||
    (mode !== undefined && mode !== '--dry-run' && mode !== '--check')
  ) {
    throw Error('Usage: npm run docs:sync -- [--dry-run | --check]');
  }
  const root = fileURLToPath(new URL('../', import.meta.url));
  const manifest = readManifest(root);
  if (mode === '--check') {
    checkSnapshot(root, manifest);
    console.log('Documentation snapshot is intact.');
  } else {
    const changes = withFetchedSource(manifest.commit, (read) =>
      synchronize(root, manifest, read, mode === '--dry-run'),
    );
    for (const action of changes) console.log(action);
    if (changes.length === 0)
      console.log('Documentation snapshot is up to date.');
    if (mode === '--dry-run') console.log('Dry run: no files changed.');
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
