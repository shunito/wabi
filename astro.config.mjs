import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';

// https://astro.build/config
export default defineConfig({
  // Production origin (Cloudflare Pages, served at the domain root, so no `base`).
  // Canonical links, the sitemap and the absolute URLs in llms.txt derive from it.
  site: 'https://wabi.studio-ito.net',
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
      social: [
        { icon: 'github', label: 'GitHub', href: 'https://github.com/shunito/wabi' },
      ],
      defaultLocale: 'root',
      locales: {
        root: {
          label: '日本語',
          lang: 'ja',
        },
      },
      customCss: ['./src/styles/starlight-custom.css'],
      components: {
        Head: './src/components/docs/Head.astro',
      },
      sidebar: [
        {
          label: 'はじめに',
          items: [
            { label: '設計思想と概要', slug: 'getting-started/overview' },
            { label: '導入・別サイトへの応用', slug: 'getting-started/installation' },
            { label: 'カスケードレイヤー設計', slug: 'getting-started/layers' },
            { label: '対応ブラウザ', slug: 'getting-started/browser-support' },
          ],
        },
        {
          label: 'デザイントークン (foundation)',
          items: [
            { label: 'カラーパレット', slug: 'tokens/colors' },
            { label: 'タイポグラフィトークン', slug: 'tokens/typography' },
            { label: 'スペーシング・レイアウトトークン', slug: 'tokens/spacing' },
            { label: 'アイコン (Iconoir)', slug: 'tokens/icons' },
            { label: 'カスタマイズ実践', slug: 'tokens/customization' },
          ],
        },
        {
          label: 'レイアウト (layout)',
          items: [
            { label: 'コンテナとセクション', slug: 'layout/container' },
            { label: 'グリッドシステム (16分割 & Subgrid)', slug: 'layout/grid' },
            { label: 'プリミティブ (.stack / .cluster / .switcher)', slug: 'layout/primitives' },
            { label: 'コンテナクエリ (.cq)', slug: 'layout/container-queries' },
          ],
        },
        {
          label: 'アクセシビリティ & 国際化 (a11y / i18n)',
          items: [
            { label: 'アクセシビリティ基礎 (a11y)', slug: 'a11y/accessibility' },
            { label: 'WAI-ARIA APG パターンと参考ヘルパー', slug: 'a11y/apg-guide' },
            { label: '国際化 (i18n) と RTL', slug: 'a11y/i18n-and-rtl' },
          ],
        },
        {
          label: 'コンテンツ (contents)',
          items: [
            { label: 'タイポグラフィ（見出し・段落・引用）', slug: 'content/typography' },
            { label: 'リンク', slug: 'content/links' },
            { label: 'メディア・画像', slug: 'content/media' },
            { label: 'コード・キーボード入力', slug: 'content/code' },
            { label: 'テーブル (table)', slug: 'content/tables' },
            { label: 'ボタン', slug: 'content/buttons' },
            { label: 'フォーム基本（入力・Select・検証）', slug: 'content/forms' },
            { label: 'チェックボックス', slug: 'content/checkbox' },
            { label: 'ラジオボタン', slug: 'content/radio' },
            { label: 'スイッチ (role="switch")', slug: 'content/switch' },
            { label: '検索ボックス (.search-box)', slug: 'content/search-box' },
            { label: '日付・時刻入力 (.date-input-group)', slug: 'content/date-input' },
            { label: 'コンボボックス (.combobox / datalist)', slug: 'content/combobox' },
          ],
        },
        {
          label: 'コンポーネント (component)',
          items: [
            { label: 'サイトヘッダー (.site-header)', slug: 'components/site-header' },
            { label: 'ナビゲーション (nav)', slug: 'components/navigation' },
            { label: 'サイトフッター (.site-footer)', slug: 'components/site-footer' },
            { label: 'パンくずリスト', slug: 'components/breadcrumb' },
            { label: 'カード (article.card)', slug: 'components/card' },
            { label: 'バナー (Notification / Emergency)', slug: 'components/banner' },
            { label: '注釈ブロック (aside.callout)', slug: 'components/callout' },
            { label: 'アコーディオン (details.accordion)', slug: 'components/accordion' },
            { label: 'ディスクロージャー (details.disclosure)', slug: 'components/disclosure' },
            { label: 'タブ (tabs)', slug: 'components/tabs' },
            { label: 'モーダル (dialog)', slug: 'components/modal' },
            { label: 'ドロワー (dialog.drawer)', slug: 'components/drawer' },
            { label: 'ドロップダウン (details / popover)', slug: 'components/dropdown' },
            { label: 'ページネーション (nav.pagination)', slug: 'components/pagination' },
            { label: '目次 (nav.toc)', slug: 'components/toc' },
            { label: 'ステッパー (ol.stepper)', slug: 'components/stepper' },
            { label: 'チップラベル (.chip)', slug: 'components/chip-label' },
            { label: 'チップタグ (.chip-tag)', slug: 'components/chip-tag' },
            { label: '説明リスト (dl.description-list)', slug: 'components/description-list' },
            { label: 'リソースリスト (ul.resource-list)', slug: 'components/resource-list' },
            { label: 'ディバイダー (.divider-*)', slug: 'components/divider' },
            { label: 'プログレスバー (progress)', slug: 'components/progress' },
            { label: 'メーター ([role="meter"])', slug: 'components/meter' },
            { label: 'ユーティリティリンク (.utility-links)', slug: 'components/utility-links' },
            { label: 'ランゲージセレクター (.lang-selector)', slug: 'components/language-selector' },
            { label: 'カルーセル (.carousel)', slug: 'components/carousel' },
            { label: 'リストボックス ([role="listbox"])', slug: 'components/listbox' },
            { label: 'ツールバー ([role="toolbar"])', slug: 'components/toolbar' },
            { label: 'ツリービュー ([role="tree"])', slug: 'components/tree' },
          ],
        },
        {
          label: 'ユーティリティ (utilities)',
          items: [
            { label: '背景・サーフェス (.bg-*)', slug: 'utilities/background' },
            { label: '和色トーン (.tone-*)', slug: 'utilities/tone' },
            { label: '文字色 (.text-*)', slug: 'utilities/text-color' },
            { label: '枠線・角丸・影', slug: 'utilities/border-and-shadow' },
            { label: 'タイポグラフィ', slug: 'utilities/typography' },
            { label: 'スペーシング (.m* / .p* / .gap-*)', slug: 'utilities/spacing' },
            { label: '表示・幅 (.d-* / .w-*)', slug: 'utilities/display' },
            { label: '配置 (.justify-* / .items-* / .self-*)', slug: 'utilities/alignment' },
            { label: 'ローディング ([aria-busy="true"])', slug: 'utilities/loading' },
            { label: 'ツールチップ ([popover][role="tooltip"])', slug: 'utilities/tooltip' },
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
