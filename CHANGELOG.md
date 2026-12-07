# 変更履歴

Wabi CSS の主な変更を記録します。書式は [Keep a Changelog](https://keepachangelog.com/ja/1.1.0/) に、バージョン番号は [Semantic Versioning](https://semver.org/lang/ja/) に従います。1.0.0 より前は、マイナーバージョンでも見た目や挙動が変わることがあります。

## [0.4.0] - 2026-12-07

最初の公開版です。0.3.0 までは開発中の内部バージョンで、公開していません。

### 設計

- **CSS カスケードレイヤー**で、foundation → layout → a11y → i18n → contents → component → utilities の順に詳細度を管理します。
- **ランタイム依存ゼロ**です。`dist/wabi.min.css` の1ファイルで動きます（約 24 KB gzip）。
- **対応ブラウザは Baseline Widely Available** です。IE や古いブラウザ向けのハックは含みません。
- 余白や配置は**論理プロパティ**で指定しているので、RTL や縦書きにもそのまま対応します。

### 含まれるもの

- **デザイントークン**
  - OKLCH と `light-dark()` による和色パレット：墨・藍・瑠璃・苔・朽葉・茜。それぞれ subtle・border・text のトークンがあります。
  - サーフェス4段階とボーダー3段階、密度（`--density`）の切り替え。
  - Iconoir のアイコン。`mask-image` で描くので、`currentcolor` または `--icon-color` で色が付きます。
- **レイアウト**
  - 16分割グリッド、`.auto-grid`、Subgrid、コンテナクエリ（`.cq`）、`.content-grid`。
  - プリミティブ：`.stack` / `.cluster` / `.switcher`。
  - `figure.scroller` と `.scroller-fade`。
- **アクセシビリティ**
  - 統一した二重フォーカスリング、`.sr-only`、`.skip-link`、動きを減らす設定への対応。
  - WAI-ARIA APG パターンのスタイル：tabs・menu button・dialog・alert dialog・disclosure・accordion・listbox・combobox・toolbar・tree・carousel・switch・3状態チェックボックス・meter。
  - 参考実装として `public/js/wabi-apg.js` を同梱しています。
- **国際化**：和欧間のアキ、約物詰め、縦書き・縦中横、RTL。
- **コンテンツ**：タイポグラフィ、リンク、ボタン、フォーム、日付入力、検索ボックス、表のバリエーション、コード、メディア。
- **コンポーネント**
  - カード、バナー、チップ、説明リスト、ナビゲーション、パンくず、目次、ページネーション、ステッパー。
  - サイトヘッダー・フッター、モーダル、ドロワー、ドロップダウン。
  - 進捗バー、`progress.progress-ring`、読了バー、ツールチップ（Popover API と CSS Anchor Positioning）。
- **ユーティリティ**：背景（紙の質感の `.bg-paper` / `.bg-washi` を含む）、和色トーン、文字色、枠線・角丸・影、余白、配置、表示、タイポグラフィ、読み込み表示。
- **SCSS ソース**も同梱しています（`wabi-css/scss`）。`@use ... with ()` で色などの設定値を変えてビルドできます。

[0.4.0]: https://github.com/shunito/wabi/releases/tag/v0.4.0
