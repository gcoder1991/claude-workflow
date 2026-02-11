# 检查点命令

在工作流中创建或验证检查点，跟踪功能实现进度。

## 用法

`/checkpoint [create|verify|list|clear] [name]`

## 创建检查点

1. 运行 `/verify quick` 确保当前状态干净
2. 记录当前状态快照：
   - Git SHA
   - 测试通过数和覆盖率
   - 构建状态
3. 创建 git tag 标记检查点：`checkpoint/<name>`
4. 追加到检查点日志：

```bash
echo "$(date +%Y-%m-%d-%H:%M) | $CHECKPOINT_NAME | $(git rev-parse --short HEAD) | tests:X/Y | cov:Z%" >> .claude/checkpoints.log
```

## 验证检查点

对比当前状态与指定检查点：

1. 读取检查点日志中的快照数据
2. 运行 `/verify full` 获取当前状态
3. 计算差异并报告：

```
CHECKPOINT COMPARISON: $NAME
============================
Time elapsed:  2h 15m
Files changed: 12 (+8 added, -2 removed)
Tests:    42/45 → 58/60  (+16 passed, +2 new)
Coverage: 78%   → 85%    (+7%)
Build:    [PASS]

Regression: NONE
```

4. 如果覆盖率下降或测试数减少，标记 **REGRESSION WARNING**

## 列出检查点

显示所有检查点：
- 名称 / 时间戳 / Git SHA / 测试数 / 覆盖率

## 典型工作流

```
[开始功能]  → /checkpoint create "feature-start"
    |
[核心实现]  → /checkpoint create "core-done"
    |
[写测试]    → /checkpoint verify "core-done"    ← 确认无回归
    |
[重构]      → /checkpoint create "refactor-done"
    |
[准备 PR]   → /checkpoint verify "feature-start" ← 全量对比
    |
[提交 PR]   → /verify pre-pr                     ← 最终验证
```

## 参数

$ARGUMENTS:
- `create <name>` — 创建检查点
- `verify <name>` — 对比检查点
- `list` — 列出所有检查点
- `clear` — 清理旧检查点（保留最近 5 个）
