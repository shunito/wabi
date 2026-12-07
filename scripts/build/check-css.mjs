// Fails the build when a compiled stylesheet is not plain ASCII starting with the licence banner.
// Sass puts `@charset "UTF-8";` (expanded) or a UTF-8 BOM (compressed) in front of the banner as
// soon as the output holds one non-ASCII character. Tools that concatenate or minify CSS trip on
// a BOM, and non-ASCII text depends on how the file is served, so such characters are written as
// CSS escapes in the SCSS instead (see scss/_i18n.scss).
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repositoryRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const problems = [];

for (const name of ['wabi.css', 'wabi.min.css']) {
  const css = readFileSync(join(repositoryRoot, 'dist', name), 'utf8');
  if (!css.startsWith('/*!')) {
    problems.push(`dist/${name} does not start with the licence banner`);
  }
  // eslint-disable-next-line no-control-regex -- the ASCII range is the point of the check
  const nonAscii = css.match(/[^\x00-\x7F]/u);
  if (nonAscii) {
    const line = css.slice(0, nonAscii.index).split('\n').length;
    const codePoint = nonAscii[0].codePointAt(0).toString(16).toUpperCase().padStart(4, '0');
    problems.push(`dist/${name} line ${line} contains U+${codePoint}; write it as a CSS escape`);
  }
}

if (problems.length > 0) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log('Compiled CSS is ASCII and starts with the licence banner.');
