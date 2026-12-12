// Measures how much every hover state and keyboard-focus state differs from the resting state
// on an already built docs site (./docs-dist), in headless Chromium. Like a11y.mjs it does not
// build: it only fails fast when the folder is missing.
//
// Keyboard focus is measured the way WCAG 2.4.13 (Focus Appearance) does: take the pixels that
// change between the resting and the focused state, compute the WCAG contrast ratio between each
// pixel's colour before and after, and count the pixels where it is at least 3:1. Focus passes
// when that count (in CSS px²) is at least a 2 CSS px line along the shorter side of the
// element's content box (a label is sized by its checkbox or radio).
//
// Hover is held to less on purpose: WCAG sets no contrast for it, and the framework keeps it
// quiet (a slight change of background). It passes when anything visibly changes; the report
// still gives its contrast figures.
//
// Usage:
//   npm run test:state-contrast
//   npm run test:state-contrast -- --filter /demo/ --report state-contrast.json
//   npm run test:state-contrast -- --only "button.outline" --save-clips ./clips
import { existsSync, createReadStream, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { availableParallelism } from 'node:os';
import { dirname, extname, join, normalize, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { inflateSync } from 'node:zlib';
import { chromium } from 'playwright';

const repositoryRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

// One desktop viewport at 1 device pixel per CSS pixel, so that a pixel count is a CSS px² count
// and the threshold needs no scaling.
const VIEWPORT = { width: 1280, height: 800 };
const COLOR_SCHEMES = ['light', 'dark'];
const STATES = ['hover', 'focus'];

// Folders that hold build assets or the search index fragments, not pages a visitor opens.
const SKIPPED_DIRECTORIES = new Set(['_astro', 'pagefind']);

const QUIET_PERIOD_MS = 250;
const SETTLE_TIMEOUT_MS = 10_000;

const MINIMUM_CONTRAST = 3;
// Thickness of the line, along the element's shorter side, that has to change by
// MINIMUM_CONTRAST, in CSS px.
const REQUIRED_LINE_WIDTH = 2;
// The focus ring is a 3px outline with a 2px offset plus a 2px box-shadow; 10px keeps all of it
// inside the clip with room to spare.
const CLIP_MARGIN = 10;
// A popup's shadow and arrow reach this far outside its box.
const POPUP_HALO = 12;
// A screenshot is only trusted once two consecutive captures are identical.
const MAXIMUM_CAPTURE_ATTEMPTS = 6;

const EXIT_FAILURES = 1;
const EXIT_USAGE = 2;

// Elements a pointer and (mostly) a keyboard can operate.
const INTERACTIVE_SELECTOR = [
  'a[href]',
  'button',
  'input:not([type="hidden"])',
  'select',
  'textarea',
  'summary',
  '[role="button"]',
  '[role="tab"]',
  '[role="switch"]',
  '[role="checkbox"]',
  '[role="radio"]',
  '[role="menuitem"]',
  '[role="menuitemradio"]',
  '[role="menuitemcheckbox"]',
  '[role="option"]',
  '[role="treeitem"]',
  '[role="link"]',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

// Elements that never take focus themselves but have a :hover rule in scss/ (or wrap a control
// whose pointer target they extend): checkbox/radio labels, rows of .hoverable tables
// (content/_table.scss), the tree item label (components/_tree.scss), the file drop zone
// (content/_form.scss) and the carousel dots (components/_carousel.scss).
const HOVER_ONLY_SELECTOR = [
  'label:has(input[type="checkbox"], input[type="radio"])',
  'table.hoverable tbody tr',
  '[role="treeitem"] > .tree-label',
  '.file-dropzone',
  '.carousel-dot',
].join(', ');

// Candidates that take focus but have nothing for a pointer to do, so a hover state has nothing
// to indicate: their focus is still measured, their hover is listed as not applicable with the
// reason. The first match wins.
const HOVER_NOT_APPLICABLE = [
  [
    '[role="region"], .scroller, pre[tabindex], .carousel-track',
    'a scroll container that takes focus only so that a keyboard can scroll it',
  ],
  ['[role="tabpanel"]', 'a tab panel takes focus only so that a keyboard can reach its content'],
  [
    '[role="listbox"], [role="tree"], [role="menu"], [role="tablist"], [role="grid"]',
    'a composite widget: the pointer hovers its items, which are measured on their own',
  ],
  [
    '[role="treeitem"]:has(> [role="group"])',
    'a tree item with nested items: the pointer hovers its label (.tree-label), which is measured on its own',
  ],
  ['a.skip-link', 'only shown on focus, so there is nothing on screen to hover'],
  [
    ':is([role="option"], [role="treeitem"], [role="menuitem"])[data-active="true"]',
    'the active descendant already wears the hover fill at rest, so hovering it has nothing left to change',
  ],
];

// What a reader needs in order to tell what a state changes on the element.
const STYLE_PROPERTIES = [
  'color',
  'background-color',
  'background-image',
  'border-top-color',
  'border-right-color',
  'border-bottom-color',
  'border-left-color',
  'outline-color',
  'outline-style',
  'outline-width',
  'outline-offset',
  'box-shadow',
  'text-decoration-line',
  'text-decoration-color',
  'text-decoration-style',
  'text-decoration-thickness',
  'font-weight',
  'opacity',
  'filter',
  'transform',
  'cursor',
];

// An ancestor that reacts to the same pointer or focus (:hover on a table row, :focus-within on
// a field) changes pixels inside the clip too; these are enough to notice that.
const ANCESTOR_STYLE_PROPERTIES = [
  'background-color',
  'border-top-color',
  'border-bottom-color',
  'outline-style',
  'outline-color',
  'box-shadow',
];

const CONTENT_TYPES = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
};

const fail = (message) => {
  console.error(message);
  process.exit(EXIT_USAGE);
};

const readOptions = () => {
  let parsed;
  try {
    parsed = parseArgs({
      options: {
        dir: { type: 'string', default: 'docs-dist' },
        filter: { type: 'string', multiple: true, default: [] },
        scheme: { type: 'string', multiple: true, default: [] },
        samples: { type: 'string' },
        concurrency: { type: 'string' },
        report: { type: 'string' },
        only: { type: 'string' },
        'save-clips': { type: 'string' },
        help: { type: 'boolean', short: 'h', default: false },
      },
    });
  } catch (error) {
    fail(`${error.message}\nRun with --help for the options.`);
  }
  const { values } = parsed;

  if (values.help) {
    console.log(
      [
        'Usage: npm run test:state-contrast -- [options]',
        '',
        '  --filter <prefix>     Only measure pages whose path starts with the prefix (default: /demo/).',
        '                        Repeat the option to measure several sections.',
        '  --scheme <name>       light or dark; repeat for both (default: both).',
        '  --samples <n>         Elements measured per signature and page (default: 2).',
        '  --concurrency <n>     Pages measured at the same time (default: CPU count, at most 4).',
        '  --report <file>       Also write every measurement as JSON to this file.',
        '  --only <text>         Only measure signatures that contain this text.',
        '  --save-clips <folder> Save the resting and state screenshots that were compared.',
        '  --dir <folder>        Built site to measure (default: docs-dist).',
      ].join('\n')
    );
    process.exit(0);
  }

  const readWholeNumber = (name, fallback, maximum) => {
    if (values[name] === undefined) return fallback;
    const number = Number(values[name]);
    if (!Number.isInteger(number) || number < 1 || number > maximum) {
      fail(`--${name} must be a whole number between 1 and ${maximum}.`);
    }
    return number;
  };

  // Every page gets its own Chromium page that takes screenshots all the time; more than a few
  // at once makes them starve each other.
  const concurrency = readWholeNumber('concurrency', Math.min(availableParallelism(), 4), 16);
  const samplesPerSignature = readWholeNumber('samples', 2, 50);

  const colorSchemes = values.scheme.length === 0 ? COLOR_SCHEMES : [...new Set(values.scheme)];
  for (const colorScheme of colorSchemes) {
    if (!COLOR_SCHEMES.includes(colorScheme)) fail(`--scheme must be one of ${COLOR_SCHEMES.join(', ')}.`);
  }

  // "demo" and "/demo" should both work; a missing leading slash would never match a path.
  const filters = (values.filter.length === 0 ? ['/demo/'] : values.filter).map((prefix) =>
    prefix.startsWith('/') ? prefix : `/${prefix}`
  );

  return {
    siteDirectory: resolve(repositoryRoot, values.dir),
    filters,
    colorSchemes,
    samplesPerSignature,
    concurrency,
    reportFile: values.report === undefined ? null : resolve(values.report),
    onlySignaturesContaining: values.only ?? null,
    clipDirectory: values['save-clips'] === undefined ? null : resolve(values['save-clips']),
  };
};

const findPagePaths = (siteDirectory) => {
  const pagePaths = [];
  const walk = (directory) => {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        if (!SKIPPED_DIRECTORIES.has(entry.name)) walk(join(directory, entry.name));
      } else if (entry.name === 'index.html') {
        const urlDirectory = relative(siteDirectory, directory).split(sep).join('/');
        pagePaths.push(urlDirectory === '' ? '/' : `/${urlDirectory}/`);
      }
    }
  };
  walk(siteDirectory);
  return pagePaths.sort();
};

const startStaticServer = (siteDirectory) => {
  const notFoundFile = join(siteDirectory, '404.html');

  const resolveFile = (requestPath) => {
    let decodedPath;
    try {
      decodedPath = decodeURIComponent(requestPath);
    } catch {
      return null;
    }
    const filePath = normalize(join(siteDirectory, decodedPath));
    // Requests are untrusted input even on localhost: never serve anything above the site root.
    if (filePath !== siteDirectory && !filePath.startsWith(siteDirectory + sep)) return null;
    if (!existsSync(filePath)) return null;
    if (!statSync(filePath).isDirectory()) return filePath;
    const indexFile = join(filePath, 'index.html');
    return existsSync(indexFile) ? indexFile : null;
  };

  const server = createServer((request, response) => {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      response.writeHead(405).end();
      return;
    }
    const { pathname } = new URL(request.url ?? '/', 'http://localhost');
    const filePath = resolveFile(pathname);

    if (filePath === null) {
      if (existsSync(notFoundFile)) {
        response.writeHead(404, { 'Content-Type': CONTENT_TYPES['.html'] });
        createReadStream(notFoundFile).pipe(response);
      } else {
        response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Not found');
      }
      return;
    }

    response.writeHead(200, {
      'Content-Type': CONTENT_TYPES[extname(filePath).toLowerCase()] ?? 'application/octet-stream',
    });
    if (request.method === 'HEAD') {
      response.end();
      return;
    }
    createReadStream(filePath).pipe(response);
  });

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    // Port 0 lets the OS pick a free port, so parallel runs and a running dev server do not clash.
    // Loopback only: the built site should not be reachable from the network during a test run.
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, origin: `http://127.0.0.1:${server.address().port}` });
    });
  });
};

// Installed in every document before its own scripts run (an init script), so the helpers
// survive the reloads that put a page back into its initial state. Everything the Node side
// needs from the page goes through window.__stateContrast.
const installPageHelpers = (config) => {
  const allCandidatesSelector = `${config.interactiveSelector}, ${config.hoverOnlySelector}`;
  const colorProbe = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true });

  // Computed colours come back in whatever space they were written in (oklch(), color-mix()
  // results as oklab() or color(srgb ...)). A hex value next to it is what a reader can compare
  // with the pixel colours in the report.
  const withHex = (value) => {
    if (!/^(rgb|oklch|oklab|color|lab|lch|hsl|hwb)/.test(value)) return value;
    colorProbe.clearRect(0, 0, 1, 1);
    colorProbe.fillStyle = '#000';
    colorProbe.fillStyle = value;
    colorProbe.fillRect(0, 0, 1, 1);
    const [red, green, blue, alpha] = colorProbe.getImageData(0, 0, 1, 1).data;
    const hex = [red, green, blue, ...(alpha === 255 ? [] : [alpha])]
      .map((channel) => channel.toString(16).padStart(2, '0'))
      .join('');
    return `${value} (#${hex})`;
  };

  const readStyles = (element, pseudoElement, properties) => {
    const computed = getComputedStyle(element, pseudoElement);
    // A pseudo-element that is not generated has nothing a state could change.
    if (pseudoElement && (computed.content === 'none' || computed.content === 'normal')) return null;
    const styles = {};
    for (const property of properties) {
      const value = computed.getPropertyValue(property);
      styles[property] = property.endsWith('color') ? withHex(value) : value;
    }
    // Border, outline and text-decoration colours default to currentcolor, so they "change" with
    // every colour change even when nothing is drawn with them. Blanking the ones that paint
    // nothing keeps the list of differences down to what can be seen.
    const blank = (property) => {
      if (property in styles) styles[property] = config.notPainted;
    };
    for (const side of ['top', 'right', 'bottom', 'left']) {
      if (computed.getPropertyValue(`border-${side}-width`) === '0px') blank(`border-${side}-color`);
    }
    if (computed.outlineStyle === 'none') ['outline-color', 'outline-width', 'outline-offset'].forEach(blank);
    if (computed.textDecorationLine === 'none') {
      ['text-decoration-color', 'text-decoration-style', 'text-decoration-thickness'].forEach(blank);
    }
    return styles;
  };

  // A structural path: it has to find the same element again after a reload, which ids alone
  // cannot do because most elements have none.
  const pathOf = (element) => {
    const steps = [];
    for (let node = element; node && node !== document.documentElement; node = node.parentElement) {
      let position = 1;
      for (let sibling = node.previousElementSibling; sibling; sibling = sibling.previousElementSibling) {
        if (sibling.localName === node.localName) position += 1;
      }
      steps.unshift(`${node.localName}:nth-of-type(${position})`);
    }
    return `html > ${steps.join(' > ')}`;
  };

  const locate = (path) => document.querySelector(path);

  const classesOf = (element) => [...element.classList].sort().map((name) => `.${name}`).join('');

  const shortSelector = (element) =>
    element.localName + (element.id ? `#${element.id}` : '') + classesOf(element);

  // What makes two elements look and behave alike: the same kind of element with the same
  // classes and state, inside the same kind of component, on the same backdrop colour (a focus
  // ring that is clear on the page can be faint on a tinted card).
  const signatureOf = (element) => {
    let own = element.localName;
    if (element.localName === 'input') own += `[type=${element.type}]`;
    const role = element.getAttribute('role');
    if (role) own += `[role=${role}]`;
    own += classesOf(element);
    for (const name of config.stateAttributes) {
      const value = element.getAttribute(name);
      if (value !== null) own += `[${name}${value === '' ? '' : `=${value}`}]`;
    }
    if (element.matches('input:checked')) own += ':checked';
    if (element.matches('input:indeterminate')) own += ':indeterminate';
    if (element.localName === 'summary' && element.parentElement?.open) own += ':open';

    const context = [];
    let backdrop = null;
    for (let node = element.parentElement; node && node !== document.documentElement; node = node.parentElement) {
      if (backdrop === null) {
        const backgroundColor = getComputedStyle(node).backgroundColor;
        if (!/(, 0\)|\/ 0\)|^transparent)$/.test(backgroundColor)) backdrop = withHex(backgroundColor);
      }
      if (node === document.body || context.length === 3) continue;
      const nodeRole = node.getAttribute('role');
      if (node.classList.length > 0 || nodeRole || config.contextTags.includes(node.localName)) {
        context.unshift(node.localName + classesOf(node) + (nodeRole ? `[role=${nodeRole}]` : ''));
      }
    }
    const backdropHex = backdrop?.match(/\((#[0-9a-f]+)\)$/)?.[1] ?? backdrop ?? 'canvas';
    return `${own}  in: ${context.join(' > ') || '(page)'}  on: ${backdropHex}`;
  };

  const isRendered = (element) =>
    element.checkVisibility({ visibilityProperty: true, opacityProperty: true });

  const isDisabled = (element) => {
    if (element.matches(':disabled, [aria-disabled="true"]')) return true;
    if (element.closest('[inert], [aria-disabled="true"], fieldset:disabled') !== null) return true;
    // A label is as inoperable as the control it labels.
    if (element.localName === 'label' && element.control?.disabled) return true;
    return false;
  };

  // Why a candidate is not on screen, and how it could be brought there without operating the
  // candidate itself. Only one level is opened; a menu inside a closed dialog stays unmeasured.
  const findRevealStep = (element) => {
    // The scroll-to-top button is hidden by its own attribute until the page has been scrolled.
    if (element.hidden && element.matches('.scroll-top-btn')) return { kind: 'scroll', node: element };
    for (let node = element.parentElement; node && node !== document.body; node = node.parentElement) {
      if (node.matches('details:not([open])')) return { kind: 'details', node };
      if (node.matches('li.list > ul')) return { kind: 'hover-menu', node };
      if (node.matches('dialog:not([open])')) return { kind: 'dialog', node };
      if (node.matches('[popover]:not(:popover-open)')) return { kind: 'popover', node };
      if (node.id) {
        const trigger = document.querySelector(
          `[aria-controls~="${CSS.escape(node.id)}"]:is([aria-expanded="false"], [aria-selected="false"])`
        );
        if (trigger && !isRendered(node)) return { kind: 'controlled', node };
      }
    }
    return null;
  };

  const textSampleOf = (element) => {
    const text =
      element.innerText?.trim() ||
      element.getAttribute('aria-label') ||
      element.getAttribute('placeholder') ||
      element.getAttribute('title') ||
      (typeof element.value === 'string' ? element.value : '') ||
      element.getAttribute('name') ||
      '';
    return text.replace(/\s+/g, ' ').slice(0, 40);
  };

  const collectCandidates = () =>
    [...document.querySelectorAll(allCandidatesSelector)].map((element) => {
      const rect = element.getBoundingClientRect();
      const visible = element.checkVisibility({ visibilityProperty: true }) && rect.width > 0 && rect.height > 0;
      const revealStep = visible ? null : findRevealStep(element);
      return {
        path: pathOf(element),
        selector: shortSelector(element),
        signature: signatureOf(element),
        text: textSampleOf(element),
        hoverOnly: !element.matches(config.interactiveSelector),
        hoverNotApplicable: config.hoverNotApplicable.find(([selector]) => element.matches(selector))?.[1] ?? null,
        visible,
        disabled: isDisabled(element),
        reveal: revealStep && {
          kind: revealStep.kind,
          path: pathOf(revealStep.node),
          selector: shortSelector(revealStep.node),
        },
      };
    });

  // Opens the container a hidden candidate sits in. The opener is operated from script, not
  // with the pointer, so nothing is left hovered or pressed.
  const reveal = ({ kind, path }) => {
    const node = locate(path);
    if (!node) return false;
    const controls = node.id
      ? [...document.querySelectorAll(`[aria-controls~="${CSS.escape(node.id)}"], [popovertarget="${CSS.escape(node.id)}"]`)]
      : [];
    // A popover is positioned against its trigger, so the trigger has to be in the viewport
    // for the popover to be.
    controls[0]?.scrollIntoView({ block: 'center', behavior: 'instant' });
    if (kind === 'details') node.open = true;
    else if (kind === 'dialog') node.showModal();
    else if (kind === 'popover') {
      controls[0]?.click();
      if (!node.matches(':popover-open')) node.showPopover();
    }
    // The nav dropdown without <details> (components/_dropdown.scss, li.list) is open only
    // while it is hovered or holds focus. The same declaration as an inline style keeps it open
    // with the pointer parked elsewhere, which a resting picture of its items needs.
    else if (kind === 'hover-menu') node.style.display = 'flex';
    else if (kind === 'scroll') window.scrollTo(0, document.documentElement.scrollHeight);
    else {
      // A combobox list is controlled by its input, but it is the toggle button next to it
      // (which carries no aria-controls) that opens it on a click: try the controls first and
      // then the buttons that share a parent with the container, until it shows.
      for (const control of [...controls, ...(node.parentElement?.querySelectorAll('button') ?? [])]) {
        if (!isRendered(node) && !node.contains(control)) control.click();
      }
    }
    return true;
  };

  const nextFrames = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));

  // Same idea as in a11y.mjs: the docs apply fixes from their own scripts after "load", so the
  // page is only measured once its DOM has stopped changing.
  const settle = async ({ quietPeriodMs, timeoutMs }) => {
    const startedAt = performance.now();
    if (document.readyState !== 'complete') {
      await new Promise((resolve) => window.addEventListener('load', resolve, { once: true }));
    }
    await document.fonts.ready;
    await nextFrames();
    return new Promise((resolve) => {
      let quietTimer;
      const finish = (settled) => {
        clearTimeout(quietTimer);
        observer.disconnect();
        resolve(settled);
      };
      const restartQuietTimer = () => {
        clearTimeout(quietTimer);
        quietTimer = setTimeout(() => finish(true), quietPeriodMs);
      };
      const observer = new MutationObserver(() => {
        if (performance.now() - startedAt > timeoutMs) finish(false);
        else restartQuietTimer();
      });
      observer.observe(document.documentElement, {
        attributes: true,
        childList: true,
        characterData: true,
        subtree: true,
      });
      restartQuietTimer();
    });
  };

  const session = {
    domChanged: false,
    openPopoverCount: 0,
    renderedBeforeState: new Set(),
  };

  // Hovering or focusing must not leave anything behind for the next measurement. A script that
  // reacted by changing the DOM (a menu that opened, a roving tabindex that moved) is the sign
  // that the page has to be reloaded. Only <body> is watched: Playwright adds a <style> to the
  // document element for every screenshot.
  const startWatching = () => {
    session.domChanged = false;
    session.openPopoverCount = document.querySelectorAll(':popover-open').length;
    session.observer?.disconnect();
    session.observer = new MutationObserver(() => {
      session.domChanged = true;
    });
    session.observer.observe(document.body, { attributes: true, childList: true, subtree: true });
  };

  // Transitions are already switched off by the injected style; this covers what that style
  // cannot reach (the Web Animations API, or an !important transition in a cascade layer, which
  // beats an unlayered !important).
  const finishAnimations = () => {
    for (const animation of document.getAnimations()) {
      try {
        animation.finish();
      } catch {
        // An endless animation cannot be finished; the capture loop reports it as unstable.
      }
    }
  };

  const rectOf = (element) => {
    const { x, y, width, height } = element.getBoundingClientRect();
    return { x, y, width, height };
  };

  // The content box: padding and border only widen the target, and an underline under a short
  // word should be judged against the word, not against the padded box around it.
  const contentRectOf = (element) => {
    const { width, height } = element.getBoundingClientRect();
    const style = getComputedStyle(element);
    const sum = (...properties) => properties.reduce((total, property) => total + (parseFloat(style[property]) || 0), 0);
    return {
      width: Math.max(0, width - sum('paddingLeft', 'paddingRight', 'borderLeftWidth', 'borderRightWidth')),
      height: Math.max(0, height - sum('paddingTop', 'paddingBottom', 'borderTopWidth', 'borderBottomWidth')),
    };
  };

  // Scrolls the element to the middle and decides where the pointer rests and where it hovers.
  const place = async (path) => {
    const element = locate(path);
    if (!element || !element.checkVisibility({ visibilityProperty: true })) return null;
    element.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
    // An anchored popover follows its trigger one frame after the scroll; a box read before
    // that points at where the element used to be.
    await nextFrames();
    const rect = rectOf(element);
    const viewportWidth = document.documentElement.clientWidth;
    const viewportHeight = document.documentElement.clientHeight;

    // The resting pointer must be away from the element and must not hover anything that has a
    // state of its own (another control, a hoverable row, a tooltip trigger).
    const keepOut = 2 * config.clipMargin;
    const isAwayFromElement = ([x, y]) =>
      x < rect.x - keepOut || x > rect.x + rect.width + keepOut || y < rect.y - keepOut || y > rect.y + rect.height + keepOut;
    const hoversNothing = ([x, y]) => {
      const hit = document.elementFromPoint(x, y);
      return hit === null || hit.closest(`${allCandidatesSelector}, [role="tooltip"], li.list`) === null;
    };
    // A pseudo-element can reach far outside the box: the summary of an open details.dropdown
    // stretches its ::before over the whole viewport (to catch the click that closes the menu),
    // so a spot that is away from the box can still hover the element.
    const leavesElement = ([x, y]) => {
      const hit = document.elementFromPoint(x, y);
      return hit === null || !element.contains(hit);
    };
    const corners = [
      [1, 1],
      [viewportWidth - 2, 1],
      [1, viewportHeight - 2],
      [viewportWidth - 2, viewportHeight - 2],
      [1, Math.round(viewportHeight / 2)],
      [viewportWidth - 2, Math.round(viewportHeight / 2)],
      [Math.round(viewportWidth / 2), 1],
      [Math.round(viewportWidth / 2), viewportHeight - 2],
    ];
    // The only thing painted over that ::before is the open menu itself: its padding, next to
    // the items rather than on them, is a resting spot that hovers neither the summary nor a row.
    const openMenu = element.matches('details[open] > summary') ? element.nextElementSibling : null;
    if (openMenu) {
      const menu = openMenu.getBoundingClientRect();
      const inset = 2;
      corners.push(
        [menu.left + inset, menu.bottom - inset],
        [menu.right - inset, menu.bottom - inset],
        [menu.left + inset, menu.top + inset],
        [menu.right - inset, menu.top + inset]
      );
    }
    const parkingSpot =
      corners.find((point) => isAwayFromElement(point) && hoversNothing(point) && leavesElement(point)) ??
      corners.find((point) => isAwayFromElement(point) && hoversNothing(point)) ??
      corners.find((point) => isAwayFromElement(point)) ??
      corners[0];

    // The centre first; when something else lies over it (a floating label, a sticky header),
    // any other point of the element that the pointer can really reach.
    const left = Math.max(rect.x, 0);
    const top = Math.max(rect.y, 0);
    const right = Math.min(rect.x + rect.width, viewportWidth);
    const bottom = Math.min(rect.y + rect.height, viewportHeight);
    const reaches = ([x, y]) => {
      const hit = document.elementFromPoint(x, y);
      return hit !== null && element.contains(hit);
    };
    // A container that is a candidate itself (a focusable listbox, a scrollable region, a tree
    // item with nested items) is mostly covered by candidates of its own. Hovering one of those
    // shows that descendant's hover state, not the container's.
    const nestedCandidateAt = ([x, y]) => {
      const nearest = document.elementFromPoint(x, y)?.closest(allCandidatesSelector);
      return nearest && nearest !== element && element.contains(nearest) ? nearest : null;
    };
    let centre = [(left + right) / 2, (top + bottom) / 2];
    if (element.matches('input[type="file"]')) {
      // The only part of a file input with a hover style is its button, which sits at the
      // inline start, not in the middle.
      const inset = Math.min(24, (right - left) / 4);
      centre = [getComputedStyle(element).direction === 'rtl' ? right - inset : left + inset, centre[1]];
    }
    let hoverPoint = null;
    let coveredBy = null;
    let hoveredThrough = null;
    if (right > left && bottom > top) {
      const fractions = [0.5, 0.25, 0.75, 0.1, 0.9, 0.02, 0.98];
      const gridPoints = fractions.flatMap((fractionY) =>
        fractions.map((fractionX) => [left + (right - left) * fractionX, top + (bottom - top) * fractionY])
      );
      const reachablePoints = [centre, ...gridPoints].filter(reaches);
      hoverPoint = reachablePoints.find((point) => nestedCandidateAt(point) === null) ?? reachablePoints[0] ?? null;
      if (!reaches(centre)) {
        const hit = document.elementFromPoint(centre[0], centre[1]);
        coveredBy = hit ? shortSelector(hit) : 'nothing (the point is not hit-testable)';
      }
      const nested = hoverPoint && nestedCandidateAt(hoverPoint);
      if (nested) hoveredThrough = shortSelector(nested);
    }
    return { rect, parkingSpot, hoverPoint, coveredBy, hoveredThrough, takesPointer: getComputedStyle(element).pointerEvents !== 'none' };
  };

  // Everything the Node side needs to know about the element in its current state.
  const inspect = async (path, { rememberRendered, reportNewlyRendered }) => {
    const element = locate(path);
    if (!element) return null;
    finishAnimations();
    await nextFrames();
    finishAnimations();

    const related = element.localName === 'label' ? element.control : element.querySelector(':scope > .tree-label');
    const ancestors = [];
    for (let node = element.parentElement; node && node !== document.documentElement; node = node.parentElement) {
      ancestors.push({ selector: shortSelector(node), styles: readStyles(node, null, config.ancestorStyleProperties) });
    }

    const snapshot = {
      rect: rectOf(element),
      // Hovering a label shows the indicator on its checkbox or radio, so the
      // required area follows the control's size, not the label's line length.
      indicatorRect: element.localName === 'label' && element.control ? rectOf(element.control) : contentRectOf(element),
      rendered: element.checkVisibility({ visibilityProperty: true }),
      scroll: { x: window.scrollX, y: window.scrollY },
      matchesHover: element.matches(':hover'),
      matchesFocusVisible: element.matches(':focus-visible'),
      hasFocus: document.activeElement === element,
      styles: {
        element: readStyles(element, null, config.styleProperties),
        '::before': readStyles(element, '::before', config.styleProperties),
        '::after': readStyles(element, '::after', config.styleProperties),
        ...(related ? { [`related ${shortSelector(related)}`]: readStyles(related, null, config.styleProperties) } : {}),
      },
      ancestors,
      newlyRendered: [],
    };

    if (rememberRendered) {
      session.renderedBeforeState = new Set([...document.body.querySelectorAll('*')].filter(isRendered));
      // Scrolling the element into view can make scripts react too (the scroll-to-top button
      // appears). Only what happens from here on is the state's doing.
      session.domChanged = false;
    }
    if (reportNewlyRendered) {
      // A tooltip, a menu or a select popup that the state opened is a side effect, not the
      // state's own appearance. Its box is reported so that its pixels can be left out.
      // Descendants of the element are part of its appearance, except tooltips.
      const newlyRendered = [...document.body.querySelectorAll('*')].filter(
        (node) =>
          node !== element &&
          isRendered(node) &&
          !session.renderedBeforeState.has(node) &&
          (!element.contains(node) || node.closest('[role="tooltip"]') !== null)
      );
      const newSet = new Set(newlyRendered);
      snapshot.newlyRendered = newlyRendered
        .filter((node) => !newSet.has(node.parentElement))
        .map((node) => ({ selector: shortSelector(node), rect: rectOf(node) }));
    }
    return snapshot;
  };

  const focus = (path) => {
    const element = locate(path);
    if (!element) return false;
    // The element is already centred; scrolling here would move the page between the shots.
    element.focus({ preventScroll: true });
    return document.activeElement === element;
  };

  // Nothing focused, and no tooltip left open: the docs close a tooltip 120ms after the pointer
  // or the focus leaves its trigger, which is later than the next resting screenshot.
  const rest = async () => {
    if (document.activeElement instanceof HTMLElement && document.activeElement !== document.body) {
      document.activeElement.blur();
    }
    const deadline = performance.now() + 1000;
    while (document.querySelectorAll(':popover-open').length > session.openPopoverCount && performance.now() < deadline) {
      await nextFrames();
    }
    finishAnimations();
    await nextFrames();
  };

  const installStyle = () => {
    const style = document.createElement('style');
    style.textContent = config.styleText;
    document.head.append(style);
  };
  if (document.head) installStyle();
  else document.addEventListener('DOMContentLoaded', installStyle, { once: true });

  window.__stateContrast = {
    collectCandidates,
    reveal,
    settle,
    startWatching,
    place,
    inspect,
    focus,
    rest,
    domChanged: () => session.domChanged,
    resolvedTheme: () => document.documentElement.getAttribute('data-theme'),
  };
};

const PAGE_HELPER_CONFIG = {
  interactiveSelector: INTERACTIVE_SELECTOR,
  hoverOnlySelector: HOVER_ONLY_SELECTOR,
  hoverNotApplicable: HOVER_NOT_APPLICABLE,
  styleProperties: STYLE_PROPERTIES,
  ancestorStyleProperties: ANCESTOR_STYLE_PROPERTIES,
  clipMargin: CLIP_MARGIN,
  notPainted: '(not painted)',
  // State that changes how an element looks, so two elements that differ in it are measured
  // separately.
  stateAttributes: [
    'aria-current',
    'aria-selected',
    'aria-pressed',
    'aria-checked',
    'aria-invalid',
    'aria-expanded',
    'aria-haspopup',
    'readonly',
    'multiple',
    'data-active',
  ],
  // Elements that scope component styles even without a class.
  contextTags: ['nav', 'header', 'footer', 'aside', 'table', 'dialog', 'details', 'article', 'fieldset', 'label', 'hgroup', 'ul', 'ol'],
  // The "after" picture has to be the final one, not a frame of a transition.
  styleText:
    '*, *::before, *::after { transition: none !important; animation: none !important; ' +
    'scroll-behavior: auto !important; caret-color: transparent !important; }',
};

// Chromium writes screenshots as 8-bit RGB or RGBA, not interlaced. Decoding just that keeps a
// PNG library out of the dependencies.
const decodePng = (buffer) => {
  let offset = 8;
  let header = null;
  const dataChunks = [];
  while (offset < buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString('latin1', offset + 4, offset + 8);
    const data = buffer.subarray(offset + 8, offset + 8 + length);
    if (type === 'IHDR') {
      header = {
        width: data.readUInt32BE(0),
        height: data.readUInt32BE(4),
        bitDepth: data[8],
        colorType: data[9],
        interlace: data[12],
      };
    } else if (type === 'IDAT') {
      dataChunks.push(data);
    } else if (type === 'IEND') {
      break;
    }
    offset += length + 12;
  }
  if (header === null || header.bitDepth !== 8 || ![2, 6].includes(header.colorType) || header.interlace !== 0) {
    throw new Error('unsupported PNG format in a screenshot');
  }

  const { width, height } = header;
  const bytesPerPixel = header.colorType === 6 ? 4 : 3;
  const stride = width * bytesPerPixel;
  const filtered = inflateSync(Buffer.concat(dataChunks));
  const pixels = Buffer.alloc(height * stride);

  for (let row = 0; row < height; row += 1) {
    const filterType = filtered[row * (stride + 1)];
    const sourceStart = row * (stride + 1) + 1;
    const rowStart = row * stride;
    for (let column = 0; column < stride; column += 1) {
      const left = column >= bytesPerPixel ? pixels[rowStart + column - bytesPerPixel] : 0;
      const up = row > 0 ? pixels[rowStart - stride + column] : 0;
      const upLeft = row > 0 && column >= bytesPerPixel ? pixels[rowStart - stride + column - bytesPerPixel] : 0;
      let predicted = 0;
      if (filterType === 1) predicted = left;
      else if (filterType === 2) predicted = up;
      else if (filterType === 3) predicted = (left + up) >> 1;
      else if (filterType === 4) {
        const estimate = left + up - upLeft;
        const distanceLeft = Math.abs(estimate - left);
        const distanceUp = Math.abs(estimate - up);
        const distanceUpLeft = Math.abs(estimate - upLeft);
        if (distanceLeft <= distanceUp && distanceLeft <= distanceUpLeft) predicted = left;
        else if (distanceUp <= distanceUpLeft) predicted = up;
        else predicted = upLeft;
      }
      pixels[rowStart + column] = (filtered[sourceStart + column] + predicted) & 0xff;
    }
  }
  return { width, height, bytesPerPixel, pixels };
};

// WCAG relative luminance, with the sRGB transfer function tabulated once per channel value.
const LINEAR_CHANNEL = Array.from({ length: 256 }, (_, value) => {
  const normalised = value / 255;
  return normalised <= 0.04045 ? normalised / 12.92 : ((normalised + 0.055) / 1.055) ** 2.4;
});
const relativeLuminance = (red, green, blue) =>
  0.2126 * LINEAR_CHANNEL[red] + 0.7152 * LINEAR_CHANNEL[green] + 0.0722 * LINEAR_CHANNEL[blue];
const contrastRatio = (luminanceA, luminanceB) =>
  (Math.max(luminanceA, luminanceB) + 0.05) / (Math.min(luminanceA, luminanceB) + 0.05);

const toHex = (rgb) => `#${rgb.toString(16).padStart(6, '0')}`;

// Compares the resting and the state picture. `ignoredRects` (in clip coordinates) are popups the
// state opened: their box is left out, and so is a halo around it (their shadow and arrow)
// except where the halo runs over the element's own box. `unstablePairs` are pictures of the
// same state that differed from each other, whose differing pixels say nothing about the state.
const comparePixels = (restingImage, stateImage, ignoredRects, ownRect, unstablePairs) => {
  const { width, height } = restingImage;
  const isInside = (rect, x, y) => x >= rect.left && x < rect.right && y >= rect.top && y < rect.bottom;
  const isIgnored = (x, y) =>
    ignoredRects.some((rect) => isInside(rect, x, y) || (isInside(rect.halo, x, y) && !isInside(ownRect, x, y)));
  const readPixel = (image, index) => {
    const position = index * image.bytesPerPixel;
    return (image.pixels[position] << 16) | (image.pixels[position + 1] << 8) | image.pixels[position + 2];
  };

  let changedPixels = 0;
  let strongPixels = 0;
  let ignoredPixels = 0;
  let unstablePixels = 0;
  let maxContrast = 1;
  const pairCounts = new Map();

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const index = y * width + x;
      const before = readPixel(restingImage, index);
      const after = readPixel(stateImage, index);
      if (before === after) continue;
      if (unstablePairs.some(([first, second]) => readPixel(first, index) !== readPixel(second, index))) {
        unstablePixels += 1;
        continue;
      }
      if (ignoredRects.length > 0 && isIgnored(x, y)) {
        ignoredPixels += 1;
        continue;
      }
      changedPixels += 1;
      const contrast = contrastRatio(
        relativeLuminance(before >> 16, (before >> 8) & 0xff, before & 0xff),
        relativeLuminance(after >> 16, (after >> 8) & 0xff, after & 0xff)
      );
      if (contrast >= MINIMUM_CONTRAST) strongPixels += 1;
      if (contrast > maxContrast) maxContrast = contrast;
      // 2^24 keeps both colours in one exact number, which is a cheaper map key than a string.
      const pairKey = before * 0x1000000 + after;
      pairCounts.set(pairKey, (pairCounts.get(pairKey) ?? 0) + 1);
    }
  }

  // The colour pairs that cover the most pixels tell what actually changed (the fill, the ring)
  // without opening the screenshots.
  const commonestChanges = [...pairCounts]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([pairKey, pixels]) => {
      const before = Math.floor(pairKey / 0x1000000);
      const after = pairKey % 0x1000000;
      const contrast = contrastRatio(
        relativeLuminance(before >> 16, (before >> 8) & 0xff, before & 0xff),
        relativeLuminance(after >> 16, (after >> 8) & 0xff, after & 0xff)
      );
      return { from: toHex(before), to: toHex(after), pixels, contrast: Number(contrast.toFixed(2)) };
    });

  return {
    changedPixels,
    strongPixels,
    maxContrast: Number(maxContrast.toFixed(2)),
    ignoredPixels,
    unstablePixels,
    commonestChanges,
  };
};

const callHelper = (page, name, ...parameters) =>
  page.evaluate(([helperName, helperParameters]) => window.__stateContrast[helperName](...helperParameters), [
    name,
    parameters,
  ]);

// Takes the same clip until two captures in a row are identical, so a late repaint (a tooltip
// that is still closing, a font swap) cannot be mistaken for the state's appearance. The caret
// is hidden by the injected style instead of by Playwright, which would write a style attribute
// on every text field for every capture and so look like a script reacting to the state.
const captureStable = async (page, clip) => {
  const capture = () => page.screenshot({ clip, animations: 'disabled', caret: 'initial', scale: 'css' });
  let previous = await capture();
  for (let attempt = 1; attempt < MAXIMUM_CAPTURE_ATTEMPTS; attempt += 1) {
    const current = await capture();
    if (current.equals(previous)) return { png: current, image: decodePng(current), unstablePair: null };
    if (attempt === MAXIMUM_CAPTURE_ATTEMPTS - 1) {
      const image = decodePng(current);
      return { png: current, image, unstablePair: [decodePng(previous), image] };
    }
    previous = current;
  }
  return { png: previous, image: decodePng(previous), unstablePair: null };
};

const diffStyles = (restingStyles, stateStyles) => {
  const changes = [];
  for (const [part, resting] of Object.entries(restingStyles)) {
    const state = stateStyles[part];
    if (!resting || !state) {
      // A pseudo-element that only exists in one of the two states is a change in itself.
      if (resting !== state && (resting || state)) {
        changes.push({ part, property: 'content', from: resting ? 'generated' : 'none', to: state ? 'generated' : 'none' });
      }
      continue;
    }
    const partChanges = [];
    for (const [property, from] of Object.entries(resting)) {
      if (state[property] !== from) partChanges.push({ part, property, from, to: state[property] });
    }
    // Four identical border sides read better as one line.
    const sides = partChanges.filter((change) => /^border-(top|right|bottom|left)-color$/.test(change.property));
    if (sides.length === 4 && sides.every((side) => side.from === sides[0].from && side.to === sides[0].to)) {
      const firstIndex = partChanges.indexOf(sides[0]);
      partChanges.splice(firstIndex, 1, { ...sides[0], property: 'border-color' });
      for (const side of sides.slice(1)) partChanges.splice(partChanges.indexOf(side), 1);
    }
    changes.push(...partChanges);
  }
  return changes;
};

const unionRect = (a, b) => {
  const left = Math.min(a.x, b.x);
  const top = Math.min(a.y, b.y);
  return {
    x: left,
    y: top,
    width: Math.max(a.x + a.width, b.x + b.width) - left,
    height: Math.max(a.y + a.height, b.y + b.height) - top,
  };
};

const sameRect = (a, b) =>
  Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y) < 0.5 && Math.abs(a.width - b.width) < 0.5 && Math.abs(a.height - b.height) < 0.5;

const unmeasured = (reason) => ({ status: 'unmeasured', reason });

const measureState = async (page, candidate, state, saveClip) => {
  const notes = [];

  const placement = await callHelper(page, 'place', candidate.path);
  if (placement === null) return unmeasured('the element is no longer rendered');
  const [parkX, parkY] = placement.parkingSpot;
  const park = async () => {
    await page.mouse.move(parkX, parkY);
    await callHelper(page, 'rest');
  };

  await park();
  const resting = await callHelper(page, 'inspect', candidate.path, { rememberRendered: true, reportNewlyRendered: false });
  if (resting === null) return unmeasured('the element is no longer in the document');
  if (resting.matchesHover) {
    // place() looks for a resting spot that does not hover the element (see leavesElement); this
    // is what is left when there is none.
    const reason = 'the element matches :hover wherever the pointer is parked, so there is no resting picture';
    if (state === 'hover') return unmeasured(reason);
    notes.push(`${reason} without hover`);
  }

  if (state === 'hover') {
    if (!placement.takesPointer) {
      return { status: 'not-hoverable', reason: 'pointer-events: none, so the pointer never hovers it' };
    }
    if (placement.hoverPoint === null) {
      return unmeasured(`the pointer cannot reach the element (its centre is covered by ${placement.coveredBy})`);
    }
    if (placement.coveredBy !== null) {
      notes.push(`the centre is covered by ${placement.coveredBy}; hovered another point of the element`);
    }
    if (placement.hoveredThrough !== null) {
      notes.push(
        `every reachable point lies over ${placement.hoveredThrough}, a candidate of its own, so what changed may be that element's hover state`
      );
    }
    await page.mouse.move(placement.hoverPoint[0], placement.hoverPoint[1]);
  } else {
    // :focus-visible follows the last input device. A bare modifier key tells Chromium that it
    // was the keyboard without typing or activating anything.
    await page.keyboard.press('Shift');
    const focused = await callHelper(page, 'focus', candidate.path);
    if (!focused) return { status: 'not-focusable', reason: 'element.focus() does not move focus to it' };
  }

  const active = await callHelper(page, 'inspect', candidate.path, { rememberRendered: false, reportNewlyRendered: true });
  if (active === null) return unmeasured('the element left the document when the state was applied');
  if (state === 'hover' && !active.matchesHover) {
    await park();
    return unmeasured('the element does not match :hover with the pointer on it');
  }
  if (state === 'focus' && !active.matchesFocusVisible) notes.push('focused, but :focus-visible does not match');

  // A state can move or grow the element (the skip link), so the clip covers both boxes.
  const bounds = unionRect(resting.rect, active.rect);
  const left = Math.max(0, Math.floor(bounds.x - CLIP_MARGIN));
  const top = Math.max(0, Math.floor(bounds.y - CLIP_MARGIN));
  const right = Math.min(VIEWPORT.width, Math.ceil(bounds.x + bounds.width + CLIP_MARGIN));
  const bottom = Math.min(VIEWPORT.height, Math.ceil(bounds.y + bounds.height + CLIP_MARGIN));
  if (right <= left || bottom <= top) {
    await park();
    return unmeasured('the element is outside the viewport');
  }
  const clip = { x: left, y: top, width: right - left, height: bottom - top };
  if (
    bounds.x - CLIP_MARGIN < 0 ||
    bounds.y - CLIP_MARGIN < 0 ||
    bounds.x + bounds.width + CLIP_MARGIN > VIEWPORT.width ||
    bounds.y + bounds.height + CLIP_MARGIN > VIEWPORT.height
  ) {
    notes.push('the clip was cut at the viewport edge, so part of the element or of its ring was not compared');
  }

  const stateCapture = await captureStable(page, clip);
  await park();
  const restingCapture = await captureStable(page, clip);

  // The two pictures are only comparable when nothing else moved between them.
  const afterwards = await callHelper(page, 'inspect', candidate.path, { rememberRendered: false, reportNewlyRendered: false });
  if (afterwards === null || !afterwards.rendered || !sameRect(afterwards.rect, resting.rect)) {
    return unmeasured('the element moved or disappeared when the state was removed again');
  }
  if (active.scroll.x !== afterwards.scroll.x || active.scroll.y !== afterwards.scroll.y) {
    return unmeasured('the page scrolled between the two screenshots');
  }

  const toClipRect = (rect, margin) => ({
    left: Math.floor(rect.x - margin) - clip.x,
    top: Math.floor(rect.y - margin) - clip.y,
    right: Math.ceil(rect.x + rect.width + margin) - clip.x,
    bottom: Math.ceil(rect.y + rect.height + margin) - clip.y,
  });
  const ignoredRects = active.newlyRendered
    .map(({ rect }) => ({ ...toClipRect(rect, 0), halo: toClipRect(rect, POPUP_HALO) }))
    .filter(({ halo }) => halo.right > 0 && halo.bottom > 0 && halo.left < clip.width && halo.top < clip.height);
  const ownRect = toClipRect(active.rect, 0);
  const unstablePairs = [stateCapture.unstablePair, restingCapture.unstablePair].filter((pair) => pair !== null);
  if (unstablePairs.length > 0) notes.push('the picture kept changing on its own; the pixels that did were left out');

  const comparison = comparePixels(restingCapture.image, stateCapture.image, ignoredRects, ownRect, unstablePairs);
  if (active.newlyRendered.length > 0) {
    const names = [...new Set(active.newlyRendered.map((entry) => entry.selector))].join(', ');
    notes.push(
      `the state also showed ${names}` +
        (comparison.ignoredPixels > 0 ? `; ${comparison.ignoredPixels}px under and around it were left out` : ' (outside the clip)')
    );
  }

  const ancestorChanges = [];
  resting.ancestors.forEach((ancestor, index) => {
    const changed = diffStyles({ element: ancestor.styles }, { element: active.ancestors[index]?.styles ?? null });
    if (changed.length > 0) {
      ancestorChanges.push(
        `${ancestor.selector}: ${changed.map((change) => `${change.property} ${change.from} -> ${change.to}`).join('; ')}`
      );
    }
  });
  if (ancestorChanges.length > 0) {
    notes.push(`an ancestor changes with the element, and its pixels inside the clip are counted: ${ancestorChanges.join(' | ')}`);
  }

  saveClip?.(state, restingCapture.png, stateCapture.png);

  const sizedBy = (snapshot) => snapshot.indicatorRect ?? snapshot.rect;
  const shorterSide = Math.min(sizedBy(resting).width, sizedBy(resting).height);
  const requiredPixels = Math.ceil(REQUIRED_LINE_WIDTH * shorterSide);
  // Hover only has to show that something answers the pointer, and is meant to stay quiet (a
  // slight change of background); keyboard focus is what has to reach 3:1.
  let status = 'pass';
  if (comparison.changedPixels === 0) status = 'no-change';
  else if (state === 'focus' && comparison.strongPixels < requiredPixels) status = 'low-contrast';

  return {
    status,
    ...comparison,
    requiredPixels,
    elementSize: { width: Number(resting.rect.width.toFixed(1)), height: Number(resting.rect.height.toFixed(1)) },
    styleChanges: diffStyles(resting.styles, active.styles),
    notes,
  };
};

// Loads the page and leaves it settled, optionally with one hidden container opened.
const openPage = async (page, url, revealStep) => {
  const response = await page.goto(url, { waitUntil: 'load' });
  if (!response || !response.ok()) {
    throw new Error(`the server answered ${response ? response.status() : 'nothing'}`);
  }
  const settled = await callHelper(page, 'settle', { quietPeriodMs: QUIET_PERIOD_MS, timeoutMs: SETTLE_TIMEOUT_MS });
  if (revealStep !== null) {
    await callHelper(page, 'reveal', revealStep);
    await callHelper(page, 'settle', { quietPeriodMs: QUIET_PERIOD_MS, timeoutMs: SETTLE_TIMEOUT_MS });
  }
  // A dialog or menu moves focus into itself when it opens; the measurements start from rest.
  await page.mouse.move(1, 1);
  await callHelper(page, 'rest');
  await callHelper(page, 'startWatching');
  return settled;
};

const measurePage = async (browser, origin, job, options) => {
  const context = await browser.newContext({
    viewport: VIEWPORT,
    deviceScaleFactor: 1,
    colorScheme: job.colorScheme,
    reducedMotion: 'reduce',
  });
  const url = origin + job.pagePath;
  const groups = new Map();
  const notes = [];
  const errors = [];
  const unmeasuredHidden = new Map();

  const groupFor = (candidate) => {
    let group = groups.get(candidate.signature);
    if (!group) {
      group = { signature: candidate.signature, elementCount: 0, samples: [] };
      groups.set(candidate.signature, group);
    }
    return group;
  };
  const wantsSignature = (signature) =>
    options.onlySignaturesContaining === null || signature.includes(options.onlySignaturesContaining);

  try {
    await context.addInitScript(installPageHelpers, PAGE_HELPER_CONFIG);
    const page = await context.newPage();
    if (!(await openPage(page, url, null))) {
      notes.push(`the DOM kept changing for ${SETTLE_TIMEOUT_MS / 1000}s; measured anyway`);
    }

    // The site's theme script reads the browser preference; if it resolved to the other theme,
    // the run would claim to cover a colour scheme that it never rendered.
    const resolvedTheme = await callHelper(page, 'resolvedTheme');
    if ((resolvedTheme === 'light' || resolvedTheme === 'dark') && resolvedTheme !== job.colorScheme) {
      errors.push(`the page rendered the ${resolvedTheme} theme instead of ${job.colorScheme}`);
    }

    let clipIndex = 0;
    const measureCandidates = async (candidates, revealStep) => {
      for (const candidate of candidates) {
        const group = groupFor(candidate);
        if (group.samples.length >= options.samplesPerSignature) continue;
        const sample = { selector: candidate.selector, text: candidate.text, states: {} };
        if (revealStep !== null) sample.revealed = `${revealStep.kind} ${revealStep.selector}`;
        clipIndex += 1;
        const saveClip =
          options.clipDirectory === null
            ? null
            : (state, restingPng, statePng) => {
                const slug = job.pagePath.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'root';
                const tag = candidate.selector.replace(/[^a-z0-9]+/gi, '-').slice(0, 40);
                const stem = join(options.clipDirectory, `${job.colorScheme}-${slug}-${String(clipIndex).padStart(3, '0')}-${tag}`);
                writeFileSync(`${stem}-resting-for-${state}.png`, restingPng);
                writeFileSync(`${stem}-${state}.png`, statePng);
              };

        for (const state of STATES) {
          if (state === 'focus' && candidate.hoverOnly) {
            sample.states[state] = { status: 'not-focusable', reason: 'not a focusable element; only its hover state applies' };
            continue;
          }
          if (state === 'hover' && candidate.hoverNotApplicable !== null) {
            sample.states[state] = { status: 'not-applicable', reason: candidate.hoverNotApplicable };
            continue;
          }
          try {
            sample.states[state] = await measureState(page, candidate, state, saveClip);
          } catch (error) {
            sample.states[state] = unmeasured(String(error.message).split('\n')[0]);
          }
          // Whatever the state set off (a menu, a moved roving tabindex) must not be there for
          // the next measurement, and reloading is the only reset that is certain.
          if (await callHelper(page, 'domChanged').catch(() => true)) {
            sample.states[state].notes?.push('scripts changed the DOM in this state; the page was reloaded afterwards');
            await openPage(page, url, revealStep);
          }
        }
        group.samples.push(sample);
      }
    };

    const initialCandidates = (await callHelper(page, 'collectCandidates')).filter(
      (candidate) => !candidate.disabled && wantsSignature(candidate.signature)
    );
    for (const candidate of initialCandidates) groupFor(candidate).elementCount += 1;
    await measureCandidates(
      initialCandidates.filter((candidate) => candidate.visible),
      null
    );

    // Second pass: candidates that are not on screen until something is opened (menu items, the
    // buttons of a dialog, the content of a closed <details>). Each container is opened from
    // script after a reload and only the signatures that are still missing are measured.
    const hiddenCandidates = initialCandidates.filter((candidate) => !candidate.visible);
    const revealSteps = new Map();
    // By path, not by signature: opening can change the signature (a listbox that gets a
    // placement class, a backdrop that is only known once it is rendered).
    const revealedPaths = new Set();
    for (const candidate of hiddenCandidates) {
      if (candidate.reveal !== null) revealSteps.set(candidate.reveal.path, candidate.reveal);
    }
    for (const revealStep of revealSteps.values()) {
      const stillMissing = hiddenCandidates.some(
        (candidate) =>
          candidate.reveal?.path === revealStep.path && groupFor(candidate).samples.length < options.samplesPerSignature
      );
      if (!stillMissing) continue;
      await openPage(page, url, revealStep);
      const revealedCandidates = (await callHelper(page, 'collectCandidates')).filter(
        (candidate) =>
          candidate.visible &&
          !candidate.disabled &&
          (candidate.path === revealStep.path || candidate.path.startsWith(`${revealStep.path} > `)) &&
          wantsSignature(candidate.signature)
      );
      for (const candidate of revealedCandidates) {
        const group = groupFor(candidate);
        if (group.elementCount === 0) group.elementCount = revealedCandidates.filter((other) => other.signature === candidate.signature).length;
      }
      await measureCandidates(revealedCandidates, revealStep);
      for (const candidate of revealedCandidates) {
        if (groupFor(candidate).samples.length > 0) revealedPaths.add(candidate.path);
      }
    }

    for (const candidate of hiddenCandidates) {
      const group = groups.get(candidate.signature);
      if (revealedPaths.has(candidate.path) || (group && group.samples.length > 0)) continue;
      const reason =
        candidate.reveal === null
          ? 'hidden, and nothing this script knows how to open shows it'
          : `still not measurable after opening ${candidate.reveal.kind} ${candidate.reveal.selector}`;
      const entry = unmeasuredHidden.get(candidate.signature) ?? { signature: candidate.signature, selector: candidate.selector, text: candidate.text, elementCount: 0, reason };
      entry.elementCount += 1;
      unmeasuredHidden.set(candidate.signature, entry);
    }
  } catch (error) {
    // Only the first line: Playwright appends a call log that buries the summary.
    errors.push(String(error.message).split('\n')[0]);
  } finally {
    await context.close();
  }

  return {
    job,
    errors,
    notes,
    groups: [...groups.values()].filter((group) => group.samples.length > 0),
    hidden: [...unmeasuredHidden.values()],
  };
};

const runJobs = async (jobs, concurrency, runJob) => {
  const results = new Array(jobs.length);
  let nextIndex = 0;
  let finishedCount = 0;
  const reportProgress = () => {
    // Rewriting one line only makes sense on a terminal; in CI logs it would be noise.
    if (process.stdout.isTTY) process.stdout.write(`\r  ${finishedCount}/${jobs.length} pages`);
  };
  const worker = async () => {
    while (nextIndex < jobs.length) {
      const index = nextIndex;
      nextIndex += 1;
      results[index] = await runJob(jobs[index]);
      finishedCount += 1;
      reportProgress();
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, jobs.length) }, worker));
  if (process.stdout.isTTY) process.stdout.write('\n');
  return results;
};

const FAILING_STATUSES = ['low-contrast', 'no-change'];
// When the samples of one signature disagree, the group counts as its worst sample.
const STATUS_SEVERITY = ['low-contrast', 'no-change', 'pass', 'unmeasured', 'not-applicable', 'not-hoverable', 'not-focusable'];

const worstMeasurement = (group, state) =>
  group.samples
    .map((sample) => ({ sample, measurement: sample.states[state] }))
    .sort((a, b) => STATUS_SEVERITY.indexOf(a.measurement.status) - STATUS_SEVERITY.indexOf(b.measurement.status))[0];

// One line per signature and colour scheme, with the pages it failed on: the header navigation
// is on every page and would otherwise be listed once per page.
const summarise = (results, colorSchemes) => {
  const summary = [];
  for (const colorScheme of colorSchemes) {
    for (const state of STATES) {
      const counts = {
        pass: 0,
        'low-contrast': 0,
        'no-change': 0,
        unmeasured: 0,
        'not-applicable': 0,
        'not-hoverable': 0,
        'not-focusable': 0,
      };
      const bySignature = new Map();
      for (const result of results.filter((entry) => entry.job.colorScheme === colorScheme)) {
        for (const group of result.groups) {
          const { sample, measurement } = worstMeasurement(group, state);
          counts[measurement.status] += 1;
          const key = `${measurement.status}\n${group.signature}`;
          const entry = bySignature.get(key) ?? {
            status: measurement.status,
            signature: group.signature,
            pages: [],
            sample,
            measurement,
          };
          entry.pages.push({ pagePath: result.job.pagePath, elementCount: group.elementCount });
          bySignature.set(key, entry);
        }
      }
      const entries = [...bySignature.values()].sort(
        (a, b) => a.pages[0].pagePath.localeCompare(b.pages[0].pagePath) || a.signature.localeCompare(b.signature)
      );
      summary.push({
        colorScheme,
        state,
        counts,
        uniqueSignatures: Object.fromEntries(
          Object.keys(counts).map((status) => [status, entries.filter((entry) => entry.status === status).length])
        ),
        entries,
      });
    }
  }
  return summary;
};

const describeChange = (change) =>
  `${change.part === 'element' ? '' : `${change.part} `}${change.property}: ${change.from} -> ${change.to}`;

const printEntry = (entry) => {
  const { measurement, sample } = entry;
  console.log(`\n  ${entry.signature}`);
  console.log(`    e.g. ${sample.selector} "${sample.text}"${sample.revealed ? `  (shown by opening ${sample.revealed})` : ''}`);
  console.log(`    pages: ${entry.pages.map((page) => `${page.pagePath} x${page.elementCount}`).join(', ')}`);
  if (measurement.status === 'unmeasured' || measurement.status === 'not-applicable') {
    console.log(`    ${measurement.reason}`);
    return;
  }
  console.log(
    `    changed ${measurement.changedPixels}px, at >=${MINIMUM_CONTRAST}:1 ${measurement.strongPixels}px ` +
      `(needs ${measurement.requiredPixels}), max ${measurement.maxContrast}:1, ` +
      `element ${measurement.elementSize.width}x${measurement.elementSize.height}`
  );
  if (measurement.commonestChanges.length > 0) {
    console.log(
      `    pixels: ${measurement.commonestChanges
        .map((pair) => `${pair.from} -> ${pair.to} x${pair.pixels} (${pair.contrast}:1)`)
        .join(', ')}`
    );
  }
  console.log(
    measurement.styleChanges.length === 0
      ? '    styles: no watched computed style changes on the element'
      : `    styles: ${measurement.styleChanges.map(describeChange).join('\n            ')}`
  );
  for (const note of measurement.notes) console.log(`    note: ${note}`);
};

const printReport = (results, summary) => {
  for (const result of results) {
    const where = `${result.job.pagePath}  [${result.job.colorScheme}]`;
    for (const note of result.notes) console.log(`note  ${where}: ${note}`);
    for (const error of result.errors) console.log(`ERROR ${where}: ${error}`);
  }

  for (const section of summary) {
    const title = `${section.colorScheme} / ${section.state}`;
    const { counts } = section;
    console.log(
      `\n=== ${title}: ${counts.pass} pass, ${counts['low-contrast']} below ${MINIMUM_CONTRAST}:1, ` +
        `${counts['no-change']} no visible change, ${counts.unmeasured} unmeasured` +
        (section.state === 'focus'
          ? `, ${counts['not-focusable']} not focusable`
          : `, ${counts['not-hoverable']} not hoverable, ${counts['not-applicable']} hover not applicable`) +
        ' (signatures per page) ==='
    );
    const sections = [
      ['low-contrast', `FAIL ${title}: changes, but below ${MINIMUM_CONTRAST}:1`],
      ['no-change', `FAIL ${title}: no visible change`],
      ['unmeasured', `UNMEASURED ${title}`],
      ['not-applicable', `HOVER NOT APPLICABLE ${title}: focusable, but nothing for a pointer to do`],
    ];
    for (const [status, heading] of sections) {
      const entries = section.entries.filter((entry) => entry.status === status);
      if (entries.length === 0) continue;
      console.log(`\n${heading} (${entries.length} signature(s))`);
      for (const entry of entries) printEntry(entry);
    }
  }

  const hiddenLines = results.flatMap((result) =>
    result.hidden.map(
      (entry) => `  ${result.job.pagePath} [${result.job.colorScheme}] x${entry.elementCount} ${entry.signature}\n    ${entry.reason}`
    )
  );
  if (hiddenLines.length > 0) {
    console.log(`\nNot on screen, so not measured (${hiddenLines.length}):`);
    for (const line of hiddenLines) console.log(line);
  }
};

const main = async () => {
  const options = readOptions();
  const { siteDirectory, filters } = options;

  if (!existsSync(join(siteDirectory, 'index.html'))) {
    fail(`No built site in ${relative(repositoryRoot, siteDirectory) || '.'}. Run "npm run build" first.`);
  }

  const allPagePaths = findPagePaths(siteDirectory);
  const pagePaths = allPagePaths.filter((pagePath) => filters.some((prefix) => pagePath.startsWith(prefix)));
  if (pagePaths.length === 0) {
    // A typo in --filter must not look like a clean run.
    fail(`No page matches ${filters.join(', ')} (${allPagePaths.length} pages in the site).`);
  }
  if (options.clipDirectory !== null) mkdirSync(options.clipDirectory, { recursive: true });

  const jobs = pagePaths.flatMap((pagePath) => options.colorSchemes.map((colorScheme) => ({ pagePath, colorScheme })));
  console.log(
    `Measuring hover and focus on ${pagePaths.length} page(s) x ${options.colorSchemes.join('/')} = ` +
      `${jobs.length} runs, ${options.concurrency} at a time`
  );

  const startedAt = Date.now();
  const { server, origin } = await startStaticServer(siteDirectory);
  let browser;
  let results;
  try {
    try {
      browser = await chromium.launch();
    } catch (error) {
      console.error(String(error.message).split('\n')[0]);
      fail('Chromium could not be started. Install it once with "npx playwright install chromium".');
    }
    results = await runJobs(jobs, options.concurrency, (job) => measurePage(browser, origin, job, options));
  } finally {
    await browser?.close();
    server.close();
  }

  const summary = summarise(results, options.colorSchemes);
  printReport(results, summary);

  if (options.reportFile !== null) {
    mkdirSync(dirname(options.reportFile), { recursive: true });
    writeFileSync(
      options.reportFile,
      JSON.stringify(
        {
          generatedAt: new Date().toISOString(),
          minimumContrast: MINIMUM_CONTRAST,
          requiredLineWidth: REQUIRED_LINE_WIDTH,
          viewport: VIEWPORT,
          filters,
          samplesPerSignature: options.samplesPerSignature,
          totals: summary.map(({ colorScheme, state, counts, uniqueSignatures }) => ({ colorScheme, state, counts, uniqueSignatures })),
          failures: summary.map(({ colorScheme, state, entries }) => ({
            colorScheme,
            state,
            entries: entries.filter((entry) => entry.status !== 'pass' && !entry.status.startsWith('not-')),
          })),
          pages: results,
        },
        null,
        2
      )
    );
    console.log(`\nReport written to ${options.reportFile}`);
  }

  const seconds = ((Date.now() - startedAt) / 1000).toFixed(1);
  const errorCount = results.reduce((total, result) => total + result.errors.length, 0);
  const failureCount = summary.reduce(
    (total, section) => total + FAILING_STATUSES.reduce((sum, status) => sum + section.counts[status], 0),
    0
  );
  if (failureCount > 0 || errorCount > 0) {
    console.log(`\n${failureCount} failing state(s) and ${errorCount} error(s) (${seconds}s).`);
    process.exit(EXIT_FAILURES);
  }
  console.log(`\nEvery measured hover and focus state changes by at least ${MINIMUM_CONTRAST}:1 (${seconds}s).`);
};

await main();
