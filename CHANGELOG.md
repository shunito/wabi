# 変更履歴

Wabi CSS の主な変更を記録します。書式は [Keep a Changelog](https://keepachangelog.com/ja/1.1.0/) に、バージョン番号は [Semantic Versioning](https://semver.org/lang/ja/) に従います。1.0.0 より前は、マイナーバージョンでも見た目や挙動が変わることがあります。

## [未リリース]

### 変更

- ルートの文字サイズ（`--font-size`）を `px` からパーセントに変えました。ブラウザの文字サイズ設定を大きくしている場合に、その設定が反映されるようになります。設定が既定（16px）のままなら、大きさは変わりません。`--font-size` を `px` で上書きしている場合も、これまでどおり動きます。
- コードブロック（`pre > code`）の文字サイズを `14px` から `0.875rem` に変えました。本文と同じ比率で拡大するため、幅の広い画面では最大 16.6px になります。

### 修正

- パンくずリストの区切り文字（`/`）が、スクリーンリーダーで読み上げられないようにしました。

## [0.4.2] - 2026-12-08

### 修正

- 円形プログレスリング（`progress.progress-ring`）の縁のギザギザを減らしました。内側の縁と、進捗の終端（バーとトラックの境目）にアンチエイリアスが効いていなかったためです。等倍の画面で特に目立っていました。

## [0.4.1] - 2026-12-08

### 修正

- `nav` の中に置いた `<ul popover>`（ポップオーバーメニューなど）が、閉じていても透明なまま画面に残り、下にあるリンクやボタンへのクリックを受け取ってしまう問題を直しました。`nav ul` の `display: flex` が、閉じたポップオーバーを隠すブラウザ標準の指定に勝っていたためです。

## [0.4.0] - 2026-12-08

最初の公開版です。0.3.0 までは開発中の内部バージョンで、公開していません。

### 設計

- **CSS カスケードレイヤー**で、foundation → layout → a11y → i18n → contents → component → utilities の順に詳細度を管理します。
- **ランタイム依存ゼロ**です。`dist/wabi.min.css` の1ファイルで動きます（約 24 KB gzip）。
- **基本のスタイルは Baseline Widely available** の機能で成り立ちます。モーダル・ドロワー（Invoker Commands / `closedby`）とツールチップ・ポップオーバーメニュー（CSS Anchor Positioning）は、より新しい機能を使います。未対応ブラウザでは、モーダルとドロワーの開閉を同梱の `wabi-apg.js` が補い、ツールチップとメニューは画面の中央に出ます。機能ごとの状況はドキュメントの「対応ブラウザ」にまとめています。IE や古いブラウザ向けのハックは含みません。
- 余白や配置は**論理プロパティ**で指定しているので、RTL や縦書きにもそのまま対応します。

### 含まれるもの

- **デザイントークン**
  - OKLCH と `light-dark()` による和色パレット：墨・藍・瑠璃・苔・朽葉・茜。それぞれ subtle・border・text のトークンがあります。
  - サーフェス4段階とボーダー3段階、密度（`--density`）の切り替え。表のセル余白も密度に合わせて変わります。
  - Iconoir のアイコン。`mask-image` で描くので、`currentcolor` または `--icon-color` で色が付きます。
- **レイアウト**
  - 16分割グリッド、`.auto-grid`、Subgrid、コンテナクエリ（`.cq`）、`.content-grid`。
  - プリミティブ：`.stack` / `.cluster` / `.switcher`。
  - `figure.scroller` と `.scroller-fade`。
- **アクセシビリティ**
  - 統一した二重フォーカスリング、`.sr-only`、`.skip-link`、動きを減らす設定への対応。
  - WAI-ARIA APG パターンのスタイル：tabs・menu button・dialog・alert dialog・disclosure・accordion・listbox・combobox・toolbar・tree・carousel・switch・3状態チェックボックス・meter。
  - キーボード操作などを担う補助スクリプト `wabi-apg.js` を同梱しています（`wabi-css/js/apg`）。`commandfor` や `closedby` に未対応のブラウザでは、モーダルとドロワーの開閉も補います。
- **国際化**：和欧間のアキ、約物詰め、縦書き・縦中横、RTL。
- **コンテンツ**：タイポグラフィ、リンク、ボタン、フォーム、日付入力、検索ボックス、表のバリエーション、コード、メディア。
- **コンポーネント**
  - カード、バナー、チップ、説明リスト、ナビゲーション、パンくず、目次、ページネーション、ステッパー。
  - サイトヘッダー・フッター、モーダル、ドロワー、ドロップダウン。
  - 進捗バー、`progress.progress-ring`、読了バー、ツールチップ（Popover API と CSS Anchor Positioning）。
- **ユーティリティ**：背景（紙の質感の `.bg-paper` / `.bg-washi` を含む）、和色トーン、文字色、枠線・角丸・影、余白、配置、表示、タイポグラフィ、読み込み表示。
- **SCSS ソース**も同梱しています（`wabi-css/scss`）。`@use ... with ()` で色などの設定値を変えてビルドできます。
- **AI・ツール向けの資料**
  - `llms.txt` と `llms-full.txt`：書き方のルールと全ドキュメントを、ドキュメントサイトから Markdown で配信します。
  - `wabi-manifest.json`（`wabi-css/manifest`）：全クラス・カスタムプロパティ・ARIA などの属性を、定義レイヤー付きで並べた一覧です。
  - クラスチェッカー（`scripts/ai/check-classes.mjs`）：HTML から、Wabi に存在しないクラスを見つけます。リポジトリ内のツールで、npm パッケージには含まれません。
- **色の名前**：役割を表す標準名（`primary` / `info` / `success` / `warning` / `danger`）が正式な名前です。和色名（`ai` / `ruri` / `koke` / `kuchiba` / `akane`）は同じ色の別名として、修飾クラス・文字色・トーンで使えます。

[0.4.2]: https://github.com/shunito/wabi/releases/tag/v0.4.2
[0.4.1]: https://github.com/shunito/wabi/releases/tag/v0.4.1
[0.4.0]: https://github.com/shunito/wabi/releases/tag/v0.4.0
