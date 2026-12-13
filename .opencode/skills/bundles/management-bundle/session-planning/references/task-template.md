# Task Tracking: [Task Name]

[Task description or summary]

<!--
注意: このブロックはテンプレート定義専用です。task.md を作成する際は、この HTML コメントブロック（"<!--" から "-->" まで）全体を必ず削除してください。

GUARD:REQUIRED_H2

- 📊 セッションメトリクス & 予実管理
- 📋 実行タスク一覧

GUARD:REQUIRED_H3

- Phase 1
- Phase 2
- Phase 3
- Phase 4

GUARD:REQUIRED_METRICS

- 計画前見積 (initial)
- 計画後見積 (planned)
- 完了時実績 (actual)

GUARD:REQUIRED_TASKS

- Phase 1: 準備（環境隔離・ブランチ準備）
  - develop-environment-setup
  - initialize-branch
- Phase 2: Foreach (AC[].count) ACベースの開発
  - ac-checkpoint-implementation
  - hybrid-triage-commit
- Phase 3: コードレビューと品質検証
  - sub-agent:cross-role-review
  - レビュー指摘対応
  - refactoring-loop
  - quality-verification
  - hybrid-triage-commit
- Phase 4: 公開（push・PR作成・マージ）
  - git push
  - create-pull-request
  - merge-branch

GUARD:PHASE_HOOKS

- Phase 1: after=validate-task
- Phase 2: before-step=phase-gate
- Phase 3: before-step=phase-gate

GUARD:NOTE この GUARD ブロックはテンプレートの不変契約を宣言します。
以下のルールを遵守してください：

- GUARD で宣言された H2/H3 の見出し文言は削除・リネームしないでください
- GUARD で宣言されたメトリクスフィールド名は削除・リネームしないでください（`計画前見積 (initial)` /
  `計画後見積 (planned)` / `完了時実績 (actual)`）
- GUARD:REQUIRED_TASKS で宣言された Phase 名は変更しないでください
- GUARD:REQUIRED_TASKS で宣言された必須タスクキーワードは削除しないでください
- 新しいセクションの追加や内容の拡張は自由です
- Foreach (AC[].count) が付いた Phase は、計画ファイルの AC 数だけ各キーワードを展開してください
- GUARD ブロック自体を変更する場合は、検証ロジックとの整合をとってください -->

---

## 📊 セッションメトリクス & 予実管理

```markdown
### ⏳ 見積もりと実績

> **適用開始**: 本欄は新単位表記のみを受理する（適用開始: **Sprint 34**）。 Sprint 33 以前の
> `task.md` は当時の記録であり、遡及して読み替えない。

- **計画前見積 (initial)**: [N] 件
- **計画後見積 (planned)**: [N] 件
- **完了時実績 (actual)**: 0

### 💬 介入履歴

| # | フェーズ       | 種別 | 内容 |
| - | -------------- | ---- | ---- |
| 1 | 計画立案〜承認 | -    | -    |
| 2 | 実装           | -    | -    |

#### 傾向分析

- **全体**: 介入 N 回（計画:N, 実装:N）
- **主な課題**: -
- **改善アクション**: -

### ✅ セッション成果

-
```

---

## 🔖 読了ゲート方針（phase-gate）

`phase-gate` は `SKILL.md` の参照リンクを `<workspace>/.session/.read-log.json`
と照合し、未読があればフェーズ進行を止める。本節はその方針と、ゲートを実行できない環境での正式な代替手順・記録形式を定める。

### 方針

| 状況                                         | 挙動                     | 対応                                                    |
| -------------------------------------------- | ------------------------ | ------------------------------------------------------- |
| 全参照を読了済み                             | exit 0（pass）           | そのまま進行する                                        |
| 未読あり（既定）                             | exit 1（fail-closed）    | 参照を読み、`--record` で記録して再実行する             |
| 未読あり＋`--allow-unrecorded`               | exit 0（warn 通過）      | 下記「代替記録」を必ず残す                              |
| 読了ログを書き込めない                       | exit 2（ゲート実行不能） | 原因を解消するか、`--allow-unrecorded` で代替記録を残す |
| 読了ログを書き込めない＋`--allow-unrecorded` | exit 0（warn 通過）      | 下記「代替記録」を必ず残す                              |

- **記録コマンド**:
  `deno run -A <harness>/core/shared/workflow/phase-gate.ts --step <skill> --record`
- **読了ログの置場**: `<workspace>/.session/.read-log.json`。`<workspace>` は
  `HARNESS_WORKSPACE_ROOT` → **CWD が属する git リポジトリルート** → CWD（警告付き）の順で解決する。
  `.harnessrc` の所在ディレクトリは使わない（`.github/schemas/` 等をワークスペースと誤認し、
  セッション終了時のクリーンアップ対象から外れるため）。**実行はリポジトリルートで行うこと。**
- **キー**: 解決済みスキルディレクトリ名（`global-` 接頭辞の有無は実体で決まる）
- **破損ログ**: 検出時は `<logPath>.bak` へ退避してから記録し直す（他スキルの記録は保全される）
- **同時実行**: ロックファイルで直列化する（1セッション1WPが原則）
- `--record` は自己申告である。実際に読まずに記録することは規律違反とする。
- `GUARD:PHASE_HOOKS` の `phase-gate`
  は「実行可能な環境では必須」。実行不能な環境では本節の代替手順に従う
  （黙って飛ばすのではなく、代替記録を残すことで規律を可視化する）。

### 代替記録（`--allow-unrecorded` または実行不能時）

| スキル       | 参照ファイル（絶対パス）    | 実行不能理由            | 記録日時                  |
| ------------ | --------------------------- | ----------------------- | ------------------------- |
| <skill-name> | </abs/path/to/reference.md> | Deno 不在 / 書込不可 等 | YYYY-MM-DDTHH:MM:SS+09:00 |

---

## 📋 実行タスク一覧

### Phase 1: 準備（環境隔離・ブランチ準備）

- [ ] **[skill:develop-environment-setup]**（サンドボックス構築）
  - [ ] 必要なツールチェーンや実行環境が正しく構成されているか確認。
- [ ] **[skill:initialize-branch]**（作業ブランチ作成）
  - [ ] 作業ブランチの作成と、ブランチ作成目的をPOに説明。

### Phase 2: Foreach (AC[].count) ACベースの開発

ACごとに「実装→WIP保存→**停止・報告**」を1セットとして逐次実行する：

<!--
停止・報告ルール: 各AC完了時に必ず停止し、POへ以下を報告して次の指示を待つ。
- 報告内容: ①何が実装できたか ②テスト結果 ③次のACの予定
- POの指示を待たずに次ACへ進んではならない。
-->

- [ ] **[skill:ac-checkpoint-implementation] (AC-1)**: [AC-1の内容]
- [ ] **[skill:hybrid-triage-commit] (wip)**: AC-1完了をWIP保存
- [ ] **[停止・報告]**: AC-1の成果・テスト結果・次AC予定をPOに報告し、指示を待つ
- [ ] **[skill:ac-checkpoint-implementation] (AC-2)**: [AC-2の内容]
- [ ] **[skill:hybrid-triage-commit] (wip)**: AC-2完了をWIP保存
- [ ] **[停止・報告]**: AC-2の成果・テスト結果・次AC予定をPOに報告し、指示を待つ
- [ ] ...（以降、AC数に応じて展開）

### Phase 3: コードレビューと品質検証

- [ ] **[sub-agent:cross-role-review]**: サブエージェントによるコードレビュー
  - [ ] `git diff origin/<base>` を取得し、4ロール（Architect / Developer / Tester / Refactor）の
        Task tool サブエージェントを**独立並列起動**する
  - [ ] 各エージェントは自ロールのルールファイル（`.opencode/agents/*.md`）を読み、コード差分をレビュー
  - [ ] 同一論点への複数指摘を**決定単位へ集約**し、`D-n` で採番する
  - [ ] 各決定に `severity`（Critical / Medium / Minor）を**属性**として付す
  - [ ] 提示順は severity ではなく、**Critical** を決定一覧の先頭に置く（見落とし防止）
  - [ ] 決定一覧を1応答で提示し、PO の判断が分かれる決定のみ1件ずつ確認する（詳細は SKILL.md Step
        6）
  - [ ] 確定した決定は計画ファイルの決定一覧へ**継続採番**して追記する（欠番・重複を許さない）
- [ ] **[レビュー指摘対応]**: レビュー指摘の修正（POが選択した決定を実装）
- [ ] **[skill:refactoring-loop]**: コード内部構造の改善（挙動不変）
- [ ] **[skill:quality-verification]**: `deno task qa` 完全版品質検証
- [ ] **[skill:hybrid-triage-commit] (triage)**: WIPコミットの解体とアトミックコミット再構築

### Phase 4: 公開（push・PR作成・マージ）

- [ ] **git push**: アトミックコミットをリモートへ反映
- [ ] **[skill:create-pull-request]**: Conventional Commits形式のPR作成
- [ ] **[skill:merge-branch]**: PO承認後のマージとクリーンアップ
