---
name: start-work-package
description: 計画承認後のWPに対して計画後effort（意思決定の数）を再導出・記録し、着手準備を行う。
tags:
  - trigger: start-work-package
  - trigger: start-wp
  - trigger: begin-work-package
  - category: management
---

# start-work-package

計画承認後のWPに対して、計画後effort（`planned`）の再導出・記録と着手準備を行う。

## 事前条件

- WPがTodo状態（未着手）であること。
- 実装計画（`implementation_plan.md`）のPO承認が完了していること。

## 適用開始（単位の境界）

- 本スキルは**導入スプリント（本プロジェクトは Sprint 34）以降**に適用する。
- Sprint 33 以前の記録は旧単位であり、**遡及して再解釈しない**。比較する場合は単位差を明記する。
  単位の正は `.github/context/management.md` §4.2.1、読み方は
  [.opencode/guides/effort-metrics-guide.md](/.opencode/guides/effort-metrics-guide.md) §8。

## Quick-Start

1. **決定ログの記録**: 初回計画提案から計画承認までに発生したPOの**決定**を `D-1`, `D-2` …
   で採番し、発生源タグ
   （要求の曖昧さ／仕様の穴／規約・制約／外部環境）とともに記録する。進行承認（「次へ」「OK」等）は
   記録しない（[backlog-guidelines 2.2.1](/.opencode/guides/backlog-guidelines.md)
   の「意思決定の定義」）。

2. **単位の確認**: 見積りを算出する前に、[management.md §4.2.1](/.github/context/management.md)
   の数量定義と、[effort-metrics-guide §2〜§3](/.opencode/guides/effort-metrics-guide.md)
   の記法を引用し、次の9数量を確認してから見積りに進むこと。
   - 入力6: `initial` / `resolved` / `incurred` / `discovered` / `dismissed` / `resolved_impl`
   - 導出3: `remaining` / `planned` / `actual`（本スクリプトが扱うのは `remaining` / `planned`
     の2つ）

3. **`initial` の確認（凍結値の読み取り）**:
   対象WPの既存の計画前見積を確認する。`read-project-state` スキルを呼び出して該当WPを閲覧する。
   ```bash
   echo '<JSON>' | deno run -A .opencode/skills/bundles/management-bundle/read-project-state/scripts/read_project_state.ts
   # → 出力の projectItems[].fields["harness-effort-summary"] の initial_estimate が initial（WP選択時に凍結）
   ```
   入力JSONの組み立て方は
   [references/reference.md](/.opencode/skills/bundles/management-bundle/start-work-package/references/reference.md)
   を参照すること。`initial` は**書き換えない**。
   - **突合（必須）**: 入力 `effort.initial` は、この手順で読んだ `initial_estimate`
     と**一致させる**。 不一致のまま実行すると `planned` の根拠が silent
     にずれるため、一致しない場合は実行を中止し、 PO に確認する（過去に凍結済みの `initial`
     を書き換えない）。

4. **`remaining` / `planned` の再導出**:
   決定ログの内訳を数え、次の式で再導出する（`planned < initial` は正常。初期見積の過大を計画で
   是正した状態であり、手抜きではない）。
   ```
   remaining = initial − resolved + incurred + discovered − dismissed
   planned   = resolved + remaining
   ```
   - `incurred`（PO起点）と `discovered`（AI起点）は排他。同一論点の再決定は `reopened`
     を付して1件追加。
   - AIが既存仕様から一意に決められるものは決定に数えない（決定不要と判明した `initial` 項目は
     `dismissed`）。

5. **見積りの提示と了承**: 再導出した `planned` と内訳（1行サマリ）をPOに提示し、了承を得る。
   記法の正は [effort-metrics-guide §3.1](/.opencode/guides/effort-metrics-guide.md)。

6. **見積りの記録**: 見積りを記録する。事前に `--dry-run` でPlanを確認し、PO承認後に本実行すること。
   ```bash
   echo '<JSON>' | deno run -A .opencode/skills/bundles/management-bundle/start-work-package/scripts/estimate_planned_effort.ts --dry-run
   echo '<JSON>' | deno run -A .opencode/skills/bundles/management-bundle/start-work-package/scripts/estimate_planned_effort.ts
   ```
   - **推奨入力**: 内訳 `effort`（`initial` / `resolved` / 任意の `incurred` / `discovered` /
     `dismissed`）。 スクリプトが `remaining` / `planned` を再導出し、`planned_estimate`
     を記録する。
   - **後方互換入力**: `plannedEstimate` 単独指定も引き続き受け付ける（`planned` の直接指定）。
   - **出力**: 実行結果の `details` に内訳（`breakdown`）と1行サマリ（`summary`）が入る。
     これをそのままWP本文のエビデンス行へ転記する（内訳のフィールド化は #921 の別判断）。
   - ProjectV2 の `harness-effort-summary` には `planned_estimate` のみを書き込む。
   - 入力パラメータは
     [references/reference.md](/.opencode/skills/bundles/management-bundle/start-work-package/references/reference.md)
     を参照すること。

7. **着手の了承**: POに開始の了承を得る。

8. **着手の記録**: 着手を記録する。事前に `--dry-run` でPlanを確認し、PO承認後に本実行すること。
   ```bash
   echo '<JSON>' | deno run -A .opencode/skills/bundles/management-bundle/start-work-package/scripts/start_wp.ts --dry-run
   echo '<JSON>' | deno run -A .opencode/skills/bundles/management-bundle/start-work-package/scripts/start_wp.ts
   ```
   入力パラメータは
   [references/reference.md](/.opencode/skills/bundles/management-bundle/start-work-package/references/reference.md)
   を参照すること。

9. **親PBIの昇格判定**: 着手したWPが**最初のWP**（親PBI配下で最初の着手）かを確認する。
   - 該当WPを view して親PBIを特定し、親PBI配下の全WP（兄弟WP）を subIssues で列挙する。
     ```bash
     echo '{"entityType":"WorkPackage","operation":"find","params":{"itemId":<着手WP番号>}}' \
       | deno run -A .opencode/skills/bundles/management-bundle/read-project-state/scripts/read_project_state.ts
     # → output.parent で親PBI番号を確認
     echo '{"entityType":"ProductBacklogItem","operation":"find","params":{"itemId":<親PBI番号>}}' \
       | deno run -A .opencode/skills/bundles/management-bundle/read-project-state/scripts/read_project_state.ts
     # → output.children で兄弟WP一覧（number）を確認
     ```
   - 兄弟WP各々を view して `projectItems[].fields["Status"]` を確認し、1件でも `In Progress` または
     `Done` がある場合は、親PBIは既に昇格済みのため昇格しない。
   - 全兄弟WPが `Todo`（かつ今回のWPが最初の着手）の場合、親PBIを `InProgress` へ昇格する。事前に
     `--dry-run` でPlanを確認し、PO承認後に本実行すること。
     ```bash
     echo '<JSON>' | deno run -A .opencode/skills/bundles/management-bundle/start-work-package/scripts/start_pbi.ts --dry-run
     echo '<JSON>' | deno run -A .opencode/skills/bundles/management-bundle/start-work-package/scripts/start_pbi.ts
     ```
   - 注意: 親PBIへ直接着手して不整合を起こさないよう、親PBI昇格は本手順の判定に従うこと。

10. **結果報告**: `planned`・内訳・着手完了、および親PBI昇格の要否・実行結果をPOに報告する。
    セッション終了前には、内訳（1行サマリ）をWP本文のエビデンス行へ転記する（証跡消失防止）。
