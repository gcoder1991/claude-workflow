# Eval 命令

评估驱动开发（EDD）— 像 TDD 写测试一样，先定义评估标准再编码。

## 用法

`/eval [define|check|report|list|clean] [feature-name]`

## 定义评估

`/eval define feature-name`

1. 自动检测项目语言
2. 创建 `.claude/evals/feature-name.md`：

```markdown
## EVAL: feature-name
Created: $(date)
Language: TypeScript + Go (auto-detected)

### 能力评估（新功能能做什么）
- [ ] [能力 1]
- [ ] [能力 2]

### 回归评估（旧功能不能坏）
- [ ] [现有行为 1 仍然正常]
- [ ] [现有行为 2 仍然正常]

### 成功标准
- 能力评估 pass@3 > 90%
- 回归评估 pass^3 = 100%

### Grader 类型
- code: 可用命令自动验证的
- model: 需要 AI 判断的（开放式输出质量）
- human: 需要人工确认的（安全、UX）
```

3. 自动创建 `/checkpoint create "eval-{feature-name}-start"` 作为基线

## 检查评估

`/eval check feature-name`

1. 读取评估定义
2. **Code Grader** — 按检测到的语言运行对应命令：

| 检查项 | TS/JS | Java | Go | Python | Rust |
|-------|-------|------|----|--------|------|
| 构建 | `npm run build` | `mvn compile -q` | `go build ./...` | `python -m py_compile` | `cargo check` |
| 类型 | `tsc --noEmit` | (编译即检查) | `go vet ./...` | `pyright` | `cargo clippy` |
| 测试 | `npm test` | `mvn test -q` | `go test ./...` | `pytest` | `cargo test` |

3. **Model Grader** — 对代码质量、架构合理性等开放式标准用 AI 评判
4. **Human Grader** — 标记需要人工确认的项（安全审查、UX）
5. 记录结果到 `.claude/evals/feature-name.log`
6. 输出：

```
EVAL CHECK: feature-name
========================
Capability: 3/5 passing (pass@1: 60%, pass@3: 100%)
Regression: 4/4 passing (pass^3: 100%)
Human:      1 pending review
Status:     IN PROGRESS
```

## 报告评估

`/eval report feature-name`

```
EVAL REPORT: feature-name
=========================
Generated: 2026-02-11
Language:  TypeScript + Go

CAPABILITY EVALS
────────────────
[用户注册]:     PASS (pass@1)    [code grader]
[邮箱验证]:     PASS (pass@2)    [code grader] - 重试1次
[密码强度]:     PASS (pass@1)    [model grader]
[会话持久化]:   FAIL             [code grader] - 见注释

REGRESSION EVALS
────────────────
[登录流程]:     PASS  [code grader]
[API 响应格式]: PASS  [code grader]
[数据库兼容]:   PASS  [code grader]

METRICS
───────
Capability pass@1: 75% (3/4)
Capability pass@3: 75% (3/4)
Regression pass^3: 100% (3/3)

CHECKPOINT COMPARISON
─────────────────────
vs eval-feature-name-start:
  Files changed: 12
  Tests: 42 → 58 (+16)
  Coverage: 78% → 85% (+7%)

RECOMMENDATION
──────────────
[NEEDS WORK] - 会话持久化未通过
```

## 与 /verify 和 /checkpoint 联动

```
/eval define auth        ← 定义评估标准 + 自动创建 checkpoint
    |
[编码实现]
    |
/eval check auth         ← 运行评估（内部调用 /verify 的检查命令）
    |
[修复问题]
    |
/eval report auth        ← 生成报告（内部对比 checkpoint 基线）
    |
/verify pre-pr           ← 最终验证
```

## pass@k 指标说明

- **pass@k**：k 次尝试中至少成功 1 次。`pass@3 > 90%` = 3 次内成功概率 > 90%
- **pass^k**：k 次连续全部成功。`pass^3 = 100%` = 连续 3 次全过，用于回归测试

## 参数

$ARGUMENTS:
- `define <name>` — 创建评估定义 + 基线 checkpoint
- `check <name>` — 运行评估
- `report <name>` — 生成报告（含 checkpoint 对比）
- `list` — 显示所有评估及状态
- `clean` — 清理旧日志（保留最近 10 次）
