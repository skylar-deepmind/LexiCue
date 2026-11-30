# LexiCue 项目进度

项目范围见 [项目意图](intent.md)，影响后续工作的决定见 [决策记录](decisions.md)。

<!-- BEGIN PROJECT TASKS -->

## 任务索引

| 任务 | 状态 | 更新日期 | 验证 | 下一步 |
| --- | --- | --- | --- | --- |
| [T-001 官网目录与 GitHub Pages 迁移](tasks/T-001.json) | 已完成 | 2026-11-30 | PR #41 合入 213ad1f0。Pages 从 sites/dist 部署成功，线上抽查 7 份文件与工件相同，公开在线体验可打开样例 [证据](https://github.com/skylar-deepmind/LexiCue/actions/runs/46281463100) | 后续官网改动沿用同一发布流程 |
| [T-002 新版官网与在线体验上线](tasks/T-002-site-preview.md) | 已完成 | 2026-11-30 | PR #43 合入 e04ec770。Pages 成功部署，线上 9 份响应与工件一致，首页、下载、在线体验和指南均已复测 [证据](https://github.com/skylar-deepmind/LexiCue/actions/runs/46329185596) | 后续官网更新沿用 sites 构建和公开网址验收 |
| [T-003 仓库项目记忆与文档整理](tasks/T-003.json) | 已完成 | 2026-11-30 | PR #41 合入 213ad1f0。主分支 Project memory 检查通过，干净检出验证 42 份文档链接和任务更新 [证据](https://github.com/skylar-deepmind/LexiCue/actions/runs/46281463136) | 后续任务沿用项目记忆记录流程 |
| [T-004 四语 README 同步当前产品界面](tasks/T-004.json) | 已完成 | 2026-11-30 | PR #46 合入 93e26b83。GitHub main 的四份 README 和 24 张截图均与合入文件逐字节一致，项目记忆检查通过 [证据](https://github.com/skylar-deepmind/LexiCue/pull/46) | 后续版本按截图来源提交和各平台公开版本核对 README |
| [T-005 Windows 与 Android 最新版适配](tasks/T-005-windows-android-link-import.md) | 待合入 | 2026-11-30 | 上一轮 OnePlus 与 Parallels 真实链接导入通过。第三轮导入提示通过默认和 Midnight 主题、四语、前端 651 项与 macOS Rust YouTube 回归 20 项，尚未以新安装包复测。 [证据](https://github.com/skylar-deepmind/LexiCue/pull/49) | 评审 PR #49 的导入提示并取得将 codex/windows-android-link-import 合入 main 的明确批准。 |

<!-- END PROJECT TASKS -->

## 已有应用基线

- 官网与文档交接基线为 `213ad1f0`，日常设备的已知安装记录仍按具体回执核对。2026-11-27 的 Mac 和 iPhone 回执对应 `2898e94d`。当时 Android 按确认跳过，补装状态待核。
- 上次交接的应用测试、安装记录、公开发行和 TestFlight 状态均保留在 [2026-11-28 交接归档](archive/2026-11-28-handoff.md)。复跑入口见 [开发检查](development/testing.md)。

## 更新方式

使用 [任务记录命令](tasks/README.md) 更新上方索引。将实现细节与验证证据保存在对应任务文件、PR 或运行报告。
