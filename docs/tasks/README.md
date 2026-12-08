# 任务记录

任务首次进入实施时分配一个尚未使用的 `T-001` 形式编号。后续改动、复测、合并和装机沿用该编号。短任务用一份 JSON。涉及多轮验收或会影响后续实现的任务加一份同编号的 Markdown。项目级决定写入 [决策记录](../decisions.md)。

每轮有实际修改时，按[任务收尾规则](../task-workflow.md#任务收尾)更新记录。命令只需传入发生变化的字段。下面以已登记的 T-001 为例。

```sh
node scripts/project-memory.mjs record T-001 <<'JSON'
{
  "status": "review",
  "verification": "构建与四语浏览器验证通过，首次部署待验证",
  "next": "取得合入批准后验证 GitHub Pages"
}
JSON
```

新增任务同时填写 `title`、`summary`、`status`、`verification` 和 `next`。状态可用 `active`（进行中）、`blocked`（受阻）、`preview`（本地已验）、`review`（待合入）、`closing`（待收尾）、`done`（已完成）。`verification` 写实际改动与验证摘要，`next` 写下一步或剩余缺口。记录通过时写实际验证的环境、结论和证据。结果详情放在 `detail` 指向的同编号 Markdown，或 `reference` 指向的 HTTPS PR 或报告。用 `decisions` 引用已登记的决定编号。

脚本为新任务记录当前 Git 基线 `baseline`，每次记录使用上海时区日期 `updated`。导入历史结果可提供日期和对应的基线。验证针对不同 SHA 时将实际 SHA 写在验证记录里。命令同时更新任务文件和 [进度表](../progress.md)。

```sh
node scripts/project-memory.mjs render
node scripts/project-memory.mjs check
```

合并分支后如任务表冲突，可在保留任务文件和进度页手写段落后用 `render` 重建。GitHub Actions 核对索引和相对链接，并将当前任务表写入运行摘要。会话中的确认和实际验收由执行者先写入任务或决策文件，脚本基于这些事实整理索引。Git 保留每次记录更新的历史。

## Codex 任务记录检查

LexiCue 的 [Hook 配置](../../.codex/hooks.json)需要 Git 和 Node.js。首次使用时，在信任的 LexiCue 项目中打开 Codex 的 **Review hooks**（或 **Settings → Hooks**、CLI 的 `/hooks`），审核并信任 `UserPromptSubmit` 和 `Stop`。[Codex Hook 指南](https://learn.chatgpt.com/docs/hooks#review-and-trust-hooks)

- 开工时读取任务状态和下一步，提示进行中、待合入、待收尾等未完成项，以及需要核对归属的未提交改动。同一会话里重复提示只在内容变化时重新显示。
- 收尾时比较本轮开始和结束的项目文件，包括本轮已提交的改动。发现漏记时，Codex 会续做一次，按原任务编号补充实际改动和验证，再生成进度索引。补记后仍待处理的事项会显示提示。
- 本轮将任务填为「已完成」时，检查本轮任务记录和适用改动的提交情况。实际验收和改动的任务归属由执行者按记录核对。
- 临时快照保存在每个工作树的 `.codex-task-record/`，由 Git 忽略。检查范围是本轮的 Git 可见改动。同一工作树并行写入时，比较范围包含两边的改动。

从仓库根目录运行 `node --test .codex/check-task-record.test.mjs` 可在隔离 Git 仓库验证两项 Hook。
