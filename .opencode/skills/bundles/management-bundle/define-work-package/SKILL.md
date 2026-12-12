---
name: define-work-package
description: スプリントに確定したPBIをWPに分解し、未決事項マップの提示、WP作成・初期見積り・確定を行う。
tags:
  - trigger: define-work-package
  - trigger: define-wp
  - trigger: create-work-package
  - category: management
---

# define-work-package

PBIのタスク分解としてWPを作成し、初期見積りを記録する。入力形式と実行コマンドの詳細は
[references/reference.md](/.opencode/skills/bundles/management-bundle/define-work-package/references/reference.md)
を参照。WP本文の推奨構造（AC＋エビデンス）は
[references/body-structure.md](/.opencode/skills/bundles/management-bundle/define-work-package/references/body-structure.md)
を参照。

## 操作スクリプト

| 操作       | スクリプト                      | 用途                                    |
| ---------- | ------------------------------- | --------------------------------------- |
| WP作成     | `define_wp.ts`                  | 親PBIに紐付くWPを作成。AC項目も同時設定 |
| 初期見積り | `estimate_wp_initial_effort.ts` | WPに計画前effortを見積もる              |
| WPコミット | `commit_wp.ts`                  | WPをIdea→Todoに進行しスプリントへ確定   |

## 制約

- 各操作のJSON入力形式と必須フィールドは
  [references/reference.md](/.opencode/skills/bundles/management-bundle/define-work-package/references/reference.md)
  で確認すること。
- `--dry-run` でPlan内容を確認してから本実行に移ること。
- **Decision Deficit Map（未決事項マップ）提示（必須）**:
  PBIをWPへ分解する際は、WP作成前に親PBIの未決事項を「未決事項／分類／決める場所／想定意思決定コスト」等を列挙した5列マップ（列構成の正は
  [references/decision-deficit-map.md](/.opencode/skills/bundles/management-bundle/define-work-package/references/decision-deficit-map.md)）に整理し、POへ提示すること。マップ未提示のままWPを作成・見積りしないこと（提示されたマップは
  `initial`
  見積りの根拠となる）。書式・分類・ゼロ基準・記録方法の正は同リファレンス、提示手順のみ本スキルの
  Step 0 を参照。
- **WP分解時の前提確認（必須）**:
  PBIをWPへ分解する際は、AC（受入基準）の記述をレビュー計画の検証項目に整合させ、記録対象の具体物を明記すること（過去スプリントでAC-4の曖昧さが証跡集約の後付けを招いたため）。PBI本文に明記された命名・形式等の確定事項は鵜呑みにせず、該当箇所をPOへ事前確認すること。

## Quick-Start

### Step 0: Decision Deficit Map（未決事項マップ）の提示

WP作成に先立ち、親PBIの未決事項を
[references/decision-deficit-map.md](/.opencode/skills/bundles/management-bundle/define-work-package/references/decision-deficit-map.md)
の5列書式でマップ化し、セッション対話でPOへ提示する。

- 書式・分類4種（主体注記）・ゼロ基準（整数0/1）・`initial`
  導出規則・保存先（`.session/notes/`）とエビデンス転記ゲートの正は同リファレンスに従う。
- マップの要点は各WPのエビデンス行へ転記する（GitHubへの書込経路は新設しない）。

ユーザー承認後に Step 1 へ進む。

<!-- STOP -->

### Step 1: WP作成

[define_wp.ts の入力](/.opencode/skills/bundles/management-bundle/define-work-package/references/reference.md#define_wpts--wp作成)
を参考に、親PBIに紐付くWPを作成する。AC項目も同時に指定する。

```bash
echo '<JSON>' | deno run -A .opencode/skills/bundles/management-bundle/define-work-package/scripts/define_wp.ts --dry-run
```

ユーザー承認後に `--dry-run` を外して本実行。

<!-- STOP -->

### Step 2: 初期見積り

[estimate_wp_initial_effort.ts の入力](/.opencode/skills/bundles/management-bundle/define-work-package/references/reference.md#estimate_wp_initial_effortts--初期見積り)
を参考に、各WPに初期見積りを設定する。

```bash
echo '<JSON>' | deno run -A .opencode/skills/bundles/management-bundle/define-work-package/scripts/estimate_wp_initial_effort.ts --dry-run
```

ユーザー承認後に `--dry-run` を外して本実行。

<!-- STOP -->

### Step 3: WPコミット

各WPのステータスを Idea→Todo に進行し、スプリントに確定する。

[commit_wp.ts の入力](/.opencode/skills/bundles/management-bundle/define-work-package/references/reference.md#commit_wpts--wpコミット)
を参考に、各WPをコミットする。

```bash
echo '<JSON>' | deno run -A .opencode/skills/bundles/management-bundle/define-work-package/scripts/commit_wp.ts --dry-run
```

ユーザー承認後に `--dry-run` を外して本実行。
