---
name: chrome-mcp-ui-audit
description: Use when running a UI/QA audit of a web app through Chrome DevTools MCP — verifying screens for errors, layout breakage, term consistency, accessibility, console/network failures, and producing an HTML+SVG audit report.
---

# Chrome MCP UI 監査

## Overview

Chrome DevTools MCP で Web アプリを**ユーザーと同じUI操作**で巡回し、全チェックIDに証拠つきで PASS/FAIL を付け、HTML+SVG レポートを出力する技術。

**中核原則**: 検証は「PASSを確認する儀式」ではなく**「FAILを探す作業」**。エージェント/サブエージェントの完了報告は主張であり事実ではない（独立検証で裏を取る）。

監査指示書がある場合はそれを逐語的に従う。本スキルは「指示書をどうChrome MCPで実行するか」の手順とMCP固有の落とし穴を提供する。

## When to Use

- Web アプリの UI 全面監査・QA 巡回を依頼されたとき
- Chrome DevTools MCP で本番画面のエラー・崩れ・用語不整合・a11y・console/network を実証的に調べるとき
- 監査レポート（HTML + severity chart / heatmap / flow map の SVG）を出力するとき

## 🚨 絶対制約（公開Webアプリ監査の既定）

| 制約 | 内容 |
|------|------|
| URL直接入力禁止 | `navigate_page` での直URL遷移は原則禁止。**ナビ/メニューをクリックして遷移**。例外: リダイレクト検証・存在しないURL検証・管理画面アクセス |
| 削除実行禁止 | confirm ダイアログ表示までは可、**最終確定ボタンは押さない** |
| 公開操作禁止 | 公開トグルの confirm 表示まで→**キャンセル**。テスト資産は非公開のまま放置 |
| 従量課金予算 | 課金性消費（生成・API等）は**事前合意の上限内**。開始状態をスクショ |
| 管理画面書込禁止 | 管理画面で保存/対処/付与/追加/削除を押さない（閲覧とバリデーション表示確認まで） |
| 通報等の実送信 | 1件のみ・説明文先頭に `[QA-TEST]` 等の識別ラベル |
| テスト資産 | タイトルに `[QA]` を含める・削除しない・非公開のまま |

## 環境セットアップ

**ビューポート切替**（`mcp__chrome-devtools__emulate`）:
- モバイル主: `"390x844x2,mobile,touch"`（deviceScaleFactor=2, mobile=true, touch=true）
- デスクトップ副（RSP系のみ）: `"1440x1000x1"`

各チェックはモバイルで実施。RSP系のみ両ビューポート。

ログインが必要なら、**リモートデバッグ + ログイン済みプロファイルのコピー方式**を使う（実プロファイルを一時ディレクトリにコピーして `--user-data-dir` に渡す。実プロファイルを直接指定しない）。

## 作業フロー

1. **準備**: ログイン確認 → 開始状態スクショ → ビューポート 390×844
2. **本体**: 監査指示書のセクション順に実施（課金消費系は予算管理）
3. **横断**: レスポンシブ回帰(RSP) → アクセシビリティ(A11Y) → console/network集計(CON) → 用語(TERM)
4. **終了**: 最終状態スクショ → レポート生成 → テスト資産後始末（非公開放置）

各画面の基本手順: `take_snapshot`（a11yツリー取得）→ uid でUI操作 → 画面から問題把握 → コードで原因確認 → スクショ採取。

## 🪤 Chrome DevTools MCP の落とし穴（最重要）

実作業で踏んだMCP固有の挙動。**公式ドキュメントに明記されていない**:

| ツール | 誤 | 正 |
|--------|-----|-----|
| `evaluate_script` | `expression: "..."` | **`function: "() => { ... }"`** |
| `press_key` | `Return` | **`Enter`** |
| `take_screenshot` | `filename:` | **`filePath:`** |
| クリック対象 | CSSセレクタ | **`uid`（`take_snapshot` の `uid=X_Y`）** |

**モーダル/パネルの罠**:
- モーダル・設定パネル・追加メニューが**開いている間はナビリンクの click が効かない**（遷移しない）。先に閉じる。
- `press_key` の `Escape` は**フォーカス依存で効かないことがある**。閉じたか必ず `take_snapshot` で確認。代替: `evaluate_script` で `document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',keyCode:27,bubbles:true}))`。
- 「Escapeで閉じた直後に同じボタンを再クリック」すると**再オープン**して「閉じない」と誤判定する。閉じた状態を確認してから次へ。

**console/network**:
- 各画面に入るたび console を確認（`list_console_messages`）。エラー1件でその画面の CON系は FAIL。
- `list_network_requests` で 4xx/5xx・同一URLの**重複リクエスト**を集計（同一画像URLが多数回 → キャッシュ不使用 = Medium）。

## 検査テクニック

再利用JS関数は **`audit-snippets.js`** にある（`evaluate_script` の `function` にコピペして使う）:

- **コントラスト**: `getComputedStyle` + WCAG相対輝度。透明背景(`rgba(0,0,0,0)`)は**親要素を辿って実背景を取得**。本文系で 4.5:1 未満は Low〜Medium。
- **accessible name**: 全 `button`/`a[href]` を走査し name 欠落を検出。
- **Tabオーダー**: キーボードのみ操作。ヘッダーの戻る/メニューがTab順から漏れていないか。
- **旧用語検出**: `TreeWalker` でテキストノード走査。**`<script>` 親要素は除外**（除外しないと SSR ペイロード(例: Next.js の `__next_f`)内の meta description が誤検出される。逆に meta description 内の旧用語は別途 SEO 観点で報告）。検出対象の旧用語リストは**プロジェクト固有の用語に置換して使う**。
- **不正URL**: 全 `a[href]` から `/undefined` `/null` 等を含むものを検出。

## Finding 管理

- **1チェック=1判定**。複数事象を1 FAIL にまとめない。事象ごとに `F-001`〜 採番。
- FAIL には: 再現手順（番号付き・最小化）/ 期待 / 実際 / スクショ / console・network 証跡 / 再現率（2/2 等）/ 修正提案1行。
- 重大度: Critical(主要フロー不能・データ損失・権限突破) / High(誤動作・外国語混入・モーダル閉じない) / Medium(表示崩れ・用語新旧混在・状態取りこぼし) / Low(美観・フォーカスリング欠け)。

## レポート生成

**HTML**（`ui-audit-report-YYYYMMDD.html`・自己完結・CSSインライン）構成順:
1. エグゼクティブサマリー（総数/PASS/FAIL/BLOCKED/SKIP・Critical/High件数・消費リソース）
2. severity別 Finding 一覧
3. **全チェックID合否マトリクス**（全ID 1行ずつ・省略禁止）
4. 画面別所見（良い点も1つ以上）
5. ユーザビリティ提案（最大10件・優先度付き）
6. 監査メタ（日時/環境/SKIP・BLOCKED理由）

**SVG 3点**（`<text>` で検索可能に・アウトライン化しない）:
- `audit-severity-chart.svg`: severity分布（ドーナツ/棒）
- `audit-heatmap.svg`: 画面×観点（崩れ/機能/用語/a11y/console）合否（緑=PASS/赤=FAIL/灰=SKIP）
- `audit-flow-map.svg`: 主要フロー図に問題発生地点を赤マーカー注記

**末尾の最終判定行**: 「出荷可(Critical/High=0)」「条件付き出荷可(Highのみ・回避策あり)」「出荷不可(Criticalあり)」のいずれか。

## 検証規律（手抜き防止）

- 「全/すべて/統一」条件は**実ファイルシステム/実DOMから対象を網羅取得**してから各々確認。計画のリストを信じない。
- **否定検索を必ず実行**（例: 用語統一検証は残存を `grep`/`TreeWalker` で能動的に探す）。
- 未記載のチェックIDが1つでもあれば監査は不合格。SKIP は予算切れ/対象不存在のみ・理由必須。

## よくある失敗

| 失敗 | 対策 |
|------|------|
| `evaluate_script` が `expression` で動かない | `function: "() => {...}"` を使う |
| ナビ click で遷移しない | 開いているモーダル/パネルを先に閉じる |
| Escapeで閉じたのに「閉じない」と誤判定 | `take_snapshot` で確認・再クリックで再オープンしない |
| meta description の旧用語を見落とす/誤検出 | TreeWalkerで`<script>`除外＋SEO観点で別途確認 |
| 完了報告を事実と思い込む | 独立検証でFAIL証拠を探す |
