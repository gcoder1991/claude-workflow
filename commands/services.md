# 多服务编排命令

本地多服务管理，替代 PM2。支持依赖顺序启动、健康检查、tmux 会话管理和日志聚合。

## 用法

`/services [start|stop|status|logs|init] [service-name] [options]`

## 初始化服务配置

`/services init`

1. 扫描项目结构，自动检测可能的服务：
   - `package.json` 中的 `scripts.dev` / `scripts.start`
   - `docker-compose.yml` / `compose.yml` 中的服务定义
   - monorepo 子包（`packages/*/package.json`、`apps/*/package.json`）
   - `Procfile`、`.env` 中的端口配置
2. 生成 `.claude/services.json` 配置文件
3. 用户确认后写入

### 配置文件格式

`.claude/services.json`：

```json
{
  "sessionName": "my-project",
  "services": {
    "db": {
      "cmd": "docker compose up postgres redis",
      "health": "pg_isready -h localhost -p 5432",
      "readyPattern": "database system is ready",
      "port": 5432,
      "order": 1,
      "env": {}
    },
    "api": {
      "cmd": "npm run dev",
      "cwd": "./packages/api",
      "health": "curl -sf http://localhost:3001/health",
      "port": 3001,
      "dependsOn": ["db"],
      "order": 2,
      "env": { "NODE_ENV": "development" }
    },
    "web": {
      "cmd": "npm run dev",
      "cwd": "./packages/web",
      "health": "curl -sf http://localhost:3000",
      "port": 3000,
      "dependsOn": ["api"],
      "order": 3,
      "env": {}
    }
  },
  "healthCheck": {
    "interval": 2,
    "timeout": 30,
    "retries": 15
  }
}
```

字段说明：
- `cmd` — 启动命令
- `cwd` — 工作目录（相对于项目根）
- `health` — 健康检查命令（返回 0 表示就绪）
- `readyPattern` — 日志中匹配此模式视为就绪（备选方案）
- `port` — 服务端口（用于状态显示和 port-offset）
- `dependsOn` — 依赖的服务名列表
- `order` — 启动顺序（同 order 并行启动）
- `env` — 额外环境变量

## 启动服务

`/services start [--port-offset N] [service-name...]`

### 执行流程

1. 读取 `.claude/services.json`
2. 检测 tmux 是否可用（不可用则回退到后台进程 + 日志文件）
3. 拓扑排序 `dependsOn`，按 `order` 分层
4. 逐层启动，同层服务并行：

```bash
# tmux 模式
tmux new-session -d -s $SESSION_NAME
tmux new-window -t $SESSION_NAME -n db "docker compose up postgres redis"
# 健康检查轮询，间隔 2s，最多 30s
while ! pg_isready -h localhost -p 5432 2>/dev/null; do sleep 2; done
tmux new-window -t $SESSION_NAME -n api "cd packages/api && npm run dev"
while ! curl -sf http://localhost:3001/health 2>/dev/null; do sleep 2; done
tmux new-window -t $SESSION_NAME -n web "cd packages/web && npm run dev"
```

5. 每个服务启动后运行健康检查，通过后启动下一层
6. 全部就绪后输出状态摘要

```
SERVICES START: my-project
==========================
[1/3] db      ✅ ready (2.1s)    port:5432
[2/3] api     ✅ ready (3.4s)    port:3001
[3/3] web     ✅ ready (1.8s)    port:3000

All 3 services running in tmux session: my-project
Attach: tmux attach -t my-project
```

### port-offset 模式

用于 Worktree 中启动独立实例，避免端口冲突：

```bash
/services start --port-offset 100
# db:5532, api:3101, web:3100
# 自动设置 PORT 环境变量
```

### 启动单个服务

```bash
/services start api          # 仅启动 api（自动启动其依赖 db）
/services start web --no-deps  # 仅启动 web，不启动依赖
```

## 停止服务

`/services stop [service-name...]`

1. 不指定服务名 → 停止所有服务（**逆序**，先 web → api → db）
2. 指定服务名 → 仅停止该服务（警告如果有其他服务依赖它）
3. 关闭 tmux 会话/窗口

```bash
# 停止所有
/services stop
# → 逆序终止: web → api → db
# → tmux session "my-project" killed

# 停止单个
/services stop api
# → ⚠️ web depends on api, stop it too? [y/n]
```

## 查看状态

`/services status`

```
SERVICES STATUS: my-project
============================
SERVICE  STATUS    PORT   PID     UPTIME   MEM
db       ✅ UP     5432   12345   15m      128MB
api      ✅ UP     3001   12346   14m      256MB
web      ✅ UP     3000   12347   14m      180MB

Session: tmux attach -t my-project
```

检测逻辑：
1. 检查 tmux 会话是否存在
2. 对每个服务运行健康检查命令
3. 通过 `lsof -i :PORT` 获取 PID 和内存信息

## 查看日志

`/services logs [service-name] [--tail N] [--follow]`

```bash
/services logs api             # 查看 api 最近 50 行日志
/services logs api --tail 100  # 查看最近 100 行
/services logs api --follow    # 实时跟踪（tmux capture-pane）
/services logs                 # 聚合所有服务日志（带服务名前缀）
```

实现方式：
- tmux 模式：`tmux capture-pane -t $SESSION:$SERVICE -p`
- 后台进程模式：`tail -n $N .claude/logs/$SERVICE.log`

## 回退方案（无 tmux）

如果 tmux 不可用，自动回退：

1. 使用 `nohup` + 后台进程启动服务
2. PID 记录到 `.claude/services.pid`
3. 日志输出到 `.claude/logs/$SERVICE.log`
4. `stop` 通过 PID 文件发送 SIGTERM
5. `logs` 通过 `tail` 读取日志文件

```bash
# 后台进程模式
nohup sh -c "cd packages/api && npm run dev" > .claude/logs/api.log 2>&1 &
echo $! >> .claude/services.pid
```

## 与 Worktree 联动

```bash
# 场景：在 worktree 中启动独立的开发环境
/git-worktree add feature-x -o
cd ../.zcf/project/feature-x

# 使用 port-offset 避免与主项目端口冲突
/services start --port-offset 100

# 查看所有环境的服务
/services status              # 当前 worktree 的服务
```

## 与其他命令联动

```
/services init               ← 初始化配置
    |
/services start              ← 启动开发环境
    |
[编码实现]
    |
/verify quick                ← 验证构建和类型
    |
/services stop               ← 清理
```

## 参数

$ARGUMENTS:
- `init` — 扫描项目结构，生成 services.json 配置
- `start [name...] [--port-offset N] [--no-deps]` — 启动服务
- `stop [name...]` — 停止服务（逆序）
- `status` — 查看所有服务状态
- `logs [name] [--tail N] [--follow]` — 查看服务日志
