# 验证命令

对当前代码库状态执行全面验证，自动检测项目语言。

## 说明

1. **检测项目语言**
   - 存在 `tsconfig.json` / `package.json` → TypeScript/JS
   - 存在 `pom.xml` / `build.gradle` → Java
   - 存在 `go.mod` → Go
   - 存在 `pyproject.toml` / `setup.py` / `requirements.txt` → Python
   - 存在 `Cargo.toml` → Rust

2. **按检测到的语言执行对应检查**（按此顺序）

### 构建检查
| 语言 | 命令 |
|------|------|
| TS/JS | `npm run build` 或 `pnpm build` |
| Java | `mvn compile -q` 或 `gradle compileJava -q` |
| Go | `go build ./...` |
| Python | `python -m py_compile` (主入口) |
| Rust | `cargo check` |

如果失败，报告错误并**停止**。

### 类型/静态检查
| 语言 | 命令 |
|------|------|
| TS/JS | `tsc --noEmit` |
| Java | (编译即类型检查) |
| Go | `go vet ./...` |
| Python | `pyright` 或 `mypy` |
| Rust | `cargo clippy -- -W clippy::all` |

### Lint 检查
| 语言 | 命令 |
|------|------|
| TS/JS | `eslint .` 或 `biome check` |
| Java | `mvn checkstyle:check -q` |
| Go | `golangci-lint run` 或 `staticcheck ./...` |
| Python | `ruff check .` 或 `flake8` |
| Rust | (clippy 已覆盖) |

### 测试套件
| 语言 | 命令 |
|------|------|
| TS/JS | `npm test` 或 `vitest run --coverage` |
| Java | `mvn test -q` 或 `gradle test` |
| Go | `go test -cover ./...` |
| Python | `pytest --cov` |
| Rust | `cargo test` |

### 调试代码审计
| 语言 | 检测目标 |
|------|---------|
| TS/JS | `console.log` |
| Java | `System.out.print` / `.printStackTrace()` |
| Go | `fmt.Println` / `fmt.Printf` |
| Python | `print()` |
| Rust | `println!` / `dbg!` |

### Git 状态
- 未提交的更改
- 自上次提交以来修改的文件

## 输出

```
VERIFICATION: [PASS/FAIL]
Language: TypeScript + Go (auto-detected)

Build:    [OK/FAIL]
Types:    [OK/X errors]
Lint:     [OK/X issues]
Tests:    [X/Y passed, Z% coverage]
Secrets:  [OK/X found]
DebugLog: [OK/X found]

Ready for PR: [YES/NO]
```

如果存在关键问题，列出并提供修复建议。

## 参数

$ARGUMENTS:
- `quick` — 仅构建 + 类型检查
- `full` — 所有检查（默认）
- `pre-commit` — 构建 + 类型 + 调试代码审计 + git status
- `pre-pr` — 完整检查 + 安全扫描（调用对应语言的 security-reviewer agent）
