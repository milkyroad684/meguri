# めぐり 実装 TODO

- [x] 足場（LICENSE / .gitignore / README / SPEC / HANDOFF / git init）
- [x] engine.js（純粋関数・UMD）※Codex委託
- [x] tests/verify.js（Node 組み込みのみ）※Codex委託
- [x] levels.js L01–L15 → verify 全緑 ※Codex委託
- [x] index.html / css/style.css / js/ui.js ※Codex委託
- [x] headless Edge でレベル選択・プレイ画面の表示確認
- [x] README 完成（スクリーンショット同梱）
- [x] 敵対的レビュー（Codex adversarial-review）→ 指摘4件+追加1件を修正
- [x] 最終コミット（GitHub への公開はユーザー確認後）

## レビュー

敵対的レビュー（Codex）で4件を検出し、すべて修正・再検証済み:

1. [high] 画面遷移で「ためしまわし」が全回復する抜け道 → セッション内レベル別状態（sessionState）で試行数と腕割当を保持。試行は実行開始時に消費し、退出で戻らない。
2. [med] 壊れた保存データ（例 `{"cleared":true}`）でクリア記録が例外 → 読み込み時に正規化、書き込み側も防御。
3. [med] verify.js の粗ステップ一次判定が解を取りこぼす → 一次判定を撤去し全機械を本番ステップで判定（全体0.5秒、解数変化なし）。
4. [med] 星の見た目(固定7px)と当たり判定(最小r=0.05)の乖離 → 当たり判定リングを実寸描画、極小の星には中心点+十字マーカー。

追加で発見・修正（レビュー後の目視点検）:

5. [med] 3回目失敗直後の1.3秒以内に「もどる」と、分解リセットが打ち切られ trials=0 のまま再入場して詰む → 再入場時に trials<=0 なら分解リセットを適用（js/ui.js getLevelSession）。

検証: `node tests/verify.js` 全15レベル OK（想定解クリア・解数1〜6/上限内・t=0ヒットなし）。headless Edge でレベル選択/プレイ画面の表示確認済み。実機ブラウザでの通しプレイは未実施（次の手動確認項目）。

## 残る手動確認（ユーザー向け）

- index.html をダブルクリックして L01〜L03 を実際にプレイ
- スマホ幅・ダークモードでの見た目
- GitHub への公開（リポジトリ作成・GitHub Pages）はユーザー確認後
