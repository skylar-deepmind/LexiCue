# LexiCue 项目进度

项目范围见 [项目意图](intent.md)，影响后续工作的决定见 [决策记录](decisions.md)。

<!-- BEGIN PROJECT TASKS -->

## 任务索引

| 任务 | 状态 | 更新日期 | 验证 | 下一步 |
| --- | --- | --- | --- | --- |
| [T-005 Windows 与 Android 最新版适配](tasks/T-005-windows-android-link-import.md) | 待收尾 | 2026-12-09 | OnePlus 日常版真实 YouTube 字幕导入、保存和冷启动后打开通过；Windows 正式 EXE 隔离安装与启动通过。Windows 与 Android 0.4.7 公开发布，两个下载链接通过核验。 [证据](https://github.com/skylar-deepmind/LexiCue/releases/tag/v0.4.7) | 合入四语 README 和官网下载链接，并验证 GitHub Pages 部署。 |
| [T-006 整理日常开发流程与任务收尾](tasks/T-006.json) | 已完成 | 2026-12-08 | PR #50 已合入 0c430c4f，本地 main 已同步。主分支 CI 和项目记忆检查通过。流程改动不涉及应用构建输入，Mac 签名和可执行文件已对照验收回执复核，沿用已验收设备构建。 [证据](https://github.com/skylar-deepmind/LexiCue/pull/50) | 后续应用调整按仓库的任务工作方式接续；OnePlus 补装和复测继续记在 T-005。 |
| [T-007 建立 LexiCue 功能验收表](tasks/T-007.json) | 已完成 | 2026-12-08 | PR #52 已合入 2b07602e，本地 main 已同步。验收表十个场景和三个文档入口已复核，验收 PR 的 119 项选测和合入后的项目记忆检查均通过。 [证据](https://github.com/skylar-deepmind/LexiCue/pull/52) | 下一轮应用改动按验收表选场景并回填实际结果。Codex 收尾 Hook 作为后续独立任务。 |
| [T-008 增加 Codex 开工与任务收尾检查](tasks/T-008.json) | 已完成 | 2026-12-08 | PR #55 已合入 c9b62de6，主分支项目记忆检查通过。Codex 确认两项 Hook 已信任，新开的只读会话实际收到 T-005 开工提醒并完成 Stop 检查，工作区和暂存区干净。 [证据](https://github.com/skylar-deepmind/LexiCue/pull/54) | 后续 LexiCue 会话按开工与收尾提示记录任务，并用功能验收表选择检查。 |
| [T-001 官网目录与 GitHub Pages 迁移](tasks/T-001.json) | 已完成 | 2026-11-30 | PR #41 合入 213ad1f0。Pages 从 sites/dist 部署成功，线上抽查 7 份文件与工件相同，公开在线体验可打开样例 [证据](https://github.com/skylar-deepmind/LexiCue/actions/runs/46281463100) | 后续官网改动沿用同一发布流程 |
| [T-002 新版官网与在线体验上线](tasks/T-002-site-preview.md) | 已完成 | 2026-11-30 | PR #43 合入 e04ec770。Pages 成功部署，线上 9 份响应与工件一致，首页、下载、在线体验和指南均已复测 [证据](https://github.com/skylar-deepmind/LexiCue/actions/runs/46329185596) | 后续官网更新沿用 sites 构建和公开网址验收 |
| [T-003 仓库项目记忆与文档整理](tasks/T-003.json) | 已完成 | 2026-11-30 | PR #41 合入 213ad1f0。主分支 Project memory 检查通过，干净检出验证 42 份文档链接和任务更新 [证据](https://github.com/skylar-deepmind/LexiCue/actions/runs/46281463136) | 后续任务沿用项目记忆记录流程 |
| [T-004 四语 README 同步当前产品界面](tasks/T-004.json) | 已完成 | 2026-11-30 | PR #46 合入 93e26b83。GitHub main 的四份 README 和 24 张截图均与合入文件逐字节一致，项目记忆检查通过 [证据](https://github.com/skylar-deepmind/LexiCue/pull/46) | 后续版本按截图来源提交和各平台公开版本核对 README |

<!-- END PROJECT TASKS -->

## 已有应用基线

- 官网与文档交接基线为 `213ad1f0`，日常设备的已知安装记录仍按具体回执核对。2026-11-27 的 Mac 和 iPhone 回执对应 `2898e94d`。当时 Android 按确认跳过，补装状态待核。
- 上次交接的应用测试、安装记录、公开发行和 TestFlight 状态均保留在 [2026-11-28 交接归档](archive/2026-11-28-handoff.md)。复跑入口见 [开发检查](development/testing.md)。

## 更新方式

使用 [任务记录命令](tasks/README.md) 更新上方索引。将实现细节与验证证据保存在对应任务文件、PR 或运行报告。
