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
