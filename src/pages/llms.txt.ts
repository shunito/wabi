// /llms.txt — the short index an LLM reads first (https://llmstxt.org/):
// what Wabi is, the rules for writing its markup, and where each page lives.

import type { APIRoute } from 'astro';
import { keyRules, loadSections, packageVersion, urlFor } from './_llms';

export const GET: APIRoute = async ({ site }) => {
  const sections = await loadSections();
  const lines = [
    '# Wabi CSS',
    '',
    `> Wabi CSS（npm: \`wabi-css\` v${packageVersion()}）は CSS Cascade Layers（\`@layer\`）ベースのセマンティック＆軽量 CSS フレームワークです。標準の HTML 要素と ARIA 属性をそのままスタイルし、クラスは最小限。本体は依存ゼロの純 CSS（\`dist/wabi.css\` / \`dist/wabi.min.css\`）で、OKLCH + \`light-dark()\` によるライト／ダーク自動切替を備えます。`,
    '',
    '## マークアップのルール',
    '',
    keyRules(site),
    '',
    '## 機械可読リソース',
    '',
    `- [wabi-manifest.json](${urlFor('/wabi-manifest.json', site)}): 全クラス・\`:root\` カスタムプロパティ・属性フックと、それぞれが属するレイヤー`,
    `- [llms-full.txt](${urlFor('/llms-full.txt', site)}): 全ドキュメントを 1 つの Markdown にまとめたもの（各コンポーネントの HTML 例を含む）`,
    `- [wabi.css](${urlFor('/wabi.css', site)}): ビルド済み CSS（非圧縮）`,
  ];

  const optional: string[] = [];
  for (const section of sections) {
    if (section.pages.length > 0) {
      lines.push('', `## ${section.label}`, '');
      for (const page of section.pages) {
        // Sidebar labels already name the element or class a page covers;
        // the frontmatter descriptions would triple the size of this index.
        lines.push(`- [${page.label}](${urlFor(page.path, site)})`);
      }
    }
    for (const link of section.links) {
      optional.push(`- [${link.label}](${urlFor(link.link ?? '/', site)})`);
    }
  }

  // "Optional" is the llms.txt convention for links a reader may skip when
  // context is short: the demo pages show the same components as the docs.
  if (optional.length > 0) lines.push('', '## Optional', '', ...optional);

  return new Response(`${lines.join('\n')}\n`, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
};
