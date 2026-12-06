# Wabi CSS

CSS Cascade Layers（`@layer`）とゼロ依存のモダン CSS レイアウト（`4 → 8 → 16` 分割 CSS Grid / Subgrid / Container Queries）を基盤にした、セマンティック・軽量・カスタマイズ可能な CSS フレームワークです。

- **ゼロ依存＆軽量**: 外部 CSS フレームワーク（Bootstrap 等）に依存せず、CSS 標準機能のみで構築されています。
- **@layer 7 層構造**: `foundation`, `layout`, `a11y`, `i18n`, `contents`, `component`, `utilities` の明確な優先順位により、別サイトのスタイルと競合せず安全に上書きできます。
- **モダン 16 分割レイアウトシステム**: 段階スケール（`4 → 8 → 16`）の `.grid`、Intrinsic な `.auto-grid`、`.subgrid-rows`/`.subgrid-cols`、Named-line フルブリード `.content-grid`、`.stack`/`.cluster`/`.switcher`/`.cq` プリミティブを同梱しています。
- **セマンティック HTML ファースト**: `h1`〜`h6`、フォーム、ボタン、テーブル、`details`、`dialog`、`nav` など標準 HTML 要素に既定スタイルを提供します。
- **ライト / ダークテーマ**: `prefers-color-scheme` と `data-theme="light" | "dark"` の双方に対応しています。
- **デザインシステムドキュメント**: Astro + Starlight によるインタラクティブなライブプレビュー付きドキュメントを同梱しています。

## 別サイトへの導入

### 1. npm / ローカルパス / GitHub から導入

```json
{
  "dependencies": {
    "wabi-css": "file:../wabi"
  }
}
```

```ts
// 圧縮版 CSS（default）
import 'wabi-css';

// 非圧縮版 CSS
import 'wabi-css/css';
```

SCSS ソースを取り込んで変数をカスタマイズする場合：

```scss
@use "wabi-css/scss/theme/colors" with (
  $primary-hue: 220deg
);
@use "wabi-css/scss/wabi";
```

### 2. ビルド済み CSS ファイルを直接コピー

`npm run build:css` で生成される `dist/wabi.min.css`（または `dist/wabi.css`）を対象サイトに配置し、`<link rel="stylesheet">` で読み込みます。

## コマンド一覧

| コマンド | 内容 |
| :--- | :--- |
| `npm run build:css` | `scss/wabi.scss` をコンパイル・PostCSS 処理し `dist/` と `public/` に出力 |
| `npm run dev` | CSS ビルド後、Astro Starlight ドキュメントの開発サーバーを起動 |
| `npm run build` | CSS ビルドとドキュメントサイト（`docs-dist/`）の本番ビルドを実行 |
| `npm run preview` | ビルド済みドキュメントサイトをローカルプレビュー |
| `npm run lint` | Stylelint（`scss/**/*.scss`）と ESLint を実行 |
| `npm run lint:astro` | `.astro` ファイルに Markuplint を実行 |

## ディレクトリ構成

```text
wabi/
├── scss/                 # Wabi CSS フレームワーク本体（SCSS ソース）
├── dist/                 # 配布用ビルド済み CSS（wabi.css / wabi.min.css）
├── public/               # 静的アセット・補助 JS（modal.js 等）
├── src/
│   ├── content/docs/     # Astro Starlight デザインシステムドキュメント（MDX）
│   ├── components/docs/  # WabiPreview / ColorSwatch 等ドキュメント用コンポーネント
│   ├── pages/demo.astro  # 全要素一覧フルデモページ（/demo）
│   └── styles/           # Starlight カスタムテーマ
└── docs-dist/            # ドキュメントサイトビルド出力先
```
