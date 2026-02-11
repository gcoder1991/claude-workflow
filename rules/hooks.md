# Hooks 系统

## 架构

hooks.json 是唯一事实来源，位于 `~/.claude/hooks/hooks.json`。

三类 Hook：
* **PreToolUse** — 工具执行前拦截/验证
* **PostToolUse** — 工具执行后自动格式化/检查/警告
* **生命周期** — SessionStart / SessionEnd / PreCompact / Stop

## 脚本目录

```
~/.claude/hooks/scripts/
├── pre/           # PreToolUse: 拦截与提醒
├── ts/            # TS/JS: 格式化、类型检查、console.log 警告、PR 日志、构建分析
├── java/          # Java: 格式化、编译检查(含 Maven Settings 检测)、println 警告
├── go/            # Go: gofmt、go vet、fmt.Println 警告
├── python/        # Python: ruff/black 格式化、pyright 类型检查、print() 警告
└── rust/          # Rust: rustfmt、println!/dbg! 警告
```

插件自带脚本通过 `${CLAUDE_PLUGIN_ROOT}/scripts/hooks/` 引用。

## 语言覆盖矩阵

| 能力 | TS/JS | Java | Go | Python | Rust |
|------|-------|------|----|--------|------|
| 自动格式化 | prettier | google-java-format / spotless | gofmt | ruff / black | rustfmt |
| 编译/类型检查 | tsc --noEmit | mvn compile / gradle compileJava | go vet | pyright | — |
| 调试代码警告 | console.log | System.out.println / printStackTrace | fmt.Println/Printf | print() | println!/dbg! |

## 脚本协议

所有脚本遵循统一协议：
1. 从 stdin 读取 JSON（工具输入/输出）
2. 业务逻辑：stderr 输出警告/错误信息
3. stdout 输出原始 JSON（透传）
4. try-catch 包裹，异常时透传不阻断

## 插件系统

当前已启用（`~/.claude/settings.json` → `enabledPlugins`）：

* **hookify** — 行为拦截和规则管理
* **code-review** — 代码审查
* **code-simplifier** — 代码简化
* **commit-commands** — Git 提交命令
* **mgrep** — 增强搜索
* **LSP** — TypeScript、Rust (rust-analyzer)、Python (Pyright)、Go (gopls)、Java (jdtls)

## 权限管理

* 在 `~/.claude/settings.json` 中通过 `allowedTools` 配置受信任工具
* 切勿使用 `dangerously-skip-permissions`
