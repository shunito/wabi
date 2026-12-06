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
      favicon: '/favicon.svg',
      logo: {
        light: './src/assets/wabi-logo-light.svg',
        dark: './src/assets/wabi-logo-dark.svg',
        replacesTitle: false,
      },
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
          label: 'デザイントークン (foundation)',
          items: [
            { label: 'カラーパレット', slug: 'tokens/colors' },
            {
              label: 'タイポグラフィとスペーシング',
              slug: 'tokens/typography-and-spacing',
            },
            { label: 'アイコン (Iconoir)', slug: 'tokens/icons' },
            { label: 'カスタマイズ実践', slug: 'tokens/customization' },
          ],
        },
        {
          label: 'レイアウト (layout)',
          items: [
            { label: 'コンテナとセクション', slug: 'layout/container-and-section' },
            { label: 'グリッドシステム (16分割 & Subgrid)', slug: 'layout/grid' },
            { label: 'プリミティブとコンテナクエリ', slug: 'layout/primitives' },
          ],
        },
        {
          label: 'アクセシビリティ & 国際化 (a11y / i18n)',
          items: [
            { label: 'アクセシビリティ基礎 (a11y)', slug: 'a11y/accessibility' },
            { label: 'WAI-ARIA APG 対応と参考ヘルパー', slug: 'a11y/apg-guide' },
            { label: '国際化 (i18n) と RTL', slug: 'a11y/i18n-and-rtl' },
          ],
        },
        {
          label: 'コンテンツ (contents)',
          items: [
            { label: 'タイポグラフィと文章', slug: 'content/typography' },
            { label: 'ボタン', slug: 'content/buttons' },
            { label: 'フォーム要素', slug: 'content/forms' },
            { label: 'テーブルとコード', slug: 'content/tables-and-code' },
          ],
        },
        {
          label: 'コンポーネント (component)',
          items: [
            { label: 'カード (article.card)', slug: 'components/card' },
            { label: 'アコーディオン・ディスクロージャー', slug: 'components/accordion' },
            { label: 'バナー (Notification / Emergency)', slug: 'components/banner' },
            { label: 'チップラベル・チップタグ', slug: 'components/chip' },
            { label: 'ドロップダウン (details / popover)', slug: 'components/dropdown' },
            { label: 'モーダル (dialog)', slug: 'components/modal' },
            { label: 'ドロワー (dialog.drawer)', slug: 'components/drawer' },
            { label: 'ナビゲーション (nav)', slug: 'components/navigation' },
            { label: 'ユーティリティリンク・言語切替', slug: 'components/utility-and-language' },
            { label: '目次・ヘッダー / フッター', slug: 'components/toc-and-landmarks' },
            { label: 'ページネーション・ステッパー', slug: 'components/pagination-and-stepper' },
            { label: 'タブ (tabs)', slug: 'components/tabs' },
            { label: 'カルーセル (.carousel)', slug: 'components/carousel' },
            { label: 'リスト・ディバイダー・注釈', slug: 'components/lists-and-dividers' },
            { label: 'プログレス・メーター', slug: 'components/progress' },
            {
              label: 'APG ウィジェット (Listbox / Toolbar / Tree)',
              slug: 'components/apg-widgets',
            },
          ],
        },
        {
          label: 'ユーティリティ (utilities)',
          items: [
            { label: 'サーフェス・色・タイポグラフィ', slug: 'utilities/surface-and-typography' },
            { label: 'スペーシング・表示・配置', slug: 'utilities/spacing-and-layout' },
            { label: 'ローディングとツールチップ', slug: 'utilities/loading-and-tooltip' },
          ],
        },
        {
          label: 'デモ（レイヤー別）',
          items: [
            { label: 'レイヤー別デモ一覧 (/demo)', link: '/demo/' },
            { label: '1-2. foundation / layout', link: '/demo/foundation-layout/' },
            { label: '3-4. a11y / i18n', link: '/demo/a11y-i18n/' },
            { label: '5. contents', link: '/demo/contents/' },
            { label: '6. component', link: '/demo/components/' },
            { label: '7. utilities', link: '/demo/utilities/' },
          ],
        },
      ],
    }),
  ],
});
