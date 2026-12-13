---
description: セッションの成果を要約し、内省（KPT）とメトリクス記録を行うセッション終了儀式
subagent: false
---

# /session-end — セッション終了ワークフロー

本ワークフローは、セッションの成果を定量・定性的に振り返り、人間が AI
をより効果的に管理するための気づきを蓄積するプロセスを定義します。

---

## 1. 成果確認フェーズ

**開始条件**:
POから「次のフェーズに進めて」または同等の明示的な指示があるまで、このフェーズの内容を先読み・実行してはならない。

### 1-0. 用語の同期

- **ロール**: 進行役（例：`[scrum-master.md](/.opencode/agents/scrum-master.md)`）
- **実行スキル**:
  `[assess-context](/.opencode/skills/bundles/management-bundle/assess-context/SKILL.md)`
- **入力（前提）**: 用語集（`assess-context` の読み取り規則に従う。management.md 必須 / product.md 任意）
- **内容**: セッション終了時に用語集（管理概念・プロジェクト固有の用語）を読み、共有言語として PO
  に確認します。※ 開始時（assess-context）で確立した共有言語を、終了時の振り返り前に再確認し、
  用語解釈の齟齬を残さないために設置している。

**停止指示**: 次のステップの内容を先読みして実行してはならない。PO の次の指示を待て。

<!-- SSoT: 停止前に .session/task.md を更新すること -->
<!-- STOP -->

---

### 1-1. 実績effortの記録

- **ロール**: 進行役（例：`[scrum-master.md](/.opencode/agents/scrum-master.md)`）
- **実行スキル**:
  `[record-work-package-effort](/.opencode/skills/bundles/management-bundle/record-work-package-effort/SKILL.md)`
- **内容**: セッションの実績effort（意思決定の数）と乖離理由をGitHub Issueに記録します。

**停止指示**: 次のステップの内容を先読みして実行してはならない。PO の次の指示を待て。

<!-- SSoT: 停止前に .session/task.md を更新すること -->
<!-- STOP -->

---

## 2. 内省（リフレクション）フェーズ

**開始条件**:
POから「次のフェーズに進めて」または同等の明示的な指示があるまで、このフェーズの内容を先読み・実行してはならない。

### 2-1. 共進化 KPT

- **ロール**: 進行役（例：`[scrum-master.md](/.opencode/agents/scrum-master.md)`）
- **実行スキル**:
  `[record-work-package-kpt](/.opencode/skills/bundles/management-bundle/record-work-package-kpt/SKILL.md)`
- **成果物**: 「Session Reflection (KPT)」報告
- **重要**: AI から人間への建設的なフィードバックを真摯に受け止め、次回の協働品質向上に繋げます。

**停止指示**: 次のステップの内容を先読みして実行してはならない。PO の次の指示を待て。

<!-- SSoT: 停止前に .session/task.md を更新すること -->
<!-- STOP -->

---

## 3. 計測と記録フェーズ

**開始条件**:
POから「次のフェーズに進めて」または同等の明示的な指示があるまで、このフェーズの内容を先読み・実行してはならない。

### 3-1. 協働メトリクスの記録

- **ロール**: 進行役（例：`[scrum-master.md](/.opencode/agents/scrum-master.md)`）
- **実行スキル**:
  `[record-work-package-metrics](/.opencode/skills/bundles/management-bundle/record-work-package-metrics/SKILL.md)`
- **成果物**: GitHub Issueへのセッションメトリクス記録

**停止指示**: 次のステップの内容を先読みして実行してはならない。PO の次の指示を待て。

<!-- SSoT: 停止前に .session/task.md を更新すること -->
<!-- STOP -->

---

## 4. 完了フェーズ

**開始条件**:
POから「次のフェーズに進めて」または同等の明示的な指示があるまで、このフェーズの内容を先読み・実行してはならない。

### 4-1. WP完了

- **ロール**: 進行役（例：`[scrum-master.md](/.opencode/agents/scrum-master.md)`）
- **実行スキル**:
  `[complete-work-package](/.opencode/skills/bundles/management-bundle/complete-work-package/SKILL.md)`
- **内容**: WPをDone状態に遷移し、兄弟WPが全完了している場合は親PBIも完了します。

### 4-2. セッションアーティファクトのクリーンアップ

- **ロール**: 進行役（例：`[scrum-master.md](/.opencode/agents/scrum-master.md)`）
- **実行内容**:
  - `.session/` ディレクトリが存在するか確認する（例: `ls .session/` または `test -d .session/`）。
  - 存在する場合:
    1. `deno eval "Deno.removeSync('.session', {recursive: true})"` で `.session/`
       を完全削除（クロスプラットフォーム）。
    2. `mkdir -p .session/` で空のディレクトリを再作成。
  - 存在しない場合: 何もせずスキップ（エラーにはしない）。

<!-- SSoT: 停止前に .session/task.md を更新すること -->
<!-- STOP -->

---

## 遵守事項

- ワークフロー内の STOP マーカーと停止指示は Opencode の機能ではなく AI への指示表記である。到達点で必ず報告し、PO の明示的な指示があるまで次のフェーズを先読みしない。
- 手順の単一の正は本ファイルである。コマンドは呼び出し側の手順（実行順序・状態遷移）のみを表現し、各実行スキルの内部操作（手順・コマンド・JSON形式）には踏み込まない。
- 並行実行を要する個所では該当スキル側がサブエージェントの作成・実行を明示的に行う。コマンド自身はサブエージェントを起動せず、本ファイルの手順進行に専念する。
- **SSoT更新規律**: STOPゲート到達時は、報告・停止する前に必ず `.session/task.md`
  を最新の状態に更新すること。更新なき停止は規律違反とする。各STOP直前のマーカー行は想起用であり、正は本条である。ただしクリーンアップPhase後の最終ゲートは例外とする（`.session/` を削除済みで、成果はGitHubへ記録済み）。
