// Shared by the /llms.txt and /llms-full.txt endpoints. The leading underscore
// keeps Astro from turning this file into a route.

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { getCollection, type CollectionEntry } from 'astro:content';

type DocsEntry = CollectionEntry<'docs'>;

export interface SidebarLink {
  label: string;
  /** Docs slug (`components/tabs`) or, for non-docs pages, a site path. */
  slug?: string;
  link?: string;
}

export interface SidebarGroup {
  label: string;
  items: SidebarLink[];
}

export interface DocsPage {
  slug: string;
  label: string;
  title: string;
  description: string;
  path: string;
  body: string;
}

export interface DocsSection {
  label: string;
  pages: DocsPage[];
  links: SidebarLink[];
}

const readRepoFile = (path: string) =>
  readFileSync(resolve(process.cwd(), path), 'utf8');

export const packageVersion = (): string =>
  (JSON.parse(readRepoFile('package.json')) as { version: string }).version;

/**
 * The sidebar is the only place that records reading order, and Starlight does
 * not expose the user config to pages through a public API. Importing
 * astro.config.mjs would re-run the integration, so the order is read from the
 * file's text instead. Pages the pattern misses are still emitted (see
 * loadSections), so a reformatted config degrades the order, never the content.
 */
export const readSidebar = (): SidebarGroup[] => {
  const source = readRepoFile('astro.config.mjs');
  const pattern =
    /label:\s*'([^']*)',\s*items:\s*\[|\{\s*label:\s*'([^']*)',\s*(slug|link):\s*'([^']*)'\s*,?\s*\}/g;
  const groups: SidebarGroup[] = [];
  for (const match of source.matchAll(pattern)) {
    if (match[1] !== undefined) {
      groups.push({ label: match[1], items: [] });
    } else if (groups.length > 0) {
      groups[groups.length - 1].items.push({
        label: match[2],
        [match[3]]: match[4],
      });
    }
  }
  return groups;
};

const toPage = (entry: DocsEntry, label?: string): DocsPage => ({
  slug: entry.id,
  label: label ?? entry.data.title,
  title: entry.data.title,
  description: entry.data.description ?? '',
  path: entry.id === 'index' ? '/' : `/${entry.id}/`,
  body: entry.body ?? '',
});

/** Docs pages grouped and ordered like the sidebar. */
export const loadSections = async (): Promise<DocsSection[]> => {
  const entries = new Map(
    (await getCollection('docs')).map((entry) => [entry.id, entry]),
  );
  const sections: DocsSection[] = [];

  for (const group of readSidebar()) {
    const section: DocsSection = { label: group.label, pages: [], links: [] };
    for (const item of group.items) {
      const entry = item.slug ? entries.get(item.slug) : undefined;
      if (entry) {
        section.pages.push(toPage(entry, item.label));
        entries.delete(entry.id);
      } else if (item.link) {
        section.links.push(item);
      }
    }
    sections.push(section);
  }

  // The splash page is not a documentation page; its content repeats the overview.
  entries.delete('index');
  if (entries.size > 0) {
    const rest = [...entries.values()].sort((a, b) => a.id.localeCompare(b.id));
    console.warn(
      `[llms] ${rest.length} docs page(s) are not in the sidebar and were appended: ${rest.map((entry) => entry.id).join(', ')}`,
    );
    sections.push({
      label: 'その他',
      pages: rest.map((entry) => toPage(entry)),
      links: [],
    });
  }
  return sections;
};

/** Absolute when `site` is configured; llms.txt readers resolve the rest against the origin. */
export const urlFor = (path: string, site: URL | undefined): string =>
  site ? new URL(path, site).href : path;

// ---------------------------------------------------------------------------
// MDX → Markdown
// ---------------------------------------------------------------------------

interface JsxElement {
  props: Record<string, string>;
  end: number;
}

/** Index just past the delimiter that closes the one at `open`. */
const skipDelimited = (text: string, open: number): number => {
  const opener = text[open];
  if (opener === '"' || opener === "'" || opener === '`') {
    for (let index = open + 1; index < text.length; index += 1) {
      if (text[index] === '\\') index += 1;
      else if (text[index] === opener) return index + 1;
    }
    return text.length;
  }
  // `{ ... }`: nested braces and any string inside are skipped as a unit.
  let index = open + 1;
  while (index < text.length && text[index] !== '}') {
    index = /["'`{]/.test(text[index]) ? skipDelimited(text, index) : index + 1;
  }
  return index + 1;
};

/**
 * Read the props of a self-closing JSX element starting at `start` (`<Name`).
 * A regex cannot find the closing `/>`: the `html` prop holds markup that is
 * full of `/>` itself.
 */
const parseSelfClosing = (text: string, start: number): JsxElement | null => {
  const props: Record<string, string> = {};
  let index = text.indexOf(' ', start);
  const firstBreak = text.indexOf('\n', start);
  if (index === -1 || (firstBreak !== -1 && firstBreak < index))
    index = firstBreak;
  if (index === -1) return null;

  while (index < text.length) {
    if (text.startsWith('/>', index)) return { props, end: index + 2 };
    if (text[index] === '>') return null;
    const name = /^[A-Za-z][\w:-]*/.exec(text.slice(index, index + 64));
    if (!name) {
      index += 1;
      continue;
    }
    index += name[0].length;
    if (text[index] !== '=') {
      props[name[0]] = 'true';
      continue;
    }
    const valueEnd = skipDelimited(text, index + 1);
    props[name[0]] = text.slice(index + 1, valueEnd);
    index = valueEnd;
  }
  return null;
};

/** `{`…`}` / `"…"` prop source → the string it evaluates to. */
const stringProp = (raw: string | undefined): string => {
  if (!raw) return '';
  const inner = raw.startsWith('{') ? raw.slice(1, -1).trim() : raw;
  if (!/^["'`]/.test(inner)) return '';
  return inner.slice(1, -1).replace(/\\([`$\\'"])/g, '$1');
};

const dedent = (text: string): string => {
  const lines = text.replace(/^\n+|\s+$/g, '').split('\n');
  const indents = lines
    .filter((line) => line.trim() !== '')
    .map((line) => /^ */.exec(line)?.[0].length ?? 0);
  const common = indents.length > 0 ? Math.min(...indents) : 0;
  return lines.map((line) => line.slice(common)).join('\n');
};

const fenced = (language: string, code: string): string =>
  `\`\`\`${language}\n${dedent(code)}\n\`\`\``;

const renderPreview = (props: Record<string, string>): string => {
  const title = stringProp(props.title);
  const extraCss = stringProp(props.extraCss);
  const parts = [];
  if (title) parts.push(`**例: ${title}**`);
  parts.push(fenced('html', stringProp(props.html)));
  if (extraCss.trim()) {
    // Without this, a reader takes the preview's own helper classes for Wabi's.
    parts.push(
      'このプレビュー専用の CSS（以下のクラスは Wabi CSS のクラスではありません）:',
      fenced('css', extraCss),
    );
  }
  return parts.join('\n\n');
};

const renderSwatches = (props: Record<string, string>): string => {
  const items = [...(props.items ?? '').matchAll(/\{([^{}]*)\}/g)].map(
    (match) => {
      const field = (name: string) =>
        new RegExp(`${name}:\\s*'([^']*)'`).exec(match[1])?.[1];
      const token = field('token');
      const note = field('note');
      return (
        `- ${field('name')}: \`${field('value')}\`` +
        (token ? ` (\`${token}\`)` : '') +
        (note ? ` — ${note}` : '')
      );
    },
  );
  return items.join('\n');
};

const replaceSelfClosing = (
  text: string,
  name: string,
  render: (props: Record<string, string>) => string,
): string => {
  let output = '';
  let cursor = 0;
  for (;;) {
    const start = text.indexOf(`<${name}`, cursor);
    if (start === -1) break;
    const element = parseSelfClosing(text, start);
    if (!element) {
      output += text.slice(cursor, start + 1);
      cursor = start + 1;
      continue;
    }
    output += text.slice(cursor, start) + render(element.props);
    cursor = element.end;
  }
  return output + text.slice(cursor);
};

const ASIDE_LABELS: Record<string, string> = {
  note: '補足',
  tip: 'ヒント',
  caution: '注意',
  danger: '警告',
};

/**
 * Reduce a docs page's MDX to plain Markdown: components become the Markdown
 * that carries the same information, imports disappear.
 */
export const mdxToMarkdown = (mdx: string): string => {
  let text = mdx.replace(/\r\n/g, '\n');

  text = replaceSelfClosing(text, 'WabiPreview', renderPreview);
  text = replaceSelfClosing(text, 'ColorSwatch', renderSwatches);

  text = text.replace(
    /^[ \t]*<Aside(?:\s+type="(\w+)")?[^>]*>\n?([\s\S]*?)<\/Aside>/gm,
    (_match, type: string | undefined, content: string) => {
      const [first, ...rest] = dedent(content).split('\n');
      const label = ASIDE_LABELS[type ?? 'note'] ?? ASIDE_LABELS.note;
      return [
        `> **${label}:** ${first}`,
        ...rest.map((line) => `> ${line}`),
      ].join('\n');
    },
  );
  text = text.replace(
    /^[ \t]*<TabItem\s+label="([^"]*)"[^>]*>\n?([\s\S]*?)<\/TabItem>/gm,
    (_match, label: string, content: string) =>
      `**${label}**\n\n${dedent(content)}`,
  );
  text = text.replace(
    /^[ \t]*<Card\s+title="([^"]*)"[^>]*>\s*([\s\S]*?)\s*<\/Card>/gm,
    (_match, title: string, content: string) => `- **${title}**: ${content}`,
  );
  text = text.replace(/^[ \t]*<\/?(?:Tabs|CardGrid)[^>]*>\n?/gm, '');

  // ESM imports only exist at the top level of MDX, never inside a code fence.
  let insideFence = false;
  text = text
    .split('\n')
    .filter((line) => {
      if (/^\s*(```|~~~)/.test(line)) insideFence = !insideFence;
      return (
        insideFence || !/^import\s.+from\s+['"][^'"]+['"];?\s*$/.test(line)
      );
    })
    .join('\n');

  return text.replace(/\n{3,}/g, '\n\n').trim();
};

// ---------------------------------------------------------------------------
// Rules
// ---------------------------------------------------------------------------

/**
 * How to write correct Wabi markup, for a reader that has never seen Wabi.
 * Every statement restates the docs or the SCSS (sources in the comments);
 * keep it in step with them rather than adding rules of its own.
 */
export const keyRules = (site: URL | undefined): string => {
  const manifest = urlFor('/wabi-manifest.json', site);
  // Pinned to the exact version: before 1.0.0 a minor release may change the look.
  const cdnBase = `https://cdn.jsdelivr.net/npm/wabi-css@${packageVersion()}/dist`;
  return [
    // dist/wabi.css (via the manifest): none of the names below exist.
    `1. **クラス名を推測しない。** Wabi のクラスは少なく、他フレームワークの名前は存在しません（\`.btn\` \`.btn-primary\` \`.row\` \`.col-6\` \`.flex\` \`.active\` \`.disabled\` \`.mt-5\` などは無い）。全クラス・\`:root\` カスタムプロパティ・属性フックの一覧は [wabi-manifest.json](${manifest}) にあり、ここに無い名前は何もスタイルしません。`,
    // getting-started/layers.mdx, scss/_layer.scss
    '2. **レイヤー順**: `@layer foundation, layout, a11y, i18n, contents, component, utilities;`（後ろほど強い）。`@layer` に入れない通常の CSS は、詳細度に関係なく Wabi のどのレイヤーにも常に勝ちます。上書きは `@layer` の外に書くか、宣言順の末尾に自前レイヤーを足します（`@layer foundation, …, utilities, site;`）。',
    // index.mdx, content/buttons.mdx, components/*.mdx
    '3. **セマンティック HTML が先。** `h1`–`h6` `p` `a` `button` `input` `select` `table` `nav` `details` `dialog` `progress` はクラス無しでスタイルされます。コンポーネントは「要素 + クラス 1 つ」（`article.card` `aside.callout` `details.accordion` `ol.stepper` `nav.pagination` `dl.description-list`）か、ロールだけ（`[role="tablist"]` `[role="listbox"]` `[role="toolbar"]` `[role="tree"]` `[role="meter"]`）で書きます。',
    // a11y/apg-guide.mdx, _a11y.scss, component SCSS
    '4. **状態はネイティブ属性と ARIA 属性で表す。** `disabled` / `aria-disabled="true"`、`aria-current="page|step|location|true"`、`aria-selected="true"`、`aria-pressed="true"`、`aria-expanded`、`aria-invalid="true|false"`、`aria-busy="true"`、`<details open>`、`:checked` / `indeterminate`。自分で書く状態クラスは例外的な 2 つだけです（`ol.stepper > li.is-complete`、`.chip-tag.is-selected`）。',
    // scss/_variables.scss ($wa-colors), components/_chip.scss, utilities/_surface.scss, dist/wabi.css
    '5. **色の名前はセマンティック名を書く。** 正規名は `primary` `info` `success` `warning` `danger`（＋ニュートラル）。全コンポーネントを網羅するのはこちらだけです: `.banner-success` / `tr.is-success` / `.meter-success` には和色版がありません。和色名 `ai` `ruri` `koke` `kuchiba` `akane` は同じ色のエイリアスで、単独の修飾クラス（`.chip.info` = `.chip.ruri`）、`.text-*`、`.tone-*` にだけ存在します。例外はニュートラル: トーンのセマンティック名が無いので `.sumi` / `.tone-sumi` を使い、ボタンとリンクのニュートラル系は `.secondary` / `.contrast` です。エラーバナーは `.banner-danger`（DADS の用語に合わせた `.banner-error` も同じ意味で使えます）。',
    // content/buttons.mdx
    '6. **ボタン**: `<button>` がそのまま Primary。バリアントは `.secondary` `.contrast` `.outline` `.ghost` `.danger`（組み合わせ可）、サイズは `.btn-xs` `.btn-sm` `.btn-lg`。既定は幅 100% のブロックなので、横に並べるときは `.btn-inline` を付けるか `.cluster` / `.auto-grid` の中に置きます。`a[role="button"]` も同じ見た目になりますが、ページ遷移リンクには付けず、操作には `<button>` を使います。',
    // layout/*.mdx, utilities/spacing.mdx
    '7. **レイアウト**: ページは `div.page > main.container`（または `.content-grid` と子の `.breakout` / `.full`）。`.grid` は 4 → 8（md）→ 16（lg）列で、子に `.span-{n}` `.span-md-{n}` `.span-lg-{n}` `.start-*`。均等なカード並びは `.auto-grid`、1 次元は `.stack`（縦）`.cluster`（横・折り返し）`.switcher`。余白ユーティリティ `.m*-{n}` `.p*-{n}` `.gap-{n}` の `n` は `0 1 2 3 4 6` だけです。',
    // a11y/apg-guide.mdx, public/js/wabi-apg.js (header + init selectors), installation.mdx
    '8. **JavaScript**: 本体は純 CSS で、見た目は属性だけで決まります。モーダル / ドロワー（`<dialog>` + `commandfor` / `command`。`commandfor` や `closedby` に未対応のブラウザでは `wabi-apg.js` が補う）、アコーディオン / ディスクロージャー / `details.dropdown`、カルーセル、ネイティブの checkbox・radio・`input[role="switch"]` は JS 不要です。次のパターンは CSS が状態属性を書き換えないので、キーボード操作と状態切替に同梱の補助スクリプト `wabi-apg.js`（バンドラーでは `import "wabi-css/js/apg"`、`<script>` では 10 の URL）か同等の実装が要ります: タブ（`.tabs` > `[role="tablist"]`）、メニューボタン（`[aria-haspopup="menu"][aria-controls]`）、ツールチップ（`[data-tooltip-target]` + `[popover="manual"][role="tooltip"]`）、トグルボタン（`[data-apg-toggle][aria-pressed]`）、`button[role="switch"][aria-checked]`、3 状態チェックボックス（`[data-apg-mixed-group]`）、`.combobox`、リストボックス（`[role="listbox"][data-apg-listbox]`）、ツールバー、ツリービュー。',
    // tokens/colors.mdx, tokens/customization.mdx
    '9. **テーマとトークン**: 色は `light-dark()` で自動切替、固定するときは `<html data-theme="light|dark">`。ページの一部だけテーマを変えるときは、その範囲を囲む要素に `data-theme` を付けます（入れ子可）。値を直書きせず `var(--primary)` `var(--spacing)` `var(--border-radius)` `var(--surface-subtle)` などのカスタムプロパティを使います。',
    // getting-started/installation.mdx, package.json (exports)
    `10. **読み込み方**: ビルドなしの HTML では \`<link rel="stylesheet" href="${cdnBase}/wabi.min.css">\` を \`<head>\` に置き、補助スクリプトが要るときだけ \`<script src="${cdnBase}/js/wabi-apg.js" defer></script>\` を足します（URL のバージョンは固定する）。npm では \`npm install wabi-css\` のあと、バンドラーのエントリーで \`import "wabi-css";\`（補助スクリプトは \`import "wabi-css/js/apg";\`）。SCSS から使うときは \`@use "wabi-css/scss/wabi";\`（別途 \`sass\` が必要）。`,
  ].join('\n');
};
