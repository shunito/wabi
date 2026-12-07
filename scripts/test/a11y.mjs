// Runs axe-core against an already built docs site (./docs-dist) in headless Chromium.
// It deliberately does not build: the site build is slow and CI or the caller decides when
// to run it, so this script only fails fast when the folder is missing.
//
// Usage:
//   npm run test:a11y
//   npm run test:a11y -- --filter /demo/ --filter /a11y/ --concurrency 4
import { createReadStream, existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { availableParallelism } from 'node:os';
import { dirname, extname, join, normalize, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright';

const repositoryRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

// Phone and desktop: overflow (scrollable-region-focusable) and the collapsed navigation only
// show up on the narrow one, the sidebar and wide tables only on the wide one.
const VIEWPORTS = [
  { width: 390, height: 844 },
  { width: 1280, height: 800 },
];
const COLOR_SCHEMES = ['light', 'dark'];

// Folders that hold build assets or the search index fragments, not pages a visitor opens.
const SKIPPED_DIRECTORIES = new Set(['_astro', 'pagefind']);

const QUIET_PERIOD_MS = 250;
const SETTLE_TIMEOUT_MS = 10_000;

const EXIT_VIOLATIONS = 1;
const EXIT_USAGE = 2;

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
        concurrency: { type: 'string' },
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
        'Usage: npm run test:a11y -- [options]',
        '',
        '  --filter <prefix>     Only scan pages whose path starts with the prefix, e.g. /demo/.',
        '                        Repeat the option to scan several sections.',
        '  --concurrency <n>     Pages scanned at the same time (default: CPU count, at most 6).',
        '  --dir <folder>        Built site to scan (default: docs-dist).',
      ].join('\n')
    );
    process.exit(0);
  }

  // More than a handful of Chromium pages running axe at once makes them starve each other
  // and time out, so the default is capped even on machines with many cores.
  let concurrency = Math.min(availableParallelism(), 6);
  if (values.concurrency !== undefined) {
    concurrency = Number(values.concurrency);
    if (!Number.isInteger(concurrency) || concurrency < 1 || concurrency > 32) {
      fail('--concurrency must be a whole number between 1 and 32.');
    }
  }

  // "demo" and "/demo" should both work; a missing leading slash would never match a path.
  const filters = values.filter.map((prefix) => (prefix.startsWith('/') ? prefix : `/${prefix}`));

  return { siteDirectory: resolve(repositoryRoot, values.dir), filters, concurrency };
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
  // The error page is a page visitors see too, but it is not an index.html.
  if (existsSync(join(siteDirectory, '404.html'))) pagePaths.push('/404.html');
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

// Runs inside every frame of the page. The docs apply accessibility fixes from their own
// scripts (the search button's name on DOMContentLoaded, tabindex on overflowing code blocks
// from a ResizeObserver, preview iframes resized through postMessage), so scanning right after
// "load" reports problems that a visitor never meets. Waiting for a fixed time would be either
// slow or flaky; waiting until the DOM stops changing is neither.
const waitUntilSettled = async ({ quietPeriodMs, timeoutMs }) => {
  const startedAt = performance.now();
  if (document.readyState !== 'complete') {
    await new Promise((resolve) => window.addEventListener('load', resolve, { once: true }));
  }
  // Late web fonts change text width, which changes what overflows.
  await document.fonts.ready;
  // ResizeObserver callbacks are delivered while a frame is rendered; two frames guarantee
  // that the first delivery has happened before the quiet period starts counting.
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));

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
      // A page that never stops changing (an auto-playing widget) must not hang the run.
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

// Runs in the top frame. Only the fields the report needs are returned, because a full axe
// result for a long page is several megabytes to serialise for nothing.
const runAxe = async () => {
  const results = await window.axe.run(document, { resultTypes: ['violations', 'incomplete'] });
  const formatTarget = (target) => target.flat().join(' >>> ');
  // Docs previews are example fragments shown in iframes. axe merges every frame into one page,
  // so an example's <header>, <main>, <aside> or first heading is compared with the docs chrome
  // around it. Those two cross-frame checks say nothing about the example, so they are skipped
  // on pages that embed previews; pages without previews (the demo pages) keep them.
  const crossFrameRules = ['landmark-unique', 'heading-order'];
  const hasPreviewFrames = document.querySelector('.wabi-preview iframe') !== null;
  const reported = results.violations.filter(
    (violation) => !(hasPreviewFrames && crossFrameRules.includes(violation.id))
  );
  return {
    violations: reported.map((violation) => ({
      id: violation.id,
      impact: violation.impact,
      help: violation.help,
      count: violation.nodes.length,
      firstTarget: formatTarget(violation.nodes[0].target),
    })),
    // axe reports a frame it could not get into as "incomplete", which would otherwise let a
    // preview iframe go unscanned without anyone noticing.
    unreachableFrames: results.incomplete
      .filter((result) => result.id === 'frame-tested')
      .flatMap((result) => result.nodes.map((node) => formatTarget(node.target))),
    resolvedTheme: document.documentElement.getAttribute('data-theme'),
  };
};

const scanPage = async (browser, origin, axeSource, job) => {
  const context = await browser.newContext({
    viewport: job.viewport,
    colorScheme: job.colorScheme,
  });
  try {
    // An init script runs in every frame, including the srcdoc preview iframes, which axe needs
    // in order to report on their content.
    await context.addInitScript({ content: axeSource });
    const page = await context.newPage();
    const response = await page.goto(origin + job.pagePath, { waitUntil: 'load' });
    if (!response || !response.ok()) {
      throw new Error(`the server answered ${response ? response.status() : 'nothing'}`);
    }

    const settledPerFrame = await Promise.all(
      page.frames().map((frame) =>
        frame
          .evaluate(waitUntilSettled, { quietPeriodMs: QUIET_PERIOD_MS, timeoutMs: SETTLE_TIMEOUT_MS })
          // A frame can be removed by the page while we wait; it then has nothing to scan.
          .catch(() => true)
      )
    );
    const notes = [];
    if (settledPerFrame.includes(false)) {
      notes.push(`the DOM kept changing for ${SETTLE_TIMEOUT_MS / 1000}s; scanned anyway`);
    }

    const { violations, unreachableFrames, resolvedTheme } = await page.evaluate(runAxe);

    const errors = unreachableFrames.map((target) => `axe could not scan the frame ${target}`);
    // The site's theme script reads the browser preference; if it resolved to the other theme,
    // the run would claim to cover a colour scheme that it never rendered.
    if ((resolvedTheme === 'light' || resolvedTheme === 'dark') && resolvedTheme !== job.colorScheme) {
      errors.push(`the page rendered the ${resolvedTheme} theme instead of ${job.colorScheme}`);
    }
    return { job, violations, errors, notes };
  } catch (error) {
    // Only the first line: Playwright appends a call log that buries the summary.
    return { job, violations: [], errors: [String(error.message).split('\n')[0]], notes: [] };
  } finally {
    await context.close();
  }
};

const runJobs = async (jobs, concurrency, runJob) => {
  const results = new Array(jobs.length);
  let nextIndex = 0;
  let finishedCount = 0;
  const reportProgress = () => {
    // Rewriting one line only makes sense on a terminal; in CI logs it would be noise.
    if (process.stdout.isTTY) process.stdout.write(`\r  ${finishedCount}/${jobs.length} scans`);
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

const describeJob = (job) => `${job.pagePath}  [${job.viewport.width}px ${job.colorScheme}]`;

const printReport = (results) => {
  const failed = results.filter((result) => result.violations.length > 0 || result.errors.length > 0);

  for (const result of results) {
    for (const note of result.notes) console.log(`note  ${describeJob(result.job)}: ${note}`);
  }

  for (const result of failed) {
    console.log(`\nFAIL  ${describeJob(result.job)}`);
    for (const error of result.errors) console.log(`  error: ${error}`);
    for (const violation of result.violations) {
      console.log(`  ${violation.id} (${violation.impact ?? 'n/a'}) x${violation.count} - ${violation.help}`);
      console.log(`    first: ${violation.firstTarget}`);
    }
  }

  // The same rule usually fails on many pages for one reason; the per-rule totals show that
  // at a glance where the per-page list above does not.
  const totalsByRule = new Map();
  for (const result of failed) {
    for (const violation of result.violations) {
      const totals = totalsByRule.get(violation.id) ?? { nodes: 0, pages: new Set() };
      totals.nodes += violation.count;
      totals.pages.add(result.job.pagePath);
      totalsByRule.set(violation.id, totals);
    }
  }
  if (totalsByRule.size > 0) {
    console.log('\nBy rule:');
    for (const [ruleId, totals] of [...totalsByRule].sort((a, b) => b[1].nodes - a[1].nodes)) {
      console.log(`  ${ruleId}: ${totals.nodes} element(s) across ${totals.pages.size} page(s)`);
    }
  }

  return failed.length;
};

const main = async () => {
  const { siteDirectory, filters, concurrency } = readOptions();

  if (!existsSync(join(siteDirectory, 'index.html'))) {
    fail(`No built site in ${relative(repositoryRoot, siteDirectory) || '.'}. Run "npm run build" first.`);
  }

  const allPagePaths = findPagePaths(siteDirectory);
  const pagePaths =
    filters.length === 0
      ? allPagePaths
      : allPagePaths.filter((pagePath) => filters.some((prefix) => pagePath.startsWith(prefix)));
  if (pagePaths.length === 0) {
    // A typo in --filter must not look like a clean run.
    fail(`No page matches ${filters.join(', ')} (${allPagePaths.length} pages in the site).`);
  }

  const jobs = pagePaths.flatMap((pagePath) =>
    VIEWPORTS.flatMap((viewport) => COLOR_SCHEMES.map((colorScheme) => ({ pagePath, viewport, colorScheme })))
  );

  const require = createRequire(import.meta.url);
  const axeSource = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');

  console.log(
    `Scanning ${pagePaths.length} page(s) x ${VIEWPORTS.map((viewport) => viewport.width).join('/')}px x ` +
      `${COLOR_SCHEMES.join('/')} = ${jobs.length} scans, ${concurrency} at a time`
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
    results = await runJobs(jobs, concurrency, (job) => scanPage(browser, origin, axeSource, job));
  } finally {
    await browser?.close();
    server.close();
  }

  const failedCount = printReport(results);
  const seconds = ((Date.now() - startedAt) / 1000).toFixed(1);
  if (failedCount > 0) {
    console.log(`\n${failedCount} of ${jobs.length} scans failed (${seconds}s).`);
    process.exit(EXIT_VIOLATIONS);
  }
  console.log(`All ${jobs.length} scans passed with 0 violations (${seconds}s).`);
};

await main();
