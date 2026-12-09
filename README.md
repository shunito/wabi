<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./src/assets/wabi-logo-dark.svg" />
    <img src="./src/assets/wabi-logo-light.svg" alt="Wabi CSS" width="56" height="56" />
  </picture>
</p>

<h1 align="center">Wabi CSS</h1>

<p align="center">
  侘び寂びの静けさと、最新 Web 標準をひとつの CSS に。<br />
  CSS Cascade Layers（<code>@layer</code>）・OKLCH 和色パレット・ゼロ依存モダンレイアウト・DADS を参考にした UI を備えたセマンティック CSS フレームワーク
</p>

<p align="center">
  <strong>v0.5.0</strong> · <strong>MIT License</strong> · <strong>ランタイム依存ゼロ</strong> · <code>dist/wabi.min.css</code> 約 26 KB (gzip)
</p>

---

## 主な特徴

- **侘び寂び OKLCH カラー & `light-dark()`**
  知覚均等な OKLCH カラースケールと `light-dark()` / `color-mix()`（`in oklch` / `in oklab`）を全面採用。`prefers-color-scheme` と `data-theme="light" | "dark"` に自動追従し、6 つのセマンティックカラーに和色名（**墨・藍・瑠璃・苔・朽葉・茜**）を定義しています。
- **`@layer` 7 層構造による安全なカスケード**
  `foundation → layout → a11y → i18n → contents → component → utilities` の明確なレイヤー順により、詳細度（Specificity）の衝突なく別サイトの CSS から上書きできます。
- **公式アイコンセット Iconoir（1.5px / MIT）**
  日本語タイポグラフィの余白と調和する `1.5px` ラインの [Iconoir](https://iconoir.com/) を公式採用。内蔵 UI アイコン（`--icon-*` / `--banner-icon`）の統一に加え、`.icon` / `.with-icon` ユーティリティを提供します（ランタイム依存なし）。
- **ゼロ依存 16 分割モダン CSS レイアウト**
  外部グリッドライブラリを排し、段階スケール（`4 → 8 → 16`）の `.grid` / `.grid-16`、Intrinsic な `.auto-grid`、`.subgrid-rows` / `.subgrid-cols`、Named-line フルブリード `.content-grid`、Container Queries 対応 `.cq` / `.card-adaptive`、Stack / Cluster / Switcher プリミティブを収録しています。
- **Zero-JS 優先の最新ブラウザ API & DADS を参考にしたコンポーネント**
  Popover API + CSS Anchor Positioning ツールチップ、`commandfor` / `closedby="any"` モーダル＆ドロワー、`@starting-style` トランジション、`::details-content` アコーディオン／ディスクロージャー、`field-sizing: content`、`:user-invalid` に加え、デジタル庁デザインシステム（DADS）を参考にしたバナー・チップ（6 色 × 4 表現）・ページネーション・ステッパー・タブ・リソースリストを同梱しています。一部は Baseline Newly available / Limited availability の機能です。未対応ブラウザでの挙動は、ドキュメントの「対応ブラウザ」にまとめています。
- **アクセシビリティ（a11y）と日本語最適化（i18n）**
  DADS を参考にした高コントラスト二重 `:focus-visible` リング、`prefers-reduced-motion` の尊重、RTL 対応、および `[lang="ja"]` / `[lang="en"]` に応じた行間・余白・見出しバランス調整を標準装備しています。

---

## 向いている用途

- **コンテンツ中心のサイト**：コーポレートサイト、ドキュメント、ブログ、公共系のサイト。セマンティック HTML を書けば整い、日本語の組版と DADS を参考にした UI が最初から入っています。
- **ビルドなしで使いたい場面**：CSS 1 ファイルを読み込むだけなので、静的ページや単体の HTML にそのまま使えます。
- **AI にマークアップを書かせる場面**：状態の見た目を `aria-*` 属性やネイティブ要素にかけているため、ARIA を省いたマークアップは見た目も崩れ、間違いに気づけます。クラスの数も少なく、生成される HTML が短く済みます。

React などで作るアプリケーションの部品集としては設計していません。その用途にはコンポーネントライブラリのほうが向いています。

---

## 和色セマンティックパレット

標準のセマンティック名と「侘び寂び」の和色トークン（`--color-*`）の両方を利用できます。基本は役割を表す標準名（`primary` / `success` など）で書き、和色名（`ai` / `koke` など）は同じ色の別名として、修飾クラス（`.ai`）・文字色（`.text-ai`）・トーン（`.tone-ai`）で使えます。墨（`.sumi` / `.tone-sumi`）だけは和色名が正式な名前です。

| セマンティック役割 | 和色名 | 和色トークン / クラス | 標準トークン / クラス | 色相（OKLCH） |
| :--- | :--- | :--- | :--- | :--- |
| Neutral | **墨** (`sumi`) | `--color-sumi` / `.sumi` | `--muted-color`, `--contrast` | `240deg` |
| Primary | **藍** (`ai`) | `--color-ai` / `.ai` | `--primary` / `.primary` | `215deg` |
| Info | **瑠璃** (`ruri`) | `--color-ruri` / `.ruri` | `--info` / `.info` | `245deg` |
| Success | **苔** (`koke`) | `--color-koke` / `.koke` | `--success` / `.success` | `150deg` |
| Warning | **朽葉** (`kuchiba`) | `--color-kuchiba` / `.kuchiba` | `--warning` / `.warning` | `80deg` |
| Danger | **茜** (`akane`) | `--color-akane` / `.akane` | `--danger` / `.danger` | `25deg` |

---

## クイックスタート・別サイトへの導入

### 1. CDN から読み込む（ビルド不要）

`<head>` に 1 行足すだけで使えます。1.0.0 より前はマイナーバージョンでも見た目が変わることがあるため、URL のバージョンは固定してください。

```html
<!doctype html>
<html lang="ja">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="color-scheme" content="light dark" />
    <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/wabi-css@0.5.0/dist/wabi.min.css" />
  </head>
  <body>
    <main class="container">
      <h1>こんにちは、Wabi CSS</h1>
      <div class="banner banner-info" role="status">
        <p class="banner-title">お知らせ</p>
        <p class="banner-body">セマンティック HTML と OKLCH 和色パレットで静謐な UI を構築できます。</p>
      </div>
      <div class="cluster">
        <span class="chip ai">藍 (Primary)</span>
        <span class="chip ruri">瑠璃 (Info)</span>
        <span class="chip koke">苔 (Success)</span>
        <span class="chip kuchiba">朽葉 (Warning)</span>
        <span class="chip akane">茜 (Danger)</span>
      </div>
    </main>
  </body>
</html>
```

CDN を使わず自分のサイトに置く場合は、[リリースページ](https://github.com/shunito/wabi/releases) から `wabi.min.css`（または非圧縮の `wabi.css`）をダウンロードして読み込みます。

### 2. npm でインストール

```sh
npm install wabi-css
```

```ts
// 圧縮版 CSS（default）
import 'wabi-css';

// 非圧縮版 CSS
import 'wabi-css/css';
```

### 3. SCSS ソースを取り込んでカスタマイズ

SCSS ソースもパッケージに同梱しています。コンパイルには Dart Sass（`npm install -D sass`）が必要です。

```scss
@use "wabi-css/scss/theme/colors" with (
  $primary-hue: 220deg
);
@use "wabi-css/scss/wabi";
```

### 4. 任意の補助スクリプト

キーボード操作などを担う `wabi-apg.js` と、ライト/ダーク手動切替の `minimal-theme-switcher.js`（`wabiPreferredColorScheme` キーで管理、`Auto` 時は `localStorage` を削除して OS 設定にリアルタイム追従）は、必要な場合だけ読み込みます。

```ts
// バンドラーを使う場合
import 'wabi-css/js/apg';
import 'wabi-css/js/theme-switcher';
```

```html
<!-- バンドラーを使わない場合 -->
<script src="https://cdn.jsdelivr.net/npm/wabi-css@0.5.0/dist/js/wabi-apg.js" defer></script>
<script src="https://cdn.jsdelivr.net/npm/wabi-css@0.5.0/dist/js/minimal-theme-switcher.js" defer></script>
```

各方法の詳細は[導入ガイド](https://wabi.studio-ito.net/getting-started/installation/)を参照してください。

---

## コマンド一覧

| コマンド | 内容 |
| :--- | :--- |
| `npm run build:css` | `scss/wabi.scss` をコンパイル・PostCSS 処理し `dist/` と `public/` に出力 |
| `npm run dev` | CSS ビルド後、Astro Starlight ドキュメントの開発サーバーを起動 |
| `npm run build` | CSS ビルドとドキュメントサイト（`docs-dist/`）の本番ビルドを実行 |
| `npm run preview` | ビルド済みドキュメントサイトをローカルプレビュー |
| `npm run lint` | Stylelint（`scss/**/*.scss`）と ESLint を実行 |
| `npm run lint:astro` | `.astro` ファイルに Markuplint を実行 |

---

## ディレクトリ構成

```text
wabi/
├── scss/
│   ├── theme/            # OKLCH 和色パレット・light-dark() トークン・Iconoir 内蔵アイコン
│   ├── foundation/       # モダンブラウザ向け軽量リセット・モーション軽減設定
│   ├── layout/           # コンテナ・16分割グリッド・Subgrid・プリミティブ
│   ├── content/          # タイポグラフィ・ボタン・フォーム・テーブル・コード
│   ├── components/       # カード・バナー・チップ・ドロワー・モーダル・タブ・ステッパー等
│   └── utilities/        # .icon / .with-icon・ローディング・Popover ツールチップ
├── dist/                 # 配布用ビルド出力（wabi.css / wabi.min.css・js/・wabi-manifest.json）
├── public/               # ファビコン・配布同期アセット・任意の補助 JS（テーマ切替・APG）
├── scripts/              # ビルド・クラスマニフェスト生成・アクセシビリティテスト用スクリプト
├── src/
│   ├── assets/           # Wabi 公式ロゴ SVG（ライト／ダーク）
│   ├── content/docs/     # Astro + Starlight デザインシステムドキュメント（MDX）
│   ├── components/       # ドキュメント用プレビュー（WabiPreview 等）・デモ用部品
│   ├── layouts/          # デモページ用レイアウト
│   ├── pages/demo/       # レイヤー別デモページ（/demo/*）
│   └── styles/           # Starlight カスタムテーマ
└── docs-dist/            # ドキュメントサイト本番ビルド出力先
```

---

## 謝辞（Acknowledgments）

Wabi CSS は、優れた先達プロジェクトとオープンな設計思想に支えられて作られています。

- **[Pico.css](https://picocss.com/)**
  Wabi CSS の出発点です。Wabi CSS は Pico CSS v1.5（MIT License）の Sass ソースを改変するところから始まり、現在もフォーム・タイポグラフィ・ボタンなどのスタイルや変数名に Pico 由来のコードが残っています。セマンティック HTML ファーストの設計哲学と最小限かつ誠実な変数構成の着想元でもあります。Pico.css はすでにメンテナンスを終了していますが、マークアップ本来の美しさを大切にする同プロジェクトの功績に深く感謝と敬意を表します。Wabi CSS はその精神を受け継ぎつつ、`@layer`・OKLCH 和色パレット・最新ブラウザ API・ゼロ依存 16 分割グリッド・日本語タイポグラフィ最適化へと独自に発展させています。
- **[デジタル庁デザインシステム（DADS）](https://design.digital.go.jp/dads/)**
  バナー、チップ、ステッパー、ドロワー、エラーサマリー、高コントラストな二重フォーカスリングなどのアクセシビリティおよび UI パターン設計で多くの知見を参照しています。
- **[Iconoir](https://iconoir.com/)**
  Wabi CSS の公式アイコンセットとして採用しています（MIT License）。内蔵 UI アイコンは Iconoir の SVG を埋め込んだものです。
- **[Astro](https://astro.build/) & [Starlight](https://starlight.astro.build/)**
  インタラクティブなライブプレビュー付きデザインシステムドキュメントの構築に使用しています。
- **写真**
  ドキュメントとデモのサンプル画像は、[Unsplash](https://unsplash.com/photos/a562ZEFKW8I) で公開されている Aleksandar Jason 氏の写真です。

---

## コントリビューション

不具合の報告や要望は [Issue](https://github.com/shunito/wabi/issues) で受け付けています。外部からのプルリクエストは受け付けていません。詳しくは [CONTRIBUTING.md](./CONTRIBUTING.md) を、脆弱性の報告は [SECURITY.md](./SECURITY.md) を見てください。

---

## ライセンス

[MIT License](./LICENSE) © 2023 Shunsuke Ito

Wabi CSS には Pico CSS・normalize.css・Iconoir に由来するコードとアイコンが含まれます。それぞれの著作権表示とライセンス全文は [THIRD-PARTY-NOTICES.md](./THIRD-PARTY-NOTICES.md) に記載しています。
