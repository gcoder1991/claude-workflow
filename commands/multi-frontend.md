# 前端多服务编排命令

专注于前端开发服务（Dev Server、Storybook、Mock API、测试监控）的编排管理。

## 用法

`/multi-frontend [start|stop|status|init] [options]`

## 初始化

`/multi-frontend init`

自动扫描项目前端基础设施：

1. **Dev Server 检测**
   - `package.json` → `dev`, `start`, `serve` scripts
   - 框架识别：Next.js / Vite / Webpack / Turbopack / Remix
   - Monorepo 子包扫描：`apps/*/package.json`, `packages/*/package.json`

2. **UI 开发工具检测**
   - Storybook (`storybook` script / `.storybook/` 目录)
   - Ladle / Histoire

3. **Mock/代理检测**
   - MSW (`msw/` 目录 / `mockServiceWorker.js`)
   - json-server / Prism / WireMock
   - 代理配置 (`proxy` in package.json / `next.config.js`)

4. **测试监控检测**
   - Vitest / Jest watch 模式
   - Playwright UI 模式
   - Cypress

5. 生成 `.claude/frontend-services.json`

### 配置格式

```json
{
  "sessionName": "myapp-frontend",
  "services": {
    "web": {
      "type": "dev-server",
      "cmd": "npm run dev",
      "cwd": "./apps/web",
      "health": "curl -sf http://localhost:3000",
      "port": 3000,
      "framework": "next",
      "order": 1
    },
    "storybook": {
      "type": "storybook",
      "cmd": "npm run storybook",
      "cwd": "./packages/ui",
      "health": "curl -sf http://localhost:6006",
      "port": 6006,
      "order": 1
    },
    "mock-api": {
      "type": "mock",
      "cmd": "npx json-server db.json --port 3100",
      "health": "curl -sf http://localhost:3100",
      "port": 3100,
      "order": 1
    },
    "test-watch": {
      "type": "test",
      "cmd": "npx vitest --watch",
      "cwd": "./apps/web",
      "order": 2,
      "optional": true
    }
  },
  "healthCheck": {
    "interval": 1,
    "timeout": 30,
    "retries": 15
  }
}
```

## 启动

`/multi-frontend start [--no-test] [--storybook] [--mock]`

### 启动模式

```
默认模式:     web (dev server only)
--storybook:  web + storybook
--mock:       web + mock-api
--all:        web + storybook + mock-api + test-watch
--no-test:    排除 test-watch
```

### 选项

| 选项 | 说明 |
|------|------|
| `--all` | 启动所有前端服务 |
| `--storybook` | 包含 Storybook |
| `--mock` | 包含 Mock API 服务 |
| `--no-test` | 排除测试监控 |
| `--port-offset N` | 端口偏移（Worktree 联动） |
| `--only <service>` | 仅启动指定服务 |

### 输出

```
FRONTEND SERVICES: myapp-frontend
===================================
[1/3] web        ✅ ready (2.1s)   port:3000   Next.js 15
[1/3] storybook  ✅ ready (4.2s)   port:6006   Storybook 8
[1/3] mock-api   ✅ ready (0.5s)   port:3100   json-server

All 3 services running. Session: tmux attach -t myapp-frontend

Quick links:
  App:       http://localhost:3000
  Storybook: http://localhost:6006
  Mock API:  http://localhost:3100
```

## 停止

`/multi-frontend stop [service-name]`

停止所有前端服务，清理 tmux 会话。

## 状态

`/multi-frontend status`

```
FRONTEND STATUS: myapp-frontend
=================================
SERVICE     TYPE         STATUS    PORT   FRAMEWORK
web         dev-server   ✅ UP     3000   Next.js 15
storybook   storybook    ✅ UP     6006   Storybook 8
mock-api    mock         ✅ UP     3100   json-server
test-watch  test         ⏸ IDLE   —      Vitest

HMR: active | Bundle size: 1.2MB | Modules: 342
```

## 常见场景

### 纯前端开发

```bash
/multi-frontend start                # 仅 dev server
```

### 组件开发

```bash
/multi-frontend start --storybook    # dev server + storybook
```

### 全栈联调（无后端）

```bash
/multi-frontend start --mock         # dev server + mock API
```

### 完整开发环境

```bash
/multi-backend start                 # 先启动后端
/multi-frontend start --all          # 再启动全部前端
```

## 与 /services 和 /multi-backend 的关系

```
/services          ← 通用服务编排（任意服务）
/multi-backend     ← 后端专用（数据库、API、队列）
/multi-frontend    ← 前端专用（Dev Server、Storybook、Mock）
```

三者可以独立使用，也可以组合：
- 小项目：用 `/services` 即可
- 全栈项目：`/multi-backend start` + `/multi-frontend start`
- 纯前端：`/multi-frontend start --mock`

## 参数

$ARGUMENTS:
- `init` — 扫描项目前端基础设施，生成配置
- `start [--all] [--storybook] [--mock] [--no-test] [--port-offset N]` — 启动前端服务
- `stop [service-name]` — 停止前端服务
- `status` — 查看前端服务状态
