import { fileURLToPath } from 'node:url';
import { readSnapshot, syncReleases } from '../src/lib/releases.ts';

const file = fileURLToPath(
  new URL('../src/data/releases.json', import.meta.url),
);

try {
  const args = process.argv.slice(2);
  if (args.length === 0) {
    console.log(
      (await syncReleases(file))
        ? 'Release snapshot updated.'
        : 'Release snapshot is up to date.',
    );
  } else if (args.length === 1 && args[0] === '--check') {
    await readSnapshot(file);
    console.log('Release snapshot is valid.');
  } else {
    throw Error('Usage: npm run releases:sync -- [--check]');
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
