# LexiCue 功能验收表

从实际用户入口选直接受影响的场景，再检查共用数据、入口和返回后的状态。用同一份测试资料走通正常流程，并按改动选择取消、失败、重启或旧数据。预期以[产品意图](intent.md)、[现行决定](decisions.md)和对应功能说明为准。

## 核心学习流程

| 场景 | 预期结果 | 现有检查与专项 |
| --- | --- | --- |
| **本地导入与资料库** | 取消文件选择或关闭预览时，资料库不新增材料。确认后能打开刚保存的材料，正文、字幕时间轴和所选标签与预览一致。涉及重复提交时，核对不会多存一份。 | [浏览器导入回归](../scripts/ui-import-smoke.mjs)、[文件选择测试](../src/lib/__tests__/importPicker.test.ts)。改到系统选择器、权限或 Android 文件提供方时，在对应端实际选取与取消，复核保存和重新打开。 |
| **网页与 YouTube 导入** | 网页与视频进入各自的导入流程。英文字幕准备后可预览、保存和打开。工具缺失、限流或无英文字幕时，反馈与原因对应，重试沿用原链接。涉及可选原音或封面时，核对其失败后的字幕流程。 | [链接分流测试](../src/lib/__tests__/importLink.test.ts)、[YouTube 原生回归](../src-tauri/src/commands/youtube_import/tests.rs)。外部服务、运行时或平台工具有改动时，用受影响平台的候选包复测真实链接。Windows 与 Android 的差异及步骤见 [T-005](tasks/T-005-windows-android-link-import.md)。 |
| **阅读、翻译与返回** | 从阅读桌、资料库或收藏进入时定位到正确材料。关掉设置或词卡、回到阅读，再次打开材料时，核对对应原句和滚动位置。翻译失败时原文仍可读。 | [阅读恢复测试](../src/lib/__tests__/restorePosition.test.ts)、[查词位置回归](../scripts/ui-lookup-reader-position.mjs)、[双端阅读专项](../scripts/ui-approved-refinement.mjs)。改到布局、过渡或滑动时，检查桌面与窄屏上的进入、退出和稳定画面。 |
| **查词和词义** | 点按词语可看对应释义与原句。补充查词等待、无结果或失败时仍可查看已有释义。切换词典或词义后，确认保存的是实际选中的释义。 | [本地词典测试](../src/lib/__tests__/localDictionary.test.ts)、[词典展示测试](../src/lib/__tests__/dictionaryPresentation.test.ts)和[查词位置回归](../scripts/ui-lookup-reader-position.mjs)。改词典包或数据时按[词典维护说明](dictionary/README.md)核对包与样本。改真实在线来源时按[隔离查词验收](../scripts/qa/README.md)补实测。 |
| **保存、回看与重遇** | 保存词、短语或句子时保留对应原句和释义。同一表达在不同来源的记录能分别回看。删除单条或整组后，撤销可恢复对应记录。再次遇到已存表达时可打开过去的语境。 | [收藏界面专项](../scripts/ui-saved-archive.mjs)、[原生保存与撤销回归](../src-tauri/src/commands/saved.rs)、[重遇匹配测试](../src/lib/__tests__/recallMatcher.test.ts)、[重遇冒烟](../scripts/ui-recall-smoke.mjs)。改动删除、去重或上下文时，补重启复查及不同来源的样本。 |
| **朗读与原音播放** | 朗读或原音从正确句子或时间点播放。切换句子、暂停、停止和回到阅读后，当前句、播放状态和音频来源一致。 | [播放定位专项](../scripts/ui-playback-seek.mjs)、[原音播放测试](../src/stores/__tests__/speechSourceMedia.test.ts)。改到系统语音、音量、设备音频或媒体权限时，用目标端播放实际音频，核对有声输出与时间点。 |

## 数据、设备与交付

| 场景 | 预期结果 | 现有检查与专项 |
| --- | --- | --- |
| **局域网同步** | Mac 和 iPhone 首次配对后能交换测试资料。断开再连接可续传，双方持久化确认后才显示「已同步」。涉及冲突、删除或媒体时，核对两份资料库、附件和收藏的最终结果。 | [同步界面专项](../scripts/ui-device-sync.mjs)及[双库和附件回归](implementation/lan-device-sync-v1.md)。改同步事务用临时双库覆盖断线、重试或回滚。改网络、权限或应用配对入口时，用适用的签名隔离构建和真实设备复测。 |
| **备份、恢复与升级** | 旧格式资料可打开或恢复。保留原记录、来源和用户笔记，已删除的记录按适用规则处理。备份、恢复或迁移中断时检查安全副本和事务结果。 | [原生备份与恢复回归](../src-tauri/src/commands/export.rs)、[恢复界面边界测试](../src/stores/__tests__/restoreBoundary.test.ts)、[旧数据发布规则](releases/release-validation-policy.md)。先用合成旧格式与临时库；升级有风险时，按[隔离验收说明](../scripts/qa/README.md)用可恢复的副本和实际候选包验证。 |
| **外观、语言与设置** | 默认和 Midnight 主题可正常使用。改动的界面入口、错误反馈、文字与交互状态可辨识。保存设置后重新打开，确认相关偏好保留。 | [双端与小屏专项](../scripts/ui-approved-feedback.mjs)、[偏好测试](../src/stores/__tests__/speechPreferences.test.ts)。界面改动核对桌面与手机宽度，以及相关 hover、选中、禁用和键盘焦点状态。改文案或语言切换时核对英、简中、日、德，系统外观或权限按对应端核对。 |
| **安装与公开分发** | 拟交付的工件能在对应系统启动并使用受影响功能。升级沿用正确安装身份，确认资料保留。按渠道核对签名、架构、版本、构建、实际下载与更新说明。 | [发布回归与打包门禁](releases/release-validation-policy.md)、[安装与分发](../DISTRIBUTION.md)。官网、四语 README 或公开下载有变化时，按[官网构建与验证](../sites/README.md)检查对应页面和产物。 |

## 环境与交付

- [开发检查](development/testing.md)列有运行命令、浏览器依赖和数据要求。表中的浏览器脚本从仓库根目录运行，例如 `node scripts/ui-lookup-reader-position.mjs`。相关前端用例可用 `npm test -- <测试路径>` 运行；涉及共用阅读界面时，可用 `npm run test:ui` 扩大回归。涉及原生层时，追加相关 Rust 测试。
- 普通应用改动先跑受影响的专项，交付试用或合并前按项目现有 CI 检查前端、Rust 或构建。准备正式安装包时，按发布流程使用同一源码提交运行 `npm run check:release:tests` 或对应的打包关卡，再补实际产物和受影响平台的验收。
- 浏览器、模拟器、原生测试包、日常安装和公开工件各自记录结果。浏览器脚本使用隔离数据，系统选择器、真实网络、真机语音和正式签名按对应环境验收。本轮若只有文档改动，核对内容、链接和任务索引。
- 任务记录写明所选场景、源码提交、命令、构建、平台或设备及系统、实际结果与证据。项目依赖的验证缺少设备或证据时，记录待补范围和下一步。
