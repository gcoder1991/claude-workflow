# Doctor 命令

一键检查 Claude Code 配置健康状态，验证 hooks、脚本、规则、会话和权限的完整性。

借鉴 OpenClaw 的 `openclaw doctor --fix` + `openclaw security audit --deep`。

## 用法

`/doctor [--fix] [--verbose]`

## 检查项

### 1. hooks.json 语法检查

```javascript
const hooksPath = require('os').homedir() + '/.claude/hooks/hooks.json';
try {
  JSON.parse(require('fs').readFileSync(hooksPath, 'utf8'));
  console.log('✅ hooks.json 语法正确');
} catch (e) {
  console.log('❌ hooks.json 语法错误:', e.message);
}
```

### 2. Hook 脚本路径验证

检查 hooks.json 中所有 `command` 引用的脚本文件是否存在：

```javascript
const os = require('os');
const fs = require('fs');
const home = os.homedir();
const hooks = JSON.parse(fs.readFileSync(home + '/.claude/hooks/hooks.json', 'utf8'));
let missing = 0;

for (const [event, entries] of Object.entries(hooks.hooks || {})) {
  for (const entry of entries) {
    for (const hook of entry.hooks || []) {
      if (hook.command) {
        // 提取脚本路径
        const match = hook.command.match(/node\s+["']?([^"'\s]+)/);
        if (match) {
          const scriptPath = match[1].replace('~', home);
          if (!fs.existsSync(scriptPath)) {
            console.log(`❌ [${event}] 脚本不存在: ${scriptPath}`);
            missing++;
          }
        }
      }
    }
  }
}
if (missing === 0) console.log('✅ 所有 hook 脚本路径有效');
```

### 3. 插件依赖检查

检查是否残留 `${CLAUDE_PLUGIN_ROOT}` 引用：

```javascript
const content = require('fs').readFileSync(home + '/.claude/hooks/hooks.json', 'utf8');
if (content.includes('CLAUDE_PLUGIN_ROOT')) {
  console.log('⚠️  hooks.json 中残留 ${CLAUDE_PLUGIN_ROOT} 引用，建议替换为本地路径');
} else {
  console.log('✅ 无外部插件路径依赖');
}
```

### 4. Rules 文件检查

```javascript
const rulesDir = home + '/.claude/rules';
const rules = require('fs').readdirSync(rulesDir).filter(f => f.endsWith('.md'));
console.log(`✅ ${rules.length} 个规则文件: ${rules.join(', ')}`);

// 检查是否有空文件
for (const r of rules) {
  const stat = require('fs').statSync(rulesDir + '/' + r);
  if (stat.size === 0) console.log(`⚠️  空规则文件: ${r}`);
}
```

### 5. 会话目录检查

```javascript
const sessionsDir = home + '/.claude/sessions';
if (require('fs').existsSync(sessionsDir)) {
  const sessions = require('fs').readdirSync(sessionsDir).filter(f => f.endsWith('-session.md'));
  const totalSize = sessions.reduce((sum, f) => {
    return sum + require('fs').statSync(sessionsDir + '/' + f).size;
  }, 0);
  console.log(`✅ ${sessions.length} 个会话文件, 总计 ${(totalSize/1024).toFixed(1)}KB`);

  // 检查陈旧会话 (>30天)
  const now = Date.now();
  const stale = sessions.filter(f => {
    return (now - require('fs').statSync(sessionsDir + '/' + f).mtimeMs) / 86400000 > 30;
  });
  if (stale.length > 0) {
    console.log(`⚠️  ${stale.length} 个会话超过 30 天，考虑清理`);
  }
} else {
  console.log('⚠️  会话目录不存在: ~/.claude/sessions/');
}
```

### 6. 会话别名完整性

```javascript
const aliasPath = home + '/.claude/session-aliases.json';
if (require('fs').existsSync(aliasPath)) {
  try {
    const data = JSON.parse(require('fs').readFileSync(aliasPath, 'utf8'));
    const count = Object.keys(data.aliases || {}).length;
    console.log(`✅ ${count} 个会话别名`);

    // 检查指向不存在会话的无效别名
    let invalid = 0;
    for (const [name, info] of Object.entries(data.aliases || {})) {
      const full = sessionsDir + '/' + info.sessionPath;
      if (!require('fs').existsSync(full)) { invalid++; }
    }
    if (invalid > 0) {
      console.log(`⚠️  ${invalid} 个无效别名 (指向已删除会话)，运行 /sessions cleanup 清理`);
    }
  } catch (e) {
    console.log('❌ session-aliases.json 解析失败:', e.message);
  }
} else {
  console.log('ℹ️  尚无会话别名');
}
```

### 7. Auto Memory 检查

```javascript
const memoryDir = home + '/.claude/projects';
if (require('fs').existsSync(memoryDir)) {
  // 递归查找 MEMORY.md 文件
  const { execSync } = require('child_process');
  try {
    const memFiles = execSync(`find "${memoryDir}" -name "MEMORY.md" -type f`, { encoding: 'utf8' }).trim().split('\n').filter(Boolean);
    console.log(`✅ ${memFiles.length} 个项目 auto memory`);

    // 检查超过 200 行的 MEMORY.md (只有前200行会被加载)
    for (const f of memFiles) {
      const lines = require('fs').readFileSync(f, 'utf8').split('\n').length;
      if (lines > 200) {
        const proj = f.replace(memoryDir + '/', '').replace('/memory/MEMORY.md', '');
        console.log(`⚠️  ${proj}: MEMORY.md 有 ${lines} 行 (仅前 200 行加载，建议拆分到子文件)`);
      }
    }
  } catch {}
} else {
  console.log('ℹ️  尚无项目 auto memory');
}
```

### 8. 权限安全检查

```javascript
const { execSync } = require('child_process');
try {
  const perms = execSync(`stat -f "%A" "${home}/.claude"`, { encoding: 'utf8' }).trim();
  if (perms === '700') {
    console.log('✅ ~/.claude/ 权限安全 (700)');
  } else {
    console.log(`⚠️  ~/.claude/ 权限: ${perms} (建议 700: chmod 700 ~/.claude)`);
  }
} catch {
  console.log('ℹ️  无法检查权限');
}
```

### 9. Agents 完整性

```javascript
const agentsDir = home + '/.claude/agents';
if (require('fs').existsSync(agentsDir)) {
  const agents = require('fs').readdirSync(agentsDir).filter(f => f.endsWith('.md'));
  console.log(`✅ ${agents.length} 个智能体定义`);

  // 检查空文件
  for (const a of agents) {
    const stat = require('fs').statSync(agentsDir + '/' + a);
    if (stat.size === 0) console.log(`⚠️  空智能体文件: ${a}`);
  }
}
```

### 10. 测试套件

```javascript
try {
  const { execSync } = require('child_process');
  const result = execSync('node ~/.claude/hooks/tests/run-all.js', { encoding: 'utf8', timeout: 30000 });
  const match = result.match(/TOTAL: (\d+) passed, (\d+) failed/);
  if (match) {
    const [, passed, failed] = match;
    if (parseInt(failed) === 0) {
      console.log(`✅ 测试套件: ${passed} 通过, 0 失败`);
    } else {
      console.log(`❌ 测试套件: ${passed} 通过, ${failed} 失败`);
    }
  }
} catch (e) {
  console.log('⚠️  测试套件运行失败:', e.message.split('\n')[0]);
}
```

## 输出示例

```
CLAUDE CODE DOCTOR
====================

✅ hooks.json 语法正确
✅ 所有 hook 脚本路径有效
✅ 无外部插件路径依赖
✅ 8 个规则文件: agents.md, coding-style.md, ...
✅ 12 个会话文件, 总计 24.3KB
⚠️  3 个会话超过 30 天，考虑清理
✅ 5 个会话别名
✅ 2 个项目 auto memory
⚠️  my-project: MEMORY.md 有 312 行 (仅前 200 行加载，建议拆分到子文件)
✅ ~/.claude/ 权限安全 (700)
✅ 20 个智能体定义
✅ 测试套件: 76 通过, 0 失败

====================
10 项检查完成: 8 通过, 2 警告, 0 错误
```

## 选项

| 选项 | 说明 |
|------|------|
| `--fix` | 自动修复可修复的问题（清理无效别名、修正权限） |
| `--verbose` | 显示详细检查过程 |

## 参数

$ARGUMENTS:
- 无参数 — 运行全部检查
- `--fix` — 自动修复可修复的问题
- `--verbose` — 显示详细信息
