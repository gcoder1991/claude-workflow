# 后端多服务编排命令

专注于后端服务（API、数据库、消息队列、缓存）的编排管理。

## 用法

`/multi-backend [start|stop|status|init] [options]`

## 初始化

`/multi-backend init`

自动扫描项目后端基础设施：

1. **数据库检测**
   - `docker-compose.yml` → PostgreSQL, MySQL, MongoDB, Redis
   - `.env` → `DATABASE_URL`, `REDIS_URL` 等连接字符串
   - `prisma/schema.prisma` / `drizzle.config.ts` → ORM 配置

2. **API 服务检测**
   - `package.json` scripts → `dev:api`, `start:server`
   - `go.mod` → Go API 服务
   - `pom.xml` / `build.gradle` → Spring Boot 服务
   - `pyproject.toml` + `manage.py` → Django/FastAPI 服务

3. **队列/缓存检测**
   - RabbitMQ, Kafka, Redis, Memcached
   - Bull/BullMQ worker 进程

4. 生成 `.claude/backend-services.json`

### 配置格式

```json
{
  "sessionName": "myapp-backend",
  "services": {
    "postgres": {
      "type": "database",
      "cmd": "docker compose up -d postgres",
      "health": "pg_isready -h localhost -p 5432",
      "port": 5432,
      "order": 1
    },
    "redis": {
      "type": "cache",
      "cmd": "docker compose up -d redis",
      "health": "redis-cli ping",
      "port": 6379,
      "order": 1
    },
    "api": {
      "type": "api",
      "cmd": "npm run dev:api",
      "cwd": "./packages/api",
      "health": "curl -sf http://localhost:3001/health",
      "port": 3001,
      "dependsOn": ["postgres", "redis"],
      "order": 2
    },
    "worker": {
      "type": "worker",
      "cmd": "npm run worker",
      "cwd": "./packages/worker",
      "dependsOn": ["redis"],
      "order": 2
    }
  },
  "healthCheck": {
    "interval": 2,
    "timeout": 60,
    "retries": 30
  }
}
```

## 启动

`/multi-backend start [--migrate] [--seed]`

### 启动顺序

```
Layer 1 (并行): postgres + redis     ← 基础设施
    ↓ 健康检查通过
Layer 2 (可选): migrations + seeds   ← 数据初始化
    ↓
Layer 3 (并行): api + worker         ← 应用服务
```

### 选项

| 选项 | 说明 |
|------|------|
| `--migrate` | 启动后运行数据库迁移 |
| `--seed` | 迁移后填充种子数据 |
| `--port-offset N` | 端口偏移（Worktree 联动） |
| `--skip <service>` | 跳过指定服务 |
| `--only <service>` | 仅启动指定服务及其依赖 |

### 迁移命令自动检测

| 框架 | 迁移命令 | 种子命令 |
|------|---------|---------|
| Prisma | `npx prisma migrate dev` | `npx prisma db seed` |
| Drizzle | `npx drizzle-kit push` | - |
| TypeORM | `npx typeorm migration:run` | - |
| Django | `python manage.py migrate` | `python manage.py loaddata` |
| Spring | `mvn flyway:migrate` | - |
| Go (goose) | `goose up` | - |

### 输出

```
BACKEND SERVICES: myapp-backend
================================
[1/4] postgres  ✅ ready (1.2s)   port:5432   type:database
[1/4] redis     ✅ ready (0.3s)   port:6379   type:cache
[2/4] migrate   ✅ done  (2.1s)   applied: 3 migrations
[3/4] api       ✅ ready (3.4s)   port:3001   type:api
[3/4] worker    ✅ ready (1.8s)              type:worker

All 4 services running. Session: tmux attach -t myapp-backend
```

## 停止

`/multi-backend stop [service-name]`

逆序停止：应用层 → 数据库层。Docker 容器使用 `docker compose stop`。

## 状态

`/multi-backend status`

```
BACKEND STATUS: myapp-backend
==============================
SERVICE    TYPE       STATUS    PORT   CONNECTIONS
postgres   database   ✅ UP     5432   12 active
redis      cache      ✅ UP     6379   8 clients
api        api        ✅ UP     3001   —
worker     worker     ✅ UP     —      3 jobs processing

Database: 42 tables, last migration: 2026-02-11
```

## 与 /services 的关系

`/multi-backend` 是 `/services` 的**后端专用增强版**：
- 自动识别后端服务类型（database/cache/api/worker）
- 内置 `--migrate` 和 `--seed` 支持
- 数据库连接数和队列状态监控
- Docker compose 深度集成

## 参数

$ARGUMENTS:
- `init` — 扫描项目后端基础设施，生成配置
- `start [--migrate] [--seed] [--port-offset N]` — 启动后端服务
- `stop [service-name]` — 停止后端服务
- `status` — 查看后端服务状态
