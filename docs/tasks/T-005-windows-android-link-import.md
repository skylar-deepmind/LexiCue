# T-005 Windows 与 Android 最新版适配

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
