---
name: assess-goal-continuation
description: プロダクトゴールの継続性を評価する。9割は確認のみで終了し、1割でピボットを実行する。sprint-startワークフローから呼び出される。
tags:
  - trigger: assess-goal-continuation
  - trigger: review-goal
  - trigger: pivot-goal
  - trigger: goal-check
  - category: management
---

# assess-goal-continuation

現在のプロダクトゴールを確認し、継続するかピボットするかを評価する。
9割のケースでは確認のみで終了し、ピボットが実行されるのは例外的。

> **注意**: Visionの方針転換も起こりえるが、本スキルの現バージョンではProductGoalのみを対象とする。
> 将来のsprint-start Phase 0統合時にVision確認も含める予定。

## 制約

- 各Step間でユーザーの回答を待つこと（先読みして次に進まない）
- ピボットの実行はdry-runで内容確認 → ユーザー承認 → 本実行の順で行うこと
- ProductGoalが存在しない場合はエラーになる。先に `set-product-goal` で作成すること

## Quick-Start

```bash
# 確認フェーズ（現状取得）
echo '{"title":"Product Goal"}' | deno run -A .opencode/skills/bundles/management-bundle/assess-goal-continuation/scripts/assess_goal_continuation.ts --dry-run

# 更新フェーズ（ピボットdry-run）
echo '{"title":"Product Goal","pivot":{"description":"New goal","reason":"Changed direction","code":"42"}}' | deno run -A .opencode/skills/bundles/management-bundle/assess-goal-continuation/scripts/assess_goal_continuation.ts --dry-run
```

入力JSONの詳細は
[references/reference.md](/.opencode/skills/bundles/management-bundle/assess-goal-continuation/references/reference.md)
を参照。

## 詳細手順

### Step 1: 現在のProductGoalを取得（確認フェーズ）

現在のProductGoalを検索・取得し、内容をPOに提示する。

```bash
echo '{"title":"Product Goal"}' | deno run -A .opencode/skills/bundles/management-bundle/assess-goal-continuation/scripts/assess_goal_continuation.ts
```

出力にはProductGoalの内容と
`code`（Issue番号）、`nextVersion`（次に採番されるバージョン）が含まれる。 `code`
は後続のピボット実行で使用する。`nextVersion` は「履歴表の最大バージョン」と「Versionコメントの
`# Version: N` 最大値」の **大きい方+1** として算出した**提示値**であり、実行時に再確定される（Step
4 参照）。

<!-- STOP: POが内容を確認し、継続かピボットかを判断する -->

### Step 2: ピボットの場合、新しいゴールと理由をPOと合意（対話）

継続の場合はここで終了（9割のケース）。
ピボットの場合は、新しいゴールの記述と変更理由をPOと合意する。

- **問いかけ例**: 「ゴールをどのように変更しますか？その理由は？」
- 変更理由は履歴テーブルに記録されるため、将来の振り返りで参照できるよう具体的に

<!-- STOP: POが新しいゴールと理由を確定する -->

### Step 3: ピボットのdry-runで更新内容を確認（更新フェーズ）

Step 1の出力から取得した `code` を使用して、ピボットのdry-runを実行する（`title`
を変更したい場合のみ明示する。省略時は既定タイトルが使われるため、既存タイトルと異なると Issue
が改名される点に注意）。

```bash
echo '{"title":"Product Goal","pivot":{"description":"<新ゴール>","reason":"<変更理由>","code":"<Step1の出力code>"}}' | deno run -A .opencode/skills/bundles/management-bundle/assess-goal-continuation/scripts/assess_goal_continuation.ts --dry-run
```

Plan内容（Scope解決 + update + comment の3 Step）を確認する。

**`<next-version>` は実行時に確定するバージョンのプレースホルダ**である（dry-run は gh/git
を呼ばない 不変条件のため、既存コメントを読んで実値を算出しない）。実値は Step 4
の本実行時に確定して出力される。 入力検証（タイトル・説明・理由の必須チェック）は dry-run
でも本実行と同じものが行われる。

<!-- STOP: POがdry-run出力を承認する -->

### Step 4: ピボットを本実行

```bash
echo '{"title":"Product Goal","pivot":{"description":"<新ゴール>","reason":"<変更理由>","code":"<Step1の出力code>"}}' | deno run -A .opencode/skills/bundles/management-bundle/assess-goal-continuation/scripts/assess_goal_continuation.ts
```

## 入力JSON形式

入力JSONの詳細な形式と各フィールドの説明は
[references/reference.md](/.opencode/skills/bundles/management-bundle/assess-goal-continuation/references/reference.md)
を参照すること。
