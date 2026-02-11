# Git 工作流程

## 提交信息格式

```
<type>: <description>

<optional body>
```

类型：feat, fix, refactor, docs, test, chore, perf, ci

注意：通过 ~/.claude/settings.json 全局禁用了归因。

## 拉取请求工作流程

创建 PR 时：

1. 分析完整的提交历史（不仅仅是最近一次提交）
2. 使用 `git diff [base-branch]...HEAD` 查看所有更改
3. 起草全面的 PR 摘要
4. 包含带有 TODO 的测试计划
5. 如果是新分支，使用 `-u` 标志推送

## 功能实现工作流程

1. **计划** — 识别依赖项和风险，分解为多个阶段
2. **TDD** — 先写测试（RED）→ 实现（GREEN）→ 重构（IMPROVE）
3. **代码审查** — 解决 CRITICAL/HIGH 问题，尽可能修复 MEDIUM
4. **提交** — 详细的提交信息，遵循约定式提交格式

## Worktree 并行开发

当需要同时推进多个功能或在不中断当前工作的情况下处理紧急修复时，使用 Git Worktree。

### 何时使用

* 紧急 hotfix 而当前分支有未完成工作
* 并行开发两个独立功能
* 需要在不同分支间频繁切换对比
* 代码审查时需要本地运行 PR 分支

### 目录结构

```
parent-directory/
├── your-project/            # 主项目（main/master）
└── .zcf/your-project/       # worktree 工作区
    ├── feature-a/           # 功能 A
    ├── feature-b/           # 功能 B
    └── hotfix/              # 紧急修复
```

### 典型流程

```bash
# 1. 紧急修复场景：当前在 feature 分支，需要修复生产 bug
/git-worktree add hotfix -b fix/critical-bug -o
# → 在新 IDE 窗口中修复，不影响当前工作

# 2. 并行功能开发
/git-worktree add feature-b -b feature/new-ui
# → 两个功能各自独立推进

# 3. 迁移未提交的改动到正确分支
/git-worktree migrate feature-b --from main

# 4. 清理完成的 worktree
/git-worktree remove hotfix
/git-worktree prune
```

### 注意事项

* Worktree 共享 `.git` 目录，节省磁盘空间
* 同一分支不能同时被两个 worktree 检出
* `.env` 等环境文件会自动从主项目复制
* 已提交内容跨分支迁移用 `git cherry-pick`，不用 worktree migrate
