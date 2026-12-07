// /llms-full.txt — every docs page as plain Markdown in sidebar order, so a
// model can load the whole documentation in one request.

import type { APIRoute } from 'astro';
import {
  keyRules,
  loadSections,
  mdxToMarkdown,
  packageVersion,
  urlFor,
} from './_llms';

export const GET: APIRoute = async ({ site }) => {
  const sections = await loadSections();
  const parts = [
    `# Wabi CSS v${packageVersion()} — 全ドキュメント`,
    `> CSS Cascade Layers（\`@layer\`）ベースのセマンティック＆軽量 CSS フレームワーク Wabi CSS のドキュメント全文です。索引は [llms.txt](${urlFor('/llms.txt', site)})、全クラス一覧は [wabi-manifest.json](${urlFor('/wabi-manifest.json', site)}) を参照してください。`,
    // Repeated from llms.txt: a reader that loads only this file still needs them.
    `## マークアップのルール\n\n${keyRules(site)}`,
  ];

  for (const section of sections) {
    for (const page of section.pages) {
      const header = [
        `# ${page.title}`,
        `セクション: ${section.label} / URL: ${urlFor(page.path, site)}`,
      ];
      if (page.description) header.push('', `> ${page.description}`);
      parts.push('---', header.join('\n'), mdxToMarkdown(page.body));
    }
  }

  return new Response(`${parts.join('\n\n')}\n`, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
};
