#!/usr/bin/env node
// Builds the machine-readable manifest of everything dist/wabi.css styles:
// class names, :root custom properties and attribute/ARIA hooks, each with the
// cascade layer it is defined in. LLMs and coding agents do not know Wabi and
// invent class names; the manifest is the list they (and check-classes.mjs)
// can be held to.
//
// It reads the built CSS rather than the SCSS on purpose: the built file is
// what ships, and Sass loops/maps (e.g. $wa-colors) are already expanded there.
//
// Usage: node scripts/ai/build-manifest.mjs [--css dist/wabi.css] [--out <file>]...

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import postcss from 'postcss';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const UNLAYERED = '(unlayered)';

const IDENT_START = /[a-zA-Z_\u0080-￿\\-]/;
const IDENT_CHAR = /[\w\u0080-￿-]/;

/** Read a CSS identifier starting at `start`, resolving backslash escapes. */
const readIdent = (selector, start) => {
  let index = start;
  let name = '';
  while (index < selector.length) {
    const char = selector[index];
    if (char === '\\') {
      const hex = /^[0-9a-fA-F]{1,6}\s?/.exec(selector.slice(index + 1));
      if (hex) {
        name += String.fromCodePoint(parseInt(hex[0], 16));
        index += 1 + hex[0].length;
      } else {
        name += selector[index + 1] ?? '';
        index += 2;
      }
    } else if (IDENT_CHAR.test(char)) {
      name += char;
      index += 1;
    } else {
      break;
    }
  }
  return { name, end: index };
};

/** Split `[name op "value" i]` (without the brackets) into its parts. */
const parseAttribute = (body) => {
  const match =
    /^\s*([\w-]+)\s*(?:([~|^$*]?=)\s*(?:"([^"]*)"|'([^']*)'|([^\s\]]+)))?/.exec(
      body,
    );
  if (!match) return null;
  return {
    name: match[1].toLowerCase(),
    operator: match[2] ?? null,
    value: match[3] ?? match[4] ?? match[5] ?? null,
  };
};

/**
 * Walk one selector and group what it names into compound selectors, so that
 * `.chip.solid` records that `.solid` is a modifier of `.chip`, and
 * `article.card` that `.card` is written on <article>.
 * A hand-rolled scanner keeps this script free of extra dependencies; it only
 * needs classes, attributes and type names, not a full selector AST.
 */
const scanSelector = (selector) => {
  const compounds = [];
  const newCompound = () => {
    const compound = { classes: [], attributes: [], element: null };
    compounds.push(compound);
    return compound;
  };
  // Functional pseudo-classes (:not(), :is(), :has()) open their own compound
  // and hand back to the outer one when they close: `a:not(.x).y`.
  const stack = [newCompound()];
  let index = 0;

  while (index < selector.length) {
    const char = selector[index];
    const current = stack[stack.length - 1];

    if (char === '"' || char === "'") {
      const close = selector.indexOf(char, index + 1);
      index = close === -1 ? selector.length : close + 1;
    } else if (char === '[') {
      const close = selector.indexOf(']', index);
      const end = close === -1 ? selector.length : close;
      const attribute = parseAttribute(selector.slice(index + 1, end));
      if (attribute) current.attributes.push(attribute);
      index = end + 1;
    } else if (char === '.' && IDENT_START.test(selector[index + 1] ?? '')) {
      const { name, end } = readIdent(selector, index + 1);
      current.classes.push(name);
      index = end;
    } else if (char === '#' || char === ':') {
      // Skip the id / pseudo name so it is not mistaken for a type selector.
      index += 1;
      while (selector[index] === ':') index += 1;
      index = readIdent(selector, index).end;
    } else if (char === '(') {
      stack.push(newCompound());
      index += 1;
    } else if (char === ')') {
      if (stack.length > 1) stack.pop();
      index += 1;
    } else if (/[\s>+~,]/.test(char)) {
      stack[stack.length - 1] = newCompound();
      index += 1;
    } else if (/[a-zA-Z]/.test(char)) {
      const { name, end } = readIdent(selector, index);
      // `2n+1`, `ltr`, `of` inside :nth-child()/:dir() also land here; they sit
      // in a compound with no class or attribute, so they are never reported.
      if (!current.element) current.element = name.toLowerCase();
      index = end;
    } else {
      index += 1;
    }
  }
  return compounds;
};

const layerOf = (node) => {
  const names = [];
  for (let parent = node.parent; parent; parent = parent.parent) {
    if (parent.type === 'atrule' && parent.name === 'layer') {
      names.unshift(parent.params.trim());
    }
  }
  return names.length > 0 ? names.join('.') : UNLAYERED;
};

const insideKeyframes = (node) => {
  for (let parent = node.parent; parent; parent = parent.parent) {
    if (parent.type === 'atrule' && /keyframes$/.test(parent.name)) return true;
  }
  return false;
};

const byCodePoint = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const sorted = (set) => [...set].sort(byCodePoint);

/** Build the manifest object from CSS text. */
export { scanSelector };

export const buildManifest = (css, { version = null } = {}) => {
  const root = postcss.parse(css);

  let layerOrder = [];
  const layersSeen = [];
  const classes = new Map();
  const customProperties = new Map();
  const attributes = new Map();

  const entry = (map, key, create) => {
    if (!map.has(key)) map.set(key, create());
    return map.get(key);
  };

  root.walkAtRules('layer', (atRule) => {
    if (!atRule.nodes && layerOrder.length === 0) {
      // The statement form (`@layer a, b, c;`) fixes the cascade order.
      layerOrder = atRule.params.split(',').map((name) => name.trim());
    } else if (atRule.nodes) {
      const name = layerOf(atRule.first ?? atRule);
      const full = atRule.first ? name : `${layerOf(atRule)}.${atRule.params}`;
      if (!layersSeen.includes(full)) layersSeen.push(full);
    }
  });

  root.walkRules((rule) => {
    if (insideKeyframes(rule)) return;
    const layer = layerOf(rule);
    const selectors = rule.selectors;

    for (const selector of selectors) {
      for (const compound of scanSelector(selector)) {
        for (const name of compound.classes) {
          const record = entry(classes, name, () => ({
            layers: new Set(),
            with: new Set(),
            on: new Set(),
          }));
          record.layers.add(layer);
          for (const other of compound.classes) {
            if (other !== name) record.with.add(other);
          }
          if (compound.element) record.on.add(compound.element);
        }
        for (const attribute of compound.attributes) {
          const record = entry(attributes, attribute.name, () => ({
            layers: new Set(),
            values: new Set(),
          }));
          record.layers.add(layer);
          if (attribute.value !== null) record.values.add(attribute.value);
        }
      }
    }

    if (selectors.some((selector) => selector.includes(':root'))) {
      for (const node of rule.nodes) {
        if (node.type !== 'decl' || !node.prop.startsWith('--')) continue;
        const record = entry(customProperties, node.prop, () => ({
          layers: new Set(),
          // The first definition is the default; later ones are theme or
          // breakpoint overrides of the same token.
          value: node.value.replace(/\s+/g, ' ').trim(),
        }));
        record.layers.add(layer);
      }
    }
  });

  // Sub-layers in cascade order: top-level order first, then source order.
  const layers = [...layersSeen].sort((a, b) => {
    const rank = (name) => {
      const index = layerOrder.indexOf(name.split('.')[0]);
      return index === -1 ? layerOrder.length : index;
    };
    return rank(a) - rank(b) || layersSeen.indexOf(a) - layersSeen.indexOf(b);
  });

  const classEntries = sorted(classes.keys()).map((name) => {
    const record = classes.get(name);
    const value = { layers: sorted(record.layers) };
    if (record.with.size > 0) value.with = sorted(record.with);
    if (record.on.size > 0) value.on = sorted(record.on);
    return [name, value];
  });

  const propertyEntries = sorted(customProperties.keys()).map((name) => {
    const record = customProperties.get(name);
    return [name, { layers: sorted(record.layers), value: record.value }];
  });

  const attributeEntries = sorted(attributes.keys()).map((name) => {
    const record = attributes.get(name);
    return [
      name,
      { layers: sorted(record.layers), values: sorted(record.values) },
    ];
  });

  return {
    name: 'wabi-css',
    version,
    description:
      'Every class, :root custom property and attribute/ARIA hook styled by dist/wabi.css, with the cascade layer(s) defining it. `with` lists classes found in the same compound selector (modifier relationships), `on` the element types the class is written on.',
    layerOrder,
    layers,
    counts: {
      classes: classEntries.length,
      customProperties: propertyEntries.length,
      attributes: attributeEntries.length,
    },
    classes: Object.fromEntries(classEntries),
    customProperties: Object.fromEntries(propertyEntries),
    attributes: Object.fromEntries(attributeEntries),
  };
};

const parseArguments = (argv) => {
  const options = { css: 'dist/wabi.css', out: [] };
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === '--css') options.css = argv[(index += 1)];
    else if (argument === '--out') options.out.push(argv[(index += 1)]);
    else if (argument === '--help' || argument === '-h') options.help = true;
    else throw new Error(`Unknown argument: ${argument}`);
  }
  if (options.out.length === 0) options.out.push('public/wabi-manifest.json');
  return options;
};

const main = () => {
  const options = parseArguments(process.argv.slice(2));
  if (options.help) {
    console.log(
      'Usage: node scripts/ai/build-manifest.mjs [--css dist/wabi.css] [--out <file>]...\n' +
        'Default output: public/wabi-manifest.json',
    );
    return;
  }

  const cssPath = resolve(repoRoot, options.css);
  let css;
  try {
    css = readFileSync(cssPath, 'utf8');
  } catch {
    console.error(
      `Cannot read ${relative(repoRoot, cssPath)}. Run "npm run build:css" first.`,
    );
    process.exitCode = 1;
    return;
  }

  const { version } = JSON.parse(
    readFileSync(resolve(repoRoot, 'package.json'), 'utf8'),
  );
  const manifest = buildManifest(css, { version });
  const json = `${JSON.stringify(manifest, null, 2)}\n`;

  for (const out of options.out) {
    const outPath = resolve(repoRoot, out);
    mkdirSync(dirname(outPath), { recursive: true });
    writeFileSync(outPath, json);
    console.log(
      `${relative(repoRoot, outPath)}: ${manifest.counts.classes} classes, ` +
        `${manifest.counts.customProperties} custom properties, ` +
        `${manifest.counts.attributes} attributes (${Buffer.byteLength(json)} bytes)`,
    );
  }
};

// Only run as a CLI: check-classes.mjs imports buildManifest from this file.
if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  main();
}
