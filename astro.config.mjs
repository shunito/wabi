import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';

// https://astro.build/config
export default defineConfig({
  outDir: './docs-dist',
  integrations: [
    starlight({
      title: 'Wabi CSS',
      description:
        'CSS Cascade Layers（@layer）ベースのセマンティック＆軽量 CSS フレームワーク',
      defaultLocale: 'root',
      locales: {
        root: {
          label: '日本語',
          lang: 'ja',
        },
      },
      customCss: ['./src/styles/starlight-custom.css'],
      sidebar: [
        {
          label: 'はじめに',
          items: [
            { label: '設計思想と概要', slug: 'getting-started/overview' },
            { label: '導入・別サイトへの応用', slug: 'getting-started/installation' },
            { label: 'カスケードレイヤー設計', slug: 'getting-started/layers' },
          ],
        },
        {
          label: 'デザイントークン',
          items: [
            { label: 'カラーパレット', slug: 'tokens/colors' },
            {
              label: 'タイポグラフィとスペーシング',
              slug: 'tokens/typography-and-spacing',
            },
            { label: 'カスタマイズ実践', slug: 'tokens/customization' },
          ],
        },
        {
          label: 'レイアウト',
          items: [
            { label: 'コンテナとセクション', slug: 'layout/container-and-section' },
            { label: 'グリッドシステム (16分割 & Subgrid)', slug: 'layout/grid' },
            { label: 'プリミティブとコンテナクエリ', slug: 'layout/primitives' },
          ],
        },
        {
          label: 'コンテンツ',
          items: [
            { label: 'タイポグラフィと文章', slug: 'content/typography' },
            { label: 'ボタン', slug: 'content/buttons' },
            { label: 'フォーム要素', slug: 'content/forms' },
            { label: 'テーブルとコード', slug: 'content/tables-and-code' },
          ],
        },
        {
          label: 'コンポーネント',
          items: [
            { label: 'カード (article.card)', slug: 'components/card' },
            { label: 'アコーディオン (details.accordion)', slug: 'components/accordion' },
            { label: 'ドロップダウン (details.dropdown)', slug: 'components/dropdown' },
            { label: 'モーダル (dialog)', slug: 'components/modal' },
            { label: 'ナビゲーション (nav)', slug: 'components/navigation' },
            { label: 'プログレスバー (progress)', slug: 'components/progress' },
          ],
        },
        {
          label: 'ユーティリティ & a11y',
          items: [
            { label: 'ローディングとツールチップ', slug: 'utilities/loading-and-tooltip' },
            {
              label: 'アクセシビリティと国際化',
              slug: 'utilities/accessibility-and-i18n',
            },
          ],
        },
        {
          label: 'フルデモ',
          items: [{ label: 'フルデモページ (/demo)', link: '/demo' }],
        },
      ],
    }),
  ],
});
