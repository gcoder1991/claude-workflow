# Claude Code 工作流完整描述

> 导出时间: 2026-02-11
> 零插件依赖，全部独立实现

---

## 目录

- [1. 整体架构](#1-整体架构)
- [2. 会话生命周期工作流](#2-会话生命周期工作流)
- [3. 代码质量守卫工作流](#3-代码质量守卫工作流)
- [4. PreToolUse 拦截工作流](#4-pretooluse-拦截工作流)
- [5. 智能体矩阵](#5-智能体矩阵)
- [6. 命令系统](#6-命令系统)
- [7. 规则系统](#7-规则系统)
- [8. 记忆层次体系](#8-记忆层次体系)
- [9. 统计总览](#9-统计总览)
- [10. 后续改进建议](#10-后续改进建议)

---

## 1. 整体架构

```
~/.claude/
├── hooks/
│   ├── hooks.json              ← 唯一事实来源，所有 Hook 注册
│   ├── scripts/
│   │   ├── lifecycle/          ← 会话生命周期（7 脚本 + 1 库）
│   │   ├── pre/                ← PreToolUse 拦截（4 脚本）
│   │   ├── ts/                 ← TS/JS 代码质量（5 脚本）
│   │   ├── java/               ← Java 代码质量（3 脚本）
│   │   ├── go/                 ← Go 代码质量（3 脚本）
│   │   ├── python/             ← Python 代码质量（3 脚本）
│   │   └── rust/               ← Rust 代码质量（2 脚本）
│   └── tests/                  ← 测试套件（76 用例）
├── commands/                   ← 斜杠命令（28 + 8 zcf）
├── agents/                     ← 智能体定义（20+）
├── rules/                      ← 全局规则（8 文件）
├── sessions/                   ← 会话记录
├── session-aliases.json        ← 会话别名
├── settings.json               ← 全局设置
├── CLAUDE.md                   ← 全局指令
└── projects/                   ← 项目级 Auto Memory
```

### Hook 脚本协议

所有脚本遵循统一协议：

```
stdin (JSON) → 业务逻辑 (stderr 输出) → stdout (原始 JSON 透传)
exit 0 = 放行 | exit 非0 = 阻断（仅 PreToolUse）
try-catch 包裹，异常时透传不阻断
```

---

## 2. 会话生命周期工作流

### 事件流

```
SessionStart → [用户交互] → PreToolUse → [工具执行] → PostToolUse
                                ↓ (上下文满)
                           PreCompact → [压缩]
                                ↓ (结束)
                    Stop / SessionEnd → evaluate-session
```

### 2.1 SessionStart — 会话启动

**脚本**: `lifecycle/session-start.js`
**依赖**: `lifecycle/utils.js`, `lifecycle/session-aliases.js`

功能：
- 查找最近 7 天会话文件，报告数量和最新文件名
- **自动恢复**: 解析最新会话的 `### In Progress` 区域，提取未完成任务（最多显示 3 项）
- 检查已学习技能数量（`~/.claude/learned/`）
- 列出会话别名（最多 5 个），提示 `/sessions load <alias>`

借鉴来源: OpenClaw 跨会话上下文自动恢复

### 2.2 suggest-compact — 策略性压缩建议

**脚本**: `lifecycle/suggest-compact.js`
**触发**: PreToolUse — Edit/Write 操作时
**状态文件**: `/tmp/claude-compact-state-{sessionId}` (JSON)

双维度感知：
| 维度 | 阈值 | 环境变量 |
|------|------|----------|
| 工具调用次数 | 50 次 | `COMPACT_THRESHOLD` |
| 累计 Token 估算 | 40,000 | `COMPACT_TOKEN_THRESHOLD` |

Token 估算: `Math.ceil(charCount / 3)`（中英文混合近似）

超过阈值后每 25 次调用重复提醒。

借鉴来源: OpenClaw 40k token 自动 flush

### 2.3 PreCompact — 压缩前保存

**脚本**: `lifecycle/pre-compact.js`

功能：
- 记录压缩事件到 `sessions/compaction-log.txt`
- 在活跃会话文件中标注压缩，附带工具调用统计
- **蒸馏提示** — 输出 5 点结构化指引，引导 Claude 在压缩摘要中保留：
  1. 关键决策和选择理由
  2. 当前任务状态（已完成/进行中/阻塞）
  3. 发现的问题和解决方案
  4. 下一步计划
  5. 需要记住的文件路径和架构决策

借鉴来源: OpenClaw "Distill to memory" 模式

### 2.4 session-end — 会话结束

**脚本**: `lifecycle/session-end.js`
**触发**: Stop + SessionEnd

功能：
- 创建/更新 `YYYY-MM-DD-<shortId>-session.md`
- 模板包含: Current State / Completed / In Progress / Notes / Context to Load

### 2.5 evaluate-session — 会话评估

**脚本**: `lifecycle/evaluate-session.js`
**触发**: SessionEnd

功能：
- 读取 `CLAUDE_TRANSCRIPT_PATH` 计算用户消息数
- 若 >= 10 条消息，提示运行 `/learn` 提取可复用模式

### 2.6 session-aliases — 会话别名库

**脚本**: `lifecycle/session-aliases.js`（库文件，非直接 Hook）

API:
| 函数 | 用途 |
|------|------|
| `setAlias(name, sessionPath, title)` | 创建/更新别名 |
| `resolveAlias(name)` | 按名称解析 |
| `listAliases({search, limit})` | 列出/搜索别名 |
| `deleteAlias(name)` | 删除别名 |
| `renameAlias(oldName, newName)` | 重命名 |
| `updateTitle(name, title)` | 更新标题 |
| `getAliasesForSession(sessionPath)` | 查找会话的所有别名 |
| `cleanupAliases()` | 清理指向已删除会话的无效别名 |
| `findSessionFiles()` | 列出所有会话文件 |
| `getSessionById(id)` | 通过别名/shortId/前缀/日期查找 |
| `getSessionStats()` | 统计信息 |

存储: `~/.claude/session-aliases.json`，原子写入（tmp→rename）

### 2.7 utils — 共享工具库

**脚本**: `lifecycle/utils.js`

导出:
| 常量/函数 | 用途 |
|-----------|------|
| `CLAUDE_DIR` | `~/.claude` |
| `SESSIONS_DIR` | `~/.claude/sessions` |
| `LEARNED_DIR` | `~/.claude/learned` |
| `ensureDir(dir)` | 确保目录存在 |
| `dateStr()` | `YYYY-MM-DD` |
| `timeStr()` | `HH:MM` |
| `dateTimeStr()` | `YYYY-MM-DD HH:MM:SS` |
| `sessionId()` | 会话标识（CLAUDE_SESSION_ID 后 8 位 或 git repo 名） |
| `findSessions(days)` | 查找最近 N 天的会话文件 |

---

## 3. 代码质量守卫工作流

### 触发条件

全部挂载在 `PostToolUse`，当 `Edit` 或 `Write` 匹配对应文件扩展名时触发。

### 3.1 TypeScript / JavaScript

| 脚本 | 功能 | 工具 |
|------|------|------|
| `ts/prettier-format.js` | 自动格式化 | Prettier |
| `ts/tsc-check.js` | 类型检查（仅 .ts/.tsx） | `tsc --noEmit` |
| `ts/console-log-warn.js` | console.log 警告 | 正则匹配 |
| `ts/pr-log.js` | PR 创建后记录 URL | `gh pr create` 后触发 |
| `ts/build-analysis.js` | 构建产物分析（异步） | npm/pnpm/yarn build 后触发 |

### 3.2 Java

| 脚本 | 功能 | 工具 |
|------|------|------|
| `java/format.js` | 自动格式化 | google-java-format / Spotless |
| `java/compile-check.js` | 编译检查 | `mvn compile` / `gradle compileJava`，自动检测 Maven Settings |
| `java/println-warn.js` | System.out.println / printStackTrace 警告 | 正则匹配 |

### 3.3 Go

| 脚本 | 功能 | 工具 |
|------|------|------|
| `go/format.js` | 自动格式化 | `gofmt` |
| `go/vet-check.js` | 静态分析 | `go vet` |
| `go/println-warn.js` | fmt.Println/Printf 警告 | 正则匹配 |

### 3.4 Python

| 脚本 | 功能 | 工具 |
|------|------|------|
| `python/format.js` | 自动格式化 | ruff / black |
| `python/type-check.js` | 类型检查 | Pyright |
| `python/print-warn.js` | print() 警告 | 正则匹配 |

### 3.5 Rust

| 脚本 | 功能 | 工具 |
|------|------|------|
| `rust/format.js` | 自动格式化 | `rustfmt` |
| `rust/println-warn.js` | println!/eprintln!/dbg! 警告 | 正则匹配 |

### 语言覆盖矩阵

| 能力 | TS/JS | Java | Go | Python | Rust |
|------|-------|------|----|--------|------|
| 自动格式化 | Prettier | google-java-format / Spotless | gofmt | ruff / black | rustfmt |
| 编译/类型检查 | tsc --noEmit | mvn/gradle compile | go vet | Pyright | — |
| 调试代码警告 | console.log | println / printStackTrace | fmt.Println | print() | println!/dbg! |

---

## 4. PreToolUse 拦截工作流

| 脚本 | 匹配条件 | 行为 |
|------|----------|------|
| `pre/block-dev-server.js` | `npm/pnpm/yarn/bun run dev` | 阻断：必须在 tmux 中运行 |
| `pre/tmux-reminder.js` | npm/cargo/make/docker/pytest 等长命令 | 提醒：建议使用 tmux |
| `pre/git-push-review.js` | `git push` | 提醒：推送前检查变更 |
| `pre/block-docs.js` | 创建非标准 .md 文件 | 阻断：防止随意创建文档 |
| `lifecycle/suggest-compact.js` | Edit/Write 操作 | 提醒：策略性压缩建议 |

---

## 5. 智能体矩阵

### 通用智能体

| 智能体 | 用途 | 自动触发 |
|--------|------|----------|
| planner | 实现规划 | 复杂功能请求 |
| architect | 系统设计 | 架构决策 |
| code-reviewer | 代码审查 | 代码变更后 |

### 按语言分类

| 语言 | 代码审查 | TDD | 构建修复 | 安全审查 | 其他 |
|------|---------|-----|---------|---------|------|
| TS/JS | code-reviewer | ts-tdd-guide | ts-build-error-resolver | ts-security-reviewer | ts-doc-updater, e2e-runner, refactor-cleaner |
| Java | java-reviewer | java-tdd-guide | java-build-resolver | java-security-reviewer | java-spring-expert, java-performance-tuner |
| Go | go-reviewer | — | go-build-resolver | — | — |
| Python | python-reviewer | — | — | — | — |
| Rust | rust-reviewer | — | — | — | — |
| SQL | postgres-database-reviewer | — | — | — | — |

### 辅助智能体

| 智能体 | 用途 |
|--------|------|
| get-current-datetime | 获取当前日期时间 |
| init-architect | 项目初始化架构分析 |
| ui-ux-designer | UI/UX 设计指导 |

---

## 6. 命令系统

### 核心命令（28 个）

| 类别 | 命令 | 说明 |
|------|------|------|
| **会话管理** | `/sessions` | 会话 CRUD + 别名管理 + cleanup |
| | `/checkpoint` | 检查点 |
| **代码质量** | `/code-review` | 代码审查 |
| | `/tdd` | 测试驱动开发 |
| | `/test-coverage` | 测试覆盖率 |
| | `/e2e` | Playwright 端到端测试 |
| | `/verify` | 验证 |
| **构建修复** | `/ts-build-fix` | TypeScript 构建修复 |
| | `/go-build` | Go 构建修复 |
| **审查** | `/go-review` | Go 代码审查 |
| | `/python-review` | Python 代码审查 |
| **重构** | `/refactor-clean` | 死代码清理 |
| **文档** | `/update-codemaps` | 更新代码地图 |
| | `/update-docs` | 更新文档 |
| **学习** | `/learn` | 提取可复用模式 |
| | `/evolve` | 将本能聚类为技能 |
| | `/instinct-status` | 本能状态 |
| | `/instinct-export` | 导出本能 |
| | `/instinct-import` | 导入本能 |
| | `/skill-create` | 创建技能 |
| **规划** | `/plan` | 实施规划 |
| | `/eval` | 评估 |
| **编排** | `/orchestrate` | 编排 |
| | `/services` | 服务管理 |
| | `/multi-backend` | 后端多服务编排 |
| | `/multi-frontend` | 前端多服务编排 |
| **健康检查** | `/doctor` | 10 项配置健康检查 |
| **PM** | `/setup-pm` | 项目管理设置 |

### ZCF 扩展命令（8 个）

| 命令 | 说明 |
|------|------|
| `/zcf:git-commit` | 智能 conventional commit |
| `/zcf:git-rollback` | 交互式 Git 回滚 |
| `/zcf:git-cleanBranches` | 清理已合并分支 |
| `/zcf:git-worktree` | Git Worktree 管理 |
| `/zcf:feat` | 新功能开发流程 |
| `/zcf:workflow` | 六阶段结构化开发流程 |
| `/zcf:init-project` | 项目 AI 上下文初始化 |
| `/zcf:bmad-init` | BMAD 初始化 |

---

## 7. 规则系统

全局规则位于 `~/.claude/rules/`，始终加载。

| 文件 | 核心内容 |
|------|---------|
| `agents.md` | 智能体编排规则、自动触发矩阵、并行执行原则 |
| `coding-style.md` | 不可变性、文件组织（200-800行）、错误处理、输入验证 |
| `git-workflow.md` | Conventional Commits、PR 流程、Worktree 并行开发 |
| `hooks.md` | Hook 架构、脚本协议、语言覆盖矩阵、权限管理 |
| `patterns.md` | API 响应格式、自定义 Hooks 模式、仓库模式、骨架项目 |
| `performance.md` | 模型选择策略、上下文窗口管理、MCP 管控、子代理并发防护 |
| `security.md` | 强制安全检查清单、密钥管理、安全响应协议 |
| `testing.md` | 80%+ 覆盖率、TDD 工作流、测试失败排查 |

### 模型选择策略

| 模型 | 定位 | 适用场景 |
|------|------|----------|
| Haiku 4.5 | 轻量高效（Sonnet 90% 能力，3x 省成本） | 工作智能体、结对编程 |
| Sonnet 4.5 | 最佳编码 | 主要开发、编排多智能体 |
| Opus 4.6 | 最深推理 | 架构决策、研究分析 |

### 子代理并发防护

- 并行 Task 最多 **4 个**
- 优先使用 `model: "haiku"`
- 失败时不自动重试，改变策略
- 长时间运行设 `max_turns` 上限

---

## 8. 记忆层次体系

### 6 层永久记忆（优先级从高到低）

```
┌─────────────────────────────────────────┐
│  1. Organization CLAUDE.md              │  企业级（最高优先）
├─────────────────────────────────────────┤
│  2. Project CLAUDE.md + .claude/rules/  │  项目级
├─────────────────────────────────────────┤
│  3. ~/.claude/CLAUDE.md + rules/        │  个人全局
├─────────────────────────────────────────┤
│  4. ~/.claude/projects/<proj>/settings  │  个人项目级
├─────────────────────────────────────────┤
│  5. Auto Memory (MEMORY.md)             │  自动积累（前200行→系统提示）
├─────────────────────────────────────────┤
│  6. Learned Skills (~/.claude/learned/) │  会话中提取的技能
└─────────────────────────────────────────┘
```

### 会话记忆（由 Hooks 管理）

```
SessionStart                    SessionEnd / Stop
    │                                  │
    ▼                                  ▼
 加载最近会话                    保存当前会话
 恢复未完成任务                  记录完成/进行中
 列出别名                       评估是否提取模式
    │                                  │
    └──── 会话文件 ◄──── PreCompact ───┘
          sessions/              蒸馏提示
          YYYY-MM-DD-xxx.md      保留关键决策
```

### 记忆流转

```
短期(会话) ──[evaluate-session]──► 中期(learned/) ──[/evolve]──► 长期(rules/agents)
                                       │
                  [/learn]◄────────────┘
```

---

## 9. 统计总览

| 类别 | 数量 |
|------|------|
| Hook 脚本总数 | 27 个 |
| ├ 生命周期 | 7 脚本 + 1 库 |
| ├ PreToolUse 拦截 | 4 脚本 + 1 跨用途 |
| ├ PostToolUse (TS/JS) | 5 脚本 |
| ├ PostToolUse (Java) | 3 脚本 |
| ├ PostToolUse (Go) | 3 脚本 |
| ├ PostToolUse (Python) | 3 脚本 |
| └ PostToolUse (Rust) | 2 脚本 |
| 测试用例 | 76 个（5 语言 warn 脚本） |
| 命令 | 28 + 8 zcf = 36 个 |
| 智能体 | 20+ 个 |
| 规则文件 | 8 个 |
| hooks.json 条目 | 22 个（5 PreToolUse + 16 PostToolUse + 1 PreCompact + 1 SessionStart + 1 Stop + 2 SessionEnd） |
| 覆盖语言 | 5（TS/JS, Java, Go, Python, Rust） |
| 外部插件依赖 | **0** |

---

## 10. 后续改进建议

### 高优先级

| 改进项 | 说明 | 涉及文件 |
|--------|------|----------|
| Prompt Injection 防御 | 在 `security.md` 添加对 MCP 工具返回内容的注入检测规则 | `rules/security.md` |
| Session-End 自动摘要 | 从 TaskList 自动提取已完成/未完成任务写入会话文件 | `lifecycle/session-end.js` |
| Rust 编译检查 | 添加 `cargo check` 作为 PostToolUse | `rust/` + `hooks.json` |
| Hook 错误日志 | 统一的错误日志记录到 `~/.claude/hooks/error.log` | 所有脚本 |

### 中优先级

| 改进项 | 说明 | 涉及文件 |
|--------|------|----------|
| 会话自动清理 | 超过 30 天的会话文件自动归档/删除 | `lifecycle/session-start.js` |
| 路径条件 Rules | 使用 frontmatter `paths:` 限制规则仅对特定路径生效 | `.claude/rules/*.md` |
| 成本感知框架 | 记录每个 Task 调用的模型和估算成本 | `rules/performance.md` |
| 会话日志脱敏 | 自动清除会话文件中的 API Key / Token | `lifecycle/session-end.js` |

### 低优先级

| 改进项 | 说明 | 涉及文件 |
|--------|------|----------|
| Docker/K8s Hook | 容器构建后自动检查镜像大小和安全扫描 | 新建 `docker/` |
| 多项目 Worktree 联动 | Worktree 创建时自动复制项目级 `.claude/` 配置 | `/zcf:git-worktree` |
| 智能体健康监控 | 记录每个智能体的调用频率和成功率 | 新建监控脚本 |
| CI/CD 集成 | Hook 脚本导出为 GitHub Actions 可用的检查步骤 | 新建 `.github/` |
| MCP 使用分析 | 统计各 MCP 工具的调用频率，建议禁用低频 MCP | `rules/performance.md` |
| 跨会话任务追踪 | 跨多次会话追踪大型任务的进度 | `lifecycle/` |

---

## 附录: hooks.json 事件注册总览

### PreToolUse (5 条)

| # | 匹配条件 | 脚本 |
|---|----------|------|
| 1 | `npm/pnpm/yarn/bun run dev` | `pre/block-dev-server.js` |
| 2 | `npm/cargo/make/docker/pytest/mvn/gradle/go` 等 | `pre/tmux-reminder.js` |
| 3 | `git push` | `pre/git-push-review.js` |
| 4 | Write 非标准 .md 文件 | `pre/block-docs.js` |
| 5 | Edit / Write 任意文件 | `lifecycle/suggest-compact.js` |

### PostToolUse (16 条)

| # | 匹配条件 | 脚本 |
|---|----------|------|
| 1 | `gh pr create` | `ts/pr-log.js` |
| 2 | `npm/pnpm/yarn build` | `ts/build-analysis.js` (async) |
| 3 | Edit/Write `.ts/.tsx/.js/.jsx` | `ts/prettier-format.js` |
| 4 | Edit/Write `.ts/.tsx` | `ts/tsc-check.js` |
| 5 | Edit/Write `.ts/.tsx/.js/.jsx` | `ts/console-log-warn.js` |
| 6 | Edit/Write `.java` | `java/format.js` |
| 7 | Edit/Write `.java` | `java/compile-check.js` |
| 8 | Edit/Write `.java` | `java/println-warn.js` |
| 9 | Edit/Write `.go` | `go/format.js` |
| 10 | Edit/Write `.go` | `go/vet-check.js` |
| 11 | Edit/Write `.go` | `go/println-warn.js` |
| 12 | Edit/Write `.py` | `python/format.js` |
| 13 | Edit/Write `.py` | `python/type-check.js` |
| 14 | Edit/Write `.py` | `python/print-warn.js` |
| 15 | Edit/Write `.rs` | `rust/format.js` |
| 16 | Edit/Write `.rs` | `rust/println-warn.js` |

### 生命周期 (6 条)

| # | 事件 | 脚本 |
|---|------|------|
| 1 | SessionStart | `lifecycle/session-start.js` |
| 2 | PreCompact | `lifecycle/pre-compact.js` |
| 3 | Stop | `lifecycle/session-end.js` |
| 4 | SessionEnd | `lifecycle/session-end.js` |
| 5 | SessionEnd | `lifecycle/evaluate-session.js` |
| 6 | *(PreToolUse 中)* | `lifecycle/suggest-compact.js` |
