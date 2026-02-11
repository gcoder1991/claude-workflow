# 智能体编排

## 可用智能体

位于 `~/.claude/agents/` 中：

### 通用智能体

| 智能体 | 用途 | 使用时机 |
|-------|---------|-------------|
| planner | 实现规划 | 复杂功能、重构 |
| architect | 系统设计 | 架构决策 |
| code-reviewer | 代码审查 | 编写或修改代码后 |

### TypeScript / 前端智能体

| 智能体 | 用途 | 使用时机 |
|-------|---------|-------------|
| ts-tdd-guide | TS 测试驱动开发 | TS/JS 新功能、错误修复 |
| ts-build-error-resolver | TS 构建错误修复 | TypeScript 构建失败时 |
| ts-security-reviewer | TS 安全分析 | TS/JS 代码处理用户输入、认证、API 端点时 |
| ts-doc-updater | 文档和代码地图 | 更新代码地图和文档时 |
| ts-e2e-runner (e2e-runner) | 端到端测试 | 关键用户流程（Playwright） |
| ts-refactor-cleaner (refactor-cleaner) | 清理死代码 | 代码维护、移除未使用代码 |

### Java 智能体

| 智能体 | 用途 | 使用时机 |
|-------|---------|-------------|
| java-spring-expert | Spring Boot/Cloud 专家 | Spring 应用开发、微服务配置 |
| java-tdd-guide | Java 测试驱动开发 | Java 新功能、错误修复 |
| java-reviewer | Java 代码审查 | Java 代码更改后（必须使用） |
| java-security-reviewer | Java 安全分析 | Java 代码处理用户输入、认证时 |
| java-build-resolver | Java 构建错误修复 | Maven/Gradle 构建失败时 |
| java-performance-tuner | Java 性能调优 | JVM 调优、GC 分析、内存泄漏 |

### Go 智能体

| 智能体 | 用途 | 使用时机 |
|-------|---------|-------------|
| go-reviewer | Go 代码审查 | Go 代码更改后（必须使用） |
| go-build-resolver | Go 构建错误修复 | Go 构建、vet 失败时 |

### Python 智能体

| 智能体 | 用途 | 使用时机 |
|-------|---------|-------------|
| python-reviewer | Python 代码审查 | Python 代码变更后（必须使用） |

### Rust 智能体

| 智能体 | 用途 | 使用时机 |
|-------|---------|-------------|
| rust-reviewer | Rust 代码审查 | Rust 代码更改后（必须使用） |

### 数据库智能体

| 智能体 | 用途 | 使用时机 |
|-------|---------|-------------|
| postgres-database-reviewer | PostgreSQL 专家 | SQL 编写、模式设计、数据库性能排查 |

## 自动触发规则

无需用户提示，根据上下文自动选择对应语言的智能体：

| 文件类型 | 代码审查 | TDD | 构建修复 | 安全审查 |
|---------|---------|-----|---------|---------|
| `.ts/.tsx/.js` | code-reviewer | ts-tdd-guide | ts-build-error-resolver | ts-security-reviewer |
| `.java` | java-reviewer | java-tdd-guide | java-build-resolver | java-security-reviewer |
| `.go` | go-reviewer | - | go-build-resolver | - |
| `.py` | python-reviewer | - | - | - |
| `.rs` | rust-reviewer | - | - | - |
| `.sql` | postgres-database-reviewer | - | - | - |

其他自动触发：
* 复杂功能请求 → **planner**
* 架构决策 → **architect**

## 并行任务执行

对于独立操作，**始终**使用并行任务执行：

```markdown
# GOOD: Parallel execution
Launch 3 agents in parallel:
1. Agent 1: Security analysis of auth.ts
2. Agent 2: Performance review of cache system
3. Agent 3: Type checking of utils.ts

# BAD: Sequential when unnecessary
First agent 1, then agent 2, then agent 3
```

## 多视角分析

对于复杂问题，使用拆分角色的子智能体：

* 事实审查员
* 高级工程师
* 安全专家
* 一致性审查员
* 冗余检查器
