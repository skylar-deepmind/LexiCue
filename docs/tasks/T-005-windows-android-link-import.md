# T-005 Windows 与 Android 最新版适配

## 第一轮候选

- 基线为 `41d476c74a6def57e03f209821b4ab8d72fffef7`，开发分支为 `codex/windows-android-link-import`，目标为 `main`。
- 当前应用版本为 0.4.7。Windows 和 Android 的公开下载仍指向 0.4.5。
- Windows 验收公开网页导入、YouTube 英文字幕导入、可用时的原音，以及工具缺失时的提示。沿用当前 YouTube 字幕选轨、JSON3 解析和预览流程。Windows 从 `PATH` 查找 `yt-dlp.exe`、`ffmpeg.exe`、可选的 `ffprobe.exe` 和 `deno.exe` 或 `node.exe`。
- Android 验收公开网页导入。遇到 YouTube 链接时提示导入本地字幕或素材 ZIP。0.4.5 在缺少 `yt-dlp` 时可以尝试列出字幕轨道，下载依赖外部工具。
- 分别记录开发分支工件的源码提交、构建、模拟器与真机结果。

## 自动检查和原生验证

- 前端 lint 无错误，650 项测试与生产构建通过。macOS 原生 YouTube 回归 17 项通过，1 项依赖实时工具的测试按默认设置跳过。PR 的 Linux 构建、原生检查与项目记忆检查通过。
- 浏览器以 Windows 和 Android 平台设置运行默认与 midnight 主题。检查横向溢出、焦点和导入期间禁用状态、真实文档解析器的受控网页预览，以及 YouTube 流程分流。
- Windows 11 虚拟机验证了带空格的 PATH、已有 FFmpeg 与 Node、受控工具的慢启动，以及 429 时终止下载子进程。FFmpeg 首次版本查询实测约 31 秒，Windows 工具探测改为 45 秒。
- Android APK 来自 `ef2c7b27fcabfdebaee94e872023fe823a28afc7`。后续两次代码提交涉及 Windows 工具探测和封面保存的 Windows 平台条件，两端共用的导入、Android 代码和 Android 构建配置在该范围无差异。签名和 SHA-256 `dbf6419a7e5dba5d7a90d37857ca300da60231429b50df721d5a774c37982a08` 校验通过。 [签名 APK 构建](https://github.com/skylar-deepmind/LexiCue/actions/runs/46345024805)
- Android API 36 模拟器安装同一签名 APK，确认 `com.lexicue.app` 0.4.7（4007）启动。通过系统剪贴板导入公开英文文章，翻译受限时继续预览原文，保存到阅读桌并打开阅读页。YouTube 链接显示本地字幕或 ZIP 提示。用本地测试 APK 核对过模拟器 DNS 失败的提示，也记录了个别网页正文无法对齐的既有提取错误。OnePlus 真机安装和行为验收待核。
- Windows 安装包来自 `d212c44e55829763f5b0268c6b685e72296f70cc`。发布回归、Gemma ABI 与 NSIS 构建通过。安装包校验值为 `6fdcc5613c9b45f2f955d6431de499582080453b132dd386592f57665bb50992`。解包后确认应用和 Gemma DLL 均为 x64，复制到虚拟机后的应用 SHA-256 一致。服务账户会话未暴露 WebView2 页面，交互式 Windows 应用的实际网页、YouTube 和可用原音还需复测。 [Windows 安装包构建](https://github.com/skylar-deepmind/LexiCue/actions/runs/46347388797)
- 本批候选工件和未完成项见 [PR #49](https://github.com/skylar-deepmind/LexiCue/pull/49)。

## 第二轮 YouTube 字幕

用户确认 Android 也要直接分析视频链接并导入字幕，验收目标为 OnePlus 8 Pro 与 Parallels 的 Windows 11。应用代码为 `c7c9e5b159664d266988f78419fb3cd9a3c0c833`。

- Android 使用 APK 内的 Chaquopy、yt-dlp、EJS 和 QuickJS-NG 获取公开英文字幕。优先采用人工字幕，自动字幕使用原始英文 JSON3。预览、确认和资料保存继续走现有 Rust 和前端流程。
- Windows 在交互式 Parallels Windows 11 从应用发起真实导入，发现 FFmpeg/ffprobe 在 45 秒内未返回。修正版在此情况下可从视频提供的 SRT 或 JSON3 继续准备字幕。通过 Windows 的真实 yt-dlp/Node 预检取得 416 字节的人工英文 SRT。
- OnePlus 8 Pro（Android 13）用 `com.lexicue.app.t005qa` 0.4.7（4007）隔离包，校验值 `1a3cb8ad9d3fc564e9ab493a839fdd6dcb66019ab82e24d21aff552c6100057d`。默认主题用人工英文字幕，midnight 主题用原始英文自动字幕，两次都从系统剪贴板导入真实链接，预览后保存并打开阅读页。测试包使用临时 USB 网络转发，测试结束恢复剪贴板并移除转发和隔离包。日常包的应用 ID、版本和上次更新时间核对一致。
- 前端 651 项和 Rust YouTube 回归 18 项通过。另有 1 项需要实时外部工具的既有测试按默认设置跳过。PR 的 Linux 构建和项目记忆检查通过。 [PR #49](https://github.com/skylar-deepmind/LexiCue/pull/49)
- Windows 修正版 x64 安装包 SHA-256 为 `1a8dfb6bf00132f72847f80f4b387487ca70fbe0eb790c01340df31dfd60a42e`。在 Parallels 的独立 Windows 11 交互账户，用解包后与工件哈希相同的应用运行。系统剪贴板读入真实 YouTube 链接，测试 PATH 中可找到 yt-dlp 与 Node，FFmpeg 和 ffprobe 均未配置。字幕预览、保存和打开阅读页全部通过，日志确认字幕与封面成功。使用临时测试网络转发与独立 Windows 资料库。 [Windows x64 候选包](https://github.com/skylar-deepmind/LexiCue/actions/runs/46351491905/artifacts/15346343903)
- Android 分发候选来自同一应用提交。SHA-256 为 `19a171eda7f6be64a2a5e2eb33f058830cf46314224358140d2b2e1b593b5786`。核对签名、`com.lexicue.app` 0.4.7（4007）、QuickJS 与 Python 依赖资源。OnePlus 设备验收使用上述隔离包。 [Android 签名候选包](https://github.com/skylar-deepmind/LexiCue/actions/runs/46351492018/artifacts/15346927958)

## 第三轮 YouTube 导入提示

- 单条 YouTube 链接导入失败时显示简洁弹窗。桌面工具缺失或无法运行时，可以展开按平台列出的工具清单。Windows 先尝试直接字幕，只有可用字幕需要 WebVTT 转换而 FFmpeg 不可用时才单独提示。连接失败、超时、限流和无英文字幕各自显示对应操作。
- Android 区分没有英文轨道与已有轨道获取失败。使用内置版本同版 yt-dlp 验证异常映射与轨道状态，共 5 项通过。
- 浏览器以 macOS、Windows 和 Android 平台设置验证错误分流、重试保留同一链接、更换链接重读剪贴板、键盘展开及焦点恢复。默认与 Midnight 主题、320 px 移动视口和四语通过。前端 651 项、生产构建和 macOS Rust YouTube 回归 20 项通过，1 项既有实时测试跳过。
- 上一轮 OnePlus／Parallels 实测对应上述同源候选包。本轮提示通过浏览器模拟和原生模块检查，尚未以新安装包复测。

### 安装步骤

- 用户选定简洁弹窗。折叠的「查看安装步骤」按平台提供可复制的 Homebrew 或 WinGet 命令、官方安装说明和重试提示。Windows 仅缺 FFmpeg 时显示该工具自己的命令。
- 浏览器验证四语、默认和 Midnight 主题、320 px、键盘展开与复制、剪贴板异常反馈及官方说明链接。复制命令后重试仍使用原视频链接。前端 651 项和生产构建通过。浏览器使用受控原生接口，未执行系统安装。

## 合并后验收与剩余工作

- 2026-11-30，[PR #49](https://github.com/skylar-deepmind/LexiCue/pull/49) 已合入 `main`，合并提交为 `2883a1017c174c83a430e6efcec0680cd8cdbaed`。同一提交的 [CI](https://github.com/skylar-deepmind/LexiCue/actions/runs/46386705933)、[项目记忆](https://github.com/skylar-deepmind/LexiCue/actions/runs/46386705789) 和 [Marketing](https://github.com/skylar-deepmind/LexiCue/actions/runs/46386705757) 均通过。
- **Windows**。从合并提交构建的 x64 安装器提取应用，在 Parallels 的隔离环境核对文件哈希，验证缺工具弹窗默认折叠、WinGet 安装提示和剪贴板复制。真实 YouTube 字幕导入通过的证据见第二轮候选。日常 Windows 版本未覆盖。
- **Android**。合并提交的签名 [APK 工件](https://github.com/skylar-deepmind/LexiCue/actions/runs/46389622507) 为 0.4.7（4007），校验值、原签名和内置字幕运行时已核对。OnePlus 真实链接导入结果来自第二轮隔离包。日常包当时因设备锁屏待装，[PR #48](https://github.com/skylar-deepmind/LexiCue/pull/48) 收尾时设备也未连接，最新工件仍待原位更新和复测。
- **Mac 与 iPhone**。Mac 从 `2883a101` 原位更新后启动，确认真实 YouTube 链接可打开原文字幕预览。[PR #48](https://github.com/skylar-deepmind/LexiCue/pull/48) 合入 `b226a741` 后，iPhone 从该提交补装 0.4.7（22），启动和原有资料保留已核对。
- **公开发布**。按 2026-12-08 核对结果，Windows／Android 的 `v0.4.7` 仍为草稿。旧 Windows 构建曾短暂公开，已转回草稿。[公开 Latest](https://github.com/skylar-deepmind/LexiCue/releases/latest) 为 `v0.4.7-macos`。上面的安装和工件验证按各自的版本记录。

截至 2026-12-08，状态为**待收尾**。连接并解锁 OnePlus 后，按仓库安装流程先核对同步后的 `main`、原签名和已验工件，补做日常包原位更新。随后用实际链接验证 YouTube 英文字幕预览、保存和重新打开，回填设备结果。原始安装回执留在本机。

## 2026-12-09 真机补装与发布准备

- 核对远端及本地 `main` 为 `4aa14ced61bd5674bd621acab13093e98a2ea889`，与工件来源 `2883a101` 的应用及打包输入一致。OnePlus 8 Pro 已从原签名 APK 原位升级到 0.4.7（4007）。复核安装副本校验值、应用标识、UID 及启动。升级前后导出比对，29 份资料、17,625 条片段、1 个标签与 1,000 条收藏均保留。回滚资料已轮换。
- 当前 `main` 仍运行旧打包流程。发布准备恢复独立的 `Prepare or Publish Release`，从同一次成功的主分支构建核对 Windows 与 Android 工件，通过校验后才写入 Release。Windows 和 Android 的独立发行页保留 macOS 现有 Latest 及自动更新入口。

- OnePlus 日常版用真实公开视频的人工英文字幕从剪贴板导入，经原文预览选择「未打标签」保存。冷启动 LexiCue 后，打开阅读桌上的同一资料并看到英文字幕。另一条测试链接出现获取失败，切换到可访问 YouTube 的网络并使用已知有人工字幕的链接后完成验收。原始回执保留在本机。
- [PR #57](https://github.com/skylar-deepmind/LexiCue/pull/57) 已合入 `db2e10bd`，本地 `main` 已同步。应用源码及依赖与 OnePlus 验收工件一致。主分支 CI 和项目记忆检查通过，[双端发布构建](https://github.com/skylar-deepmind/LexiCue/actions/runs/48208301404) 从此提交运行。

- Windows 11 Parallels 的隔离账户使用本次发布工件中的实际 EXE 完成安装和启动，并核对缺工具提示及复制。Android APK 的发布构建核对了包名、版本、arm64 ABI、签名及校验值，签名证书与 OnePlus 日常版一致。
- [Windows 与 Android v0.4.7](https://github.com/skylar-deepmind/LexiCue/releases/tag/v0.4.7) 从 `db2e10bd` 通过独立发布流程公开。两个下载链接均返回 HTTP 200，Release 工件校验值与发布前核验一致。旧的不完整 Windows 草稿已保留为另一个私有草稿。
- 发布时 GitHub 短暂将双端版设为 Latest。已恢复 macOS 的 Latest，发布前后自动更新清单校验值一致。回归测试覆盖 GitHub 自动切换 Latest 时恢复上一个版本的情况。

## 公开入口与发布自动化

- 0.4.7 的安装包已公开。此前官网仍显示「适配中」，GitHub 首页强调 macOS。已把 GitHub Latest 顶部改为四个安装包的直接下载入口，核对 Latest 标签及原更新清单的校验值。
- PR #58 使用公开 Release 中完整的 macOS 和 Windows／Android 工件集合生成下载页。四语 README 和指南使用固定的下载页入口。正式发布调用 Marketing，包含同步 Latest、部署官网和上线验收。
- 发布及下载入口回归 9 项、网站检查 2,806 项和网站测试 14 项通过。上线核验随 [PR #58](https://github.com/skylar-deepmind/LexiCue/pull/58) 合并后的 Marketing 执行。
