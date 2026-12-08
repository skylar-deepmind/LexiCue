# LexiCue 项目文档

新会话先看 [项目意图](intent.md)、[已确认的决定](decisions.md) 和 [当前进度](progress.md)。实施前按 [仓库工作规则](../AGENTS.md) 选择相关检查。

| 入口 | 内容 |
| --- | --- |
| [任务工作方式](task-workflow.md) | 开工、提交、合并、装机、发布与任务收尾 |
| [任务](tasks/README.md) | 如何记录进度、验收与待办，以及生成进度表 |
| [功能验收表](acceptance.md) | 按改动选择用户场景、现有测试和平台专项 |
| [开发检查](development/testing.md) | 日常构建、测试与复测命令 |
| [本地打包检查](development/local-build-validation.md) | 本机安装包的校验要求 |
| [实施](implementation/) | [已批准的双端设计](implementation/approved-ui.md)、[设备同步](implementation/lan-device-sync-v1.md) 和 [内置 Gemma](implementation/gemma/embedded-gemma.md) |
| [词典](dictionary/README.md) | 数据规范、版本和验证 |
| [发布](releases/) | [发布验证](releases/release-validation-policy.md)、[TestFlight](releases/testflight.md) 和版本记录 |
| [归档](archive/README.md) | 带原日期或版本的历史交接、验收和研究结果 |

本机测试证据、调研和工作流补充继续由 Git 忽略规则管理。可共享的验收结论写入任务记录或 PR，引用日期、版本、运行链接和必要的证据说明。官网源码及发布说明见 [sites/](../sites/README.md)。
