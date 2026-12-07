// Copies the optional helper scripts into dist/js so the npm package can ship them.
// public/js stays the only place they are edited: the docs site serves that folder as is,
// and a second hand-maintained copy would drift.
import { copyFileSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repositoryRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const sourceDirectory = join(repositoryRoot, 'public', 'js');
const targetDirectory = join(repositoryRoot, 'dist', 'js');

// Start from an empty folder so a script that was renamed or removed in public/js
// does not stay in the published package.
rmSync(targetDirectory, { recursive: true, force: true });
mkdirSync(targetDirectory, { recursive: true });

const scriptNames = readdirSync(sourceDirectory).filter((name) => name.endsWith('.js'));
if (scriptNames.length === 0) {
  // An empty dist/js would publish a package whose "./js/*" exports point at nothing.
  console.error(`No helper scripts found in ${sourceDirectory}`);
  process.exit(1);
}

for (const name of scriptNames) {
  copyFileSync(join(sourceDirectory, name), join(targetDirectory, name));
}
console.log(`Copied ${scriptNames.length} helper script(s) to dist/js: ${scriptNames.join(', ')}`);
