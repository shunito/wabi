#!/usr/bin/env node
// Reports class names used in HTML / Astro / MDX that Wabi CSS does not define.
// Meant for the loop where an LLM or coding agent writes markup: a class that
// is not in the manifest styles nothing, and the failure is otherwise silent.
//
// Usage:
//   node scripts/ai/check-classes.mjs [options] <file-or-glob>...
// Exit status: 0 = every class is known, 1 = unknown classes found, 2 = usage error.

import { existsSync, globSync, readFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import postcss from 'postcss';
import { buildManifest, scanSelector } from './build-manifest.mjs';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

const HELP = `Usage: node scripts/ai/check-classes.mjs [options] <file-or-glob>...

Reports class attribute values that are not defined by Wabi CSS.

Options:
  --manifest <file>     Manifest to check against (default: public/wabi-manifest.json,
                        falling back to building one from dist/wabi.css)
  --allow <list>        Comma-separated class names that are fine although Wabi does
                        not define them. "*" is a wildcard: --allow "demo-*,js-*"
  --allow-file <file>   Same, one name or pattern per line ("#" starts a comment)
  --no-local-styles     Do not accept classes defined in the checked file's own
                        <style> blocks or WabiPreview extraCss
  --json                Print findings as JSON
  -h, --help            Show this help`;

const parseArguments = (argv) => {
  const options = {
    manifest: null,
    allow: [],
    localStyles: true,
    json: false,
    help: false,
    patterns: [],
  };
  const valueOf = (index, flag) => {
    const value = argv[index];
    if (value === undefined) throw new Error(`${flag} needs a value`);
    return value;
  };
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === '--manifest') {
      options.manifest = valueOf((index += 1), argument);
    } else if (argument === '--allow') {
      options.allow.push(...valueOf((index += 1), argument).split(','));
    } else if (argument === '--allow-file') {
      const lines = readFileSync(valueOf((index += 1), argument), 'utf8').split(
        '\n',
      );
      options.allow.push(...lines.map((line) => line.replace(/#.*/, '')));
    } else if (argument === '--no-local-styles') {
      options.localStyles = false;
    } else if (argument === '--json') {
      options.json = true;
    } else if (argument === '--help' || argument === '-h') {
      options.help = true;
    } else if (argument.startsWith('--')) {
      throw new Error(`Unknown option: ${argument}`);
    } else {
      options.patterns.push(argument);
    }
  }
  options.allow = options.allow.map((name) => name.trim()).filter(Boolean);
  return options;
};

const loadKnownClasses = (manifestOption) => {
  const manifestPath = resolve(
    manifestOption ?? resolve(repoRoot, 'public/wabi-manifest.json'),
  );
  if (existsSync(manifestPath)) {
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
    return new Set(Object.keys(manifest.classes));
  }
  if (manifestOption) throw new Error(`Manifest not found: ${manifestOption}`);
  // A fresh checkout has built CSS before it has a manifest; check against the
  // CSS directly rather than failing.
  const cssPath = resolve(repoRoot, 'dist/wabi.css');
  if (!existsSync(cssPath)) {
    throw new Error(
      'No manifest and no dist/wabi.css. Run "npm run build:css" and "npm run build:manifest".',
    );
  }
  return new Set(
    Object.keys(buildManifest(readFileSync(cssPath, 'utf8')).classes),
  );
};

const toMatcher = (patterns) => {
  const exact = new Set(patterns.filter((pattern) => !pattern.includes('*')));
  const wildcards = patterns
    .filter((pattern) => pattern.includes('*'))
    .map(
      (pattern) =>
        new RegExp(
          `^${pattern
            .split('*')
            .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
            .join('.*')}$`,
        ),
    );
  return (name) =>
    exact.has(name) || wildcards.some((regex) => regex.test(name));
};

/** Index just past the `}` that closes the `{` at `open`, skipping strings. */
const closingBrace = (text, open) => {
  let depth = 0;
  let quote = null;
  for (let index = open; index < text.length; index += 1) {
    const char = text[index];
    if (quote) {
      if (char === '\\') index += 1;
      else if (char === quote) quote = null;
      // `${` inside a template literal nests braces without leaving the string
      // for our purposes: its closing `}` is consumed as an ordinary character.
    } else if (char === '"' || char === "'" || char === '`') {
      quote = char;
    } else if (char === '{') {
      depth += 1;
    } else if (char === '}') {
      depth -= 1;
      if (depth === 0) return index + 1;
    }
  }
  return text.length;
};

/**
 * Class tokens of a static string with their offsets. A token that touches an
 * interpolation (`btn-${size}`, `{variant}`) is only a fragment of a class
 * name, so it is skipped instead of being reported as unknown.
 */
const tokensOf = (value, offset) => {
  const tokens = [];
  for (const match of value.matchAll(/\S+/g)) {
    if (/[${}<>]/.test(match[0])) continue;
    tokens.push({ name: match[0], offset: offset + match.index });
  }
  return tokens;
};

const extractClassUses = (text) => {
  const uses = [];
  // `(?<![\w-])` keeps `data-class=` and `subclass=` out.
  const attribute = /(?<![\w:.-])(?:class(?::list)?|className)\s*=\s*(["'{])/g;
  for (const match of text.matchAll(attribute)) {
    const opener = match[1];
    const start = match.index + match[0].length;
    if (opener === '{') {
      const end = closingBrace(text, start - 1);
      const expression = text.slice(start, end - 1);
      // Only string literals inside the expression can hold class names:
      // class={active ? 'is-selected' : ''}, class:list={['card', { x: flag }]}.
      for (const literal of expression.matchAll(
        /"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'|`((?:[^`\\]|\\.)*)`/g,
      )) {
        const value = literal[1] ?? literal[2] ?? literal[3];
        // An interpolated value in a template literal is not a class name.
        const staticValue = value.replace(/\S*\$\{[^}]*\}\S*/g, (hit) =>
          ' '.repeat(hit.length),
        );
        uses.push(...tokensOf(staticValue, start + literal.index + 1));
      }
    } else {
      const end = text.indexOf(opener, start);
      if (end === -1) continue;
      uses.push(...tokensOf(text.slice(start, end), start));
    }
  }
  return uses;
};

/** Classes a file defines for itself in <style> blocks or preview extraCss. */
const extractLocalClasses = (text) => {
  const blocks = [
    ...text.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/g),
    ...text.matchAll(/extraCss\s*=\s*\{\s*`((?:[^`\\]|\\.)*)`/g),
  ].map((match) => match[1]);

  const local = new Set();
  for (const css of blocks) {
    try {
      postcss.parse(css).walkRules((rule) => {
        for (const selector of rule.selectors) {
          for (const compound of scanSelector(selector)) {
            for (const name of compound.classes) local.add(name);
          }
        }
      });
    } catch {
      // Sass or interpolated CSS that postcss cannot parse: fall back to a
      // loose scan so the page's own classes are still recognised.
      for (const match of css.matchAll(/\.(-?[a-zA-Z_][\w-]*)/g))
        local.add(match[1]);
    }
  }
  return local;
};

const editDistance = (a, b) => {
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let row = 1; row <= a.length; row += 1) {
    const current = [row];
    for (let column = 1; column <= b.length; column += 1) {
      current[column] = Math.min(
        previous[column] + 1,
        current[column - 1] + 1,
        previous[column - 1] + (a[row - 1] === b[column - 1] ? 0 : 1),
      );
    }
    previous = current;
  }
  return previous[b.length];
};

const suggest = (name, known) => {
  // Beyond roughly a third of the name the "nearest" class is unrelated noise.
  const limit = Math.max(2, Math.floor(name.length / 3));
  let best = null;
  let bestDistance = limit + 1;
  for (const candidate of known) {
    if (Math.abs(candidate.length - name.length) >= bestDistance) continue;
    const distance = editDistance(name, candidate);
    if (
      distance < bestDistance ||
      (distance === bestDistance && candidate < best)
    ) {
      best = candidate;
      bestDistance = distance;
    }
  }
  return bestDistance <= limit ? best : null;
};

const lineStartsOf = (text) => {
  const starts = [0];
  for (
    let index = text.indexOf('\n');
    index !== -1;
    index = text.indexOf('\n', index + 1)
  ) {
    starts.push(index + 1);
  }
  return starts;
};

const positionOf = (lineStarts, offset) => {
  let low = 0;
  let high = lineStarts.length - 1;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (lineStarts[middle] <= offset) low = middle;
    else high = middle - 1;
  }
  return { line: low + 1, column: offset - lineStarts[low] + 1 };
};

const expandFiles = (patterns) => {
  const files = new Set();
  for (const pattern of patterns) {
    if (/[*?[{]/.test(pattern)) {
      for (const file of globSync(pattern)) files.add(file);
    } else {
      files.add(pattern);
    }
  }
  return [...files].sort();
};

const main = () => {
  let options;
  try {
    options = parseArguments(process.argv.slice(2));
  } catch (error) {
    console.error(`${error.message}\n\n${HELP}`);
    return 2;
  }
  if (options.help) {
    console.log(HELP);
    return 0;
  }
  if (options.patterns.length === 0) {
    console.error(HELP);
    return 2;
  }

  let known;
  try {
    known = loadKnownClasses(options.manifest);
  } catch (error) {
    console.error(error.message);
    return 2;
  }
  const isAllowed = toMatcher(options.allow);
  const files = expandFiles(options.patterns);
  if (files.length === 0) {
    console.error(`No files match: ${options.patterns.join(' ')}`);
    return 2;
  }

  const findings = [];
  let checked = 0;
  for (const file of files) {
    let text;
    try {
      text = readFileSync(file, 'utf8');
    } catch {
      console.error(`Cannot read ${file}`);
      return 2;
    }
    const local = options.localStyles ? extractLocalClasses(text) : new Set();
    const lineStarts = lineStartsOf(text);
    const display = relative(process.cwd(), resolve(file)) || file;

    for (const use of extractClassUses(text)) {
      checked += 1;
      if (known.has(use.name) || local.has(use.name) || isAllowed(use.name))
        continue;
      findings.push({
        file: display,
        ...positionOf(lineStarts, use.offset),
        class: use.name,
        suggestion: suggest(use.name, known),
      });
    }
  }

  if (options.json) {
    console.log(
      JSON.stringify({ files: files.length, checked, findings }, null, 2),
    );
  } else {
    for (const finding of findings) {
      const hint = finding.suggestion
        ? ` (did you mean "${finding.suggestion}"?)`
        : '';
      console.log(
        `${finding.file}:${finding.line}:${finding.column}  unknown class "${finding.class}"${hint}`,
      );
    }
    const distinct = new Set(findings.map((finding) => finding.class)).size;
    console.log(
      findings.length === 0
        ? `OK: ${checked} class uses in ${files.length} file(s), all defined by Wabi CSS.`
        : `${findings.length} unknown class use(s), ${distinct} distinct, in ${checked} class uses across ${files.length} file(s).`,
    );
  }
  return findings.length === 0 ? 0 : 1;
};

process.exitCode = main();
