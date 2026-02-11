# Sessions 命令

管理 Claude Code 会话历史 - 列出、加载、设置别名和编辑存储在 `~/.claude/sessions/` 中的会话。

## 用法

`/sessions [list|load|alias|info|aliases|unalias|cleanup|help] [options]`

## 操作

### 列出会话

显示所有会话及其元数据，支持筛选和分页。

```bash
/sessions                              # List all sessions (default)
/sessions list                         # Same as above
/sessions list --limit 10              # Show 10 sessions
/sessions list --date 2026-02-01       # Filter by date
/sessions list --search abc            # Search by session ID
```

### 加载会话

加载并显示会话内容（通过 ID 或别名）。

```bash
/sessions load <id|alias>             # Load session
/sessions load 2026-02-01             # By date
/sessions load a1b2c3d4               # By short ID
/sessions load my-alias               # By alias name
```

### 创建别名

为会话创建一个易记的别名。

```bash
/sessions alias <id> <name>           # Create alias
/sessions alias 2026-02-01 today-work # Create alias named "today-work"
/sessions alias <id> <name> <title>   # Create alias with title
```

### 移除别名

```bash
/sessions alias --remove <name>        # Remove alias
/sessions unalias <name>               # Same as above
```

### 列出别名

```bash
/sessions aliases                      # List all aliases
```

### 会话信息

```bash
/sessions info <id|alias>              # Show session details
```

### 清理无效别名

```bash
/sessions cleanup                      # Remove aliases pointing to deleted sessions
```

## 实现

本命令使用独立的会话管理库，不依赖任何插件：
- 别名库: `~/.claude/hooks/scripts/lifecycle/session-aliases.js`
- 别名存储: `~/.claude/session-aliases.json`
- 会话目录: `~/.claude/sessions/`

当 Claude 执行 `/sessions` 时，根据子命令调用对应的 Node.js 函数：

```javascript
// 引入独立库
const sa = require(require('os').homedir() + '/.claude/hooks/scripts/lifecycle/session-aliases.js');
```

### list 实现

```javascript
const sessions = sa.findSessionFiles({ limit: 50 });
const aliases = sa.listAliases();
const aliasMap = {};
for (const a of aliases) aliasMap[a.sessionPath] = a.name;

console.log(`Sessions (${sessions.length}):\n`);
console.log('ID        Date        Size     Lines  Alias');
console.log('────────────────────────────────────────────');
for (const s of sessions) {
  const alias = aliasMap[s.filename] || '';
  const stats = sa.getSessionStats(s.path);
  const id = (s.shortId || '(none)').slice(0, 8).padEnd(8);
  console.log(`${id}  ${s.date}  ${sa.formatSize(s.size).padEnd(7)}  ${String(stats.lines).padEnd(5)}  ${alias}`);
}
```

### load 实现

```javascript
const session = sa.getSessionById(id);
if (!session) { console.log('Session not found: ' + id); return; }
const stats = sa.getSessionStats(session.path);
const aliases = sa.getAliasesForSession(session.filename);
console.log('Session: ' + session.filename);
console.log('Path: ' + session.path);
console.log('Lines: ' + stats.lines + '  Completed: ' + stats.completed + '  In Progress: ' + stats.inProgress);
if (aliases.length > 0) console.log('Aliases: ' + aliases.map(a => a.name).join(', '));
console.log('\n' + require('fs').readFileSync(session.path, 'utf8'));
```

### alias 实现

```javascript
const session = sa.getSessionById(sessionId);
if (!session) { console.log('Session not found'); return; }
const result = sa.setAlias(aliasName, session.filename, title);
if (result.success) console.log('✓ Alias created: ' + aliasName + ' → ' + session.filename);
else console.log('✗ Error: ' + result.error);
```

### aliases 实现

```javascript
const aliases = sa.listAliases();
console.log(`Session Aliases (${aliases.length}):\n`);
if (aliases.length === 0) { console.log('No aliases found.'); return; }
console.log('Name          Session File                    Title');
console.log('─────────────────────────────────────────────────────');
for (const a of aliases) {
  const name = a.name.padEnd(12);
  const file = (a.sessionPath.length > 30 ? a.sessionPath.slice(0, 27) + '...' : a.sessionPath).padEnd(30);
  console.log(`${name}  ${file}  ${a.title || ''}`);
}
```

### unalias 实现

```javascript
const result = sa.deleteAlias(aliasName);
if (result.success) console.log('✓ Alias removed: ' + aliasName);
else console.log('✗ Error: ' + result.error);
```

### cleanup 实现

```javascript
const result = sa.cleanupAliases();
console.log(`Checked ${result.checked} aliases, removed ${result.removed.length} invalid.`);
```

## 参数

$ARGUMENTS:

* `list [options]` - 列出会话
  * `--limit <n>` - 最大显示会话数（默认：50）
  * `--date <YYYY-MM-DD>` - 按日期筛选
  * `--search <pattern>` - 在会话 ID 中搜索
* `load <id|alias>` - 加载会话内容
* `alias <id> <name> [title]` - 为会话创建别名
* `alias --remove <name>` - 移除别名
* `unalias <name>` - 与 `--remove` 相同
* `info <id|alias>` - 显示会话统计信息
* `aliases` - 列出所有别名
* `cleanup` - 清理无效别名
* `help` - 显示此帮助信息

## 示例

```bash
# List all sessions
/sessions list

# Create an alias for today's session
/sessions alias 2026-02-11 today

# Load session by alias
/sessions load today

# Show session info
/sessions info today

# Remove alias
/sessions unalias today

# List all aliases
/sessions aliases

# Clean up stale aliases
/sessions cleanup
```

## 备注

* 会话以 Markdown 文件形式存储在 `~/.claude/sessions/`
* 别名存储在 `~/.claude/session-aliases.json`
* 会话 ID 可以缩短（通常前 4-8 个字符就足够唯一）
* 为经常引用的会话使用别名
* 使用 `cleanup` 定期清理指向已删除会话的无效别名
