# セキュリティポリシー

## 対応バージョン

セキュリティ修正は最新のマイナーバージョンに対して行います。

| バージョン | 対応 |
| :--- | :--- |
| 0.4.x | 対応します |
| 0.4.0 より前 | 対応しません（公開していない内部バージョンです） |

## 脆弱性の報告

脆弱性を見つけた場合は、公開の Issue には書かず、GitHub の非公開の報告機能を使ってください。リポジトリの **Security** タブ → **Report a vulnerability** から送れます。

報告には、次の内容を含めてもらえると助かります。

- 影響を受けるファイルやクラス、バージョン
- 再現手順（最小の HTML があると確認が早くなります）
- 想定される影響

受け取りの連絡は 7 日以内を目安に返します。修正の見込みや公開の時期は、その後のやり取りでお知らせします。

## 対象になるもの

Wabi CSS は CSS と、任意で読み込む補助スクリプト（`dist/js/wabi-apg.js`、`dist/js/minimal-theme-switcher.js`）で構成されます。次のような問題が対象です。

- 補助スクリプトが原因で起きる XSS などの問題
- 配布物（npm パッケージ）に意図しないファイルやコードが含まれている問題
- ビルドや公開の手順に関わる問題

利用側のサイトの HTML や設定に起因する問題は対象外です。

---

To report a vulnerability, please use GitHub's private vulnerability reporting (**Security** tab → **Report a vulnerability**) instead of opening a public issue.
