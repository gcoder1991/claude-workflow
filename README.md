# Claude Code Workflow

一套完整的 Claude Code 工作流配置，包含 Hook 脚本、命令、智能体和规则，零插件依赖，覆盖 5 种编程语言。

## 统计

| 模块 | 数量 | 说明 |
|------|------|------|
| Hook 脚本 | 31 | 自动格式化、编译检查、调试代码警告、生命周期管理 |
| 命令 | 36 | TDD、代码审查、构建修复、Git 工作流等 |
| 智能体 | 24 | 多语言代码审查、安全分析、性能调优等 |
| 规则 | 8 | 编码风格、安全、测试、Git 工作流等 |
| 测试 | 5 | 单元测试 + 集成测试 |

## 语言覆盖

| 能力 | TypeScript/JS | Java | Go | Python | Rust |
|------|:---:|:---:|:---:|:---:|:---:|
| 自动格式化 | prettier | google-java-format | gofmt | ruff/black | rustfmt |
| 编译/类型检查 | tsc | mvn compile | go vet | pyright | - |
| 调试代码警告 | console.log | println | fmt.Println | print() | println!/dbg! |
| 代码审查智能体 | code-reviewer | java-reviewer | go-reviewer | python-reviewer | rust-reviewer |
| TDD 智能体 | ts-tdd-guide | java-tdd-guide | - | - | - |
| 安全审查智能体 | ts-security-reviewer | java-security-reviewer | - | - | - |

## 快速安装

```bash
# 克隆仓库
git clone <your-repo-url> claude-workflow
cd claude-workflow

# 一键全装
./install.sh --all

# 或交互式选择模块
./install.sh

# 开发者模式（符号链接，仓库更新自动生效）
./install.sh --link --all

# 预览安装操作
./install.sh --dry-run --all
```

## 模块说明

### Hooks（31 个脚本）

Hook 脚本在 Claude Code 工具调用前后自动执行：

| 目录 | 脚本数 | 功能 |
|------|--------|------|
| `lifecycle/` | 10 | 会话管理、指标收集、压缩建议、任务追踪 |
| `pre/` | 4 | 阻止危险操作、Git push 审查、tmux 提醒 |
| `ts/` | 5 | prettier 格式化、tsc 类型检查、console.log 警告 |
| `java/` | 3 | 格式化、编译检查、println 警告 |
| `go/` | 3 | gofmt 格式化、go vet 检查、Println 警告 |
| `python/` | 3 | ruff/black 格式化、pyright 类型检查、print 警告 |
| `rust/` | 3 | rustfmt 格式化、println!/dbg! 警告 |

### Commands（36 个命令）

以 `/command` 形式调用的快捷命令，包括：

- **开发流程**: `/tdd`, `/plan`, `/verify`, `/code-review`
- **构建修复**: `/ts-build-fix`, `/go-build`, `/refactor-clean`
- **Git 工作流**: `/zcf:git-commit`, `/zcf:git-worktree`, `/zcf:git-rollback`
- **文档与测试**: `/update-docs`, `/update-codemaps`, `/test-coverage`, `/e2e`
- **学习与进化**: `/learn`, `/evolve`, `/eval`

### Agents（24 个智能体）

自动触发的专业智能体：

- **通用**: planner, architect, code-reviewer
- **Java**: spring-expert, tdd-guide, reviewer, security-reviewer, build-resolver, performance-tuner
- **TypeScript**: tdd-guide, build-error-resolver, security-reviewer, doc-updater, e2e-runner, refactor-cleaner
- **Go**: reviewer, build-resolver
- **Python**: reviewer
- **Rust**: reviewer
- **数据库**: postgres-database-reviewer

### Rules（8 个规则）

全局编码规则：

| 规则 | 内容 |
|------|------|
| `coding-style.md` | 不可变性、文件组织、错误处理 |
| `security.md` | 密钥管理、输入验证、Prompt 注入防御 |
| `testing.md` | TDD 工作流、80% 覆盖率要求 |
| `git-workflow.md` | Conventional Commits、Worktree 并行开发 |
| `performance.md` | 模型选择策略、上下文管理、子代理并发 |
| `agents.md` | 智能体编排和自动触发规则 |
| `patterns.md` | API 响应、自定义 Hooks、仓库模式 |
| `hooks.md` | Hook 系统架构和脚本协议 |

## 前置依赖

**必需：**
- Node.js 18+
- Claude Code CLI

**可选（按语言）：**
- TypeScript/JS: prettier
- Java: google-java-format 或 spotless, Maven/Gradle
- Go: gofmt (Go 自带), go vet
- Python: ruff 或 black, pyright
- Rust: rustfmt (Rust 自带)

## 卸载

```bash
# 从备份恢复
./uninstall.sh

# 列出可用备份
./uninstall.sh --list

# 删除工作流文件（不恢复）
./uninstall.sh --clean

# 从指定备份恢复
./uninstall.sh --backup ~/.claude/backup-20250211_120000/
```

## 自定义

### 添加新语言的 Hook

1. 在 `hooks/scripts/` 下创建新目录（如 `ruby/`）
2. 参考现有脚本编写 `format.js`、`warn.js` 等
3. 在 `hooks/hooks.json` 中注册新 Hook
4. 脚本协议：stdin 读 JSON → 业务逻辑 → stdout 输出原始 JSON

### 添加新命令

在 `commands/` 下创建 `.md` 文件，使用 `/command-name` 调用。

### 添加新智能体

在 `agents/` 下创建 `.md` 文件，定义智能体的 tools、描述和触发条件。

## 目录结构

```
claude-workflow/
├── install.sh                 ← 交互式安装脚本
├── uninstall.sh               ← 卸载脚本
├── README.md                  ← 本文件
├── .gitignore
├── hooks/
│   ├── hooks.json             ← Hook 注册表
│   └── scripts/               ← 31 个脚本
│       ├── lifecycle/         ← 10 文件
│       ├── pre/               ← 4 文件
│       ├── ts/                ← 5 文件
│       ├── java/              ← 3 文件
│       ├── go/                ← 3 文件
│       ├── python/            ← 3 文件
│       └── rust/              ← 3 文件
├── tests/                     ← 测试文件
├── commands/                  ← 36 个命令
│   └── zcf/                   ← 8 个 zcf 命令
├── agents/                    ← 24 个智能体
│   └── zcf/                   ← 4 个 zcf 智能体
├── rules/                     ← 8 个规则文件
└── docs/
    └── workflow-overview.md   ← 工作流完整描述
```

## License

MIT
