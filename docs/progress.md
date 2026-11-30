# LexiCue 项目进度

项目范围见 [项目意图](intent.md)，影响后续工作的决定见 [决策记录](decisions.md)。

<!-- BEGIN PROJECT TASKS -->

## 任务索引

| 任务 | 状态 | 更新日期 | 验证 | 下一步 |
| --- | --- | --- | --- | --- |
| [T-002 新版官网与在线体验预览](tasks/T-002-site-preview.md) | 待合入 | 2026-11-30 | 48 页构建、2761 项内容与类型检查，以及桌面和手机浏览器验收通过 [证据](https://github.com/skylar-deepmind/LexiCue/pull/43) | 获批合入网站更新 PR 后核验原网址的 GitHub Pages 部署 |
| [T-001 官网目录与 GitHub Pages 迁移](tasks/T-001.json) | 待合入 | 2026-11-29 | 本地四语页面、在线体验与 PR 构建通过。切换 Pages 来源后现有入口返回 200 [证据](https://github.com/skylar-deepmind/LexiCue/pull/41) | 获批合入 PR #41 后核验首次 Actions 部署 |
| [T-003 仓库项目记忆与文档整理](tasks/T-003.json) | 待合入 | 2026-11-29 | 干净检出验证 42 份文档链接、任务记录与失败拦截。GitHub Project memory 检查通过（运行 46280520664） [证据](https://github.com/skylar-deepmind/LexiCue/pull/41) | 取得 PR #41 合入批准后复核 main 上的同一套记录 |

<!-- END PROJECT TASKS -->

## 已有应用基线

- 仓库交接基线为 `e1ca7d18`，日常设备的已知安装记录仍按具体回执核对。2026-11-27 的 Mac 和 iPhone 回执对应 `2898e94d`。当时 Android 按确认跳过，补装状态待核。
- 上次交接的应用测试、安装记录、公开发行和 TestFlight 状态均保留在 [2026-11-28 交接归档](archive/2026-11-28-handoff.md)。复跑入口见 [开发检查](development/testing.md)。

## 更新方式

使用 [任务记录命令](tasks/README.md) 更新上方索引。将实现细节与验证证据保存在对应任务文件、PR 或运行报告。
