# T-005 Windows 与 Android 最新版适配

- 基线为 `41d476c74a6def57e03f209821b4ab8d72fffef7`，开发分支为 `codex/windows-android-link-import`，目标为 `main`。
- 当前应用版本为 0.4.7。Windows 和 Android 的公开下载仍指向 0.4.5。
- Windows 验收公开网页导入、YouTube 英文字幕导入、可用时的原音，以及工具缺失时的提示。沿用当前 YouTube 字幕选轨、JSON3 解析和预览流程。Windows 从 `PATH` 查找 `yt-dlp.exe`、`ffmpeg.exe`、可选的 `ffprobe.exe` 和 `deno.exe` 或 `node.exe`。
- Android 验收公开网页导入。遇到 YouTube 链接时提示导入本地字幕或素材 ZIP。0.4.5 在缺少 `yt-dlp` 时可以尝试列出字幕轨道，下载依赖外部工具。
- 打包使用同一提交的开发分支工件。记录编译、模拟器和真机各自的结果。
