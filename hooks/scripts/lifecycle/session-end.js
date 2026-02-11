#!/usr/bin/env node
/**
 * SessionEnd (Stop) Hook - 会话结束时持久化状态
 * 创建/更新会话日志 markdown 文件
 * 自动从 TaskList 提取已完成/未完成任务
 */

const fs = require('fs');
const path = require('path');
const { SESSIONS_DIR, ensureDir, dateStr, timeStr, sessionId, logError } = require('./utils');

const TAG = '[SessionEnd]';

/**
 * 从 ~/.claude/tasks/ 中查找当前活跃 team 的任务
 * 返回 { completed: string[], inProgress: string[], pending: string[] }
 */
function extractTasks() {
  const result = { completed: [], inProgress: [], pending: [] };
  try {
    const tasksBase = path.join(require('os').homedir(), '.claude', 'tasks');
    if (!fs.existsSync(tasksBase)) return result;

    const teams = fs.readdirSync(tasksBase).filter(f => {
      return fs.statSync(path.join(tasksBase, f)).isDirectory();
    });

    for (const team of teams) {
      const teamDir = path.join(tasksBase, team);
      const files = fs.readdirSync(teamDir).filter(f => f.endsWith('.json'));
      for (const file of files) {
        try {
          const task = JSON.parse(fs.readFileSync(path.join(teamDir, file), 'utf8'));
          const subject = task.subject || task.title || file;
          if (task.status === 'completed') {
            result.completed.push(subject);
          } else if (task.status === 'in_progress') {
            result.inProgress.push(subject);
          } else if (task.status === 'pending') {
            result.pending.push(subject);
          }
        } catch {}
      }
    }
  } catch {}
  return result;
}

/**
 * 脱敏：替换敏感信息
 */
function redact(text) {
  return text
    .replace(/\b(sk-[a-zA-Z0-9_-]{20,})\b/g, '[REDACTED-API-KEY]')
    .replace(/\b(ghp_[a-zA-Z0-9]{36,})\b/g, '[REDACTED-GH-TOKEN]')
    .replace(/\b(Bearer\s+[a-zA-Z0-9._-]{20,})\b/g, 'Bearer [REDACTED]')
    .replace(/-----BEGIN[^-]*PRIVATE KEY-----[\s\S]*?-----END[^-]*PRIVATE KEY-----/g, '[REDACTED-PRIVATE-KEY]');
}

try {
  ensureDir(SESSIONS_DIR);

  const today = dateStr();
  const sid = sessionId();
  const sessionFile = path.join(SESSIONS_DIR, `${today}-${sid}-session.md`);
  const now = timeStr();

  // 提取任务摘要
  const tasks = extractTasks();
  const hasTaskData = tasks.completed.length + tasks.inProgress.length + tasks.pending.length > 0;

  if (fs.existsSync(sessionFile)) {
    let content = fs.readFileSync(sessionFile, 'utf8');
    content = content.replace(/\*\*Last Updated:\*\*.*/, `**Last Updated:** ${now}`);

    // 如果有 TaskList 数据，追加自动摘要
    if (hasTaskData) {
      let summary = '\n---\n**[Auto Summary at ' + now + ']**\n';
      if (tasks.completed.length > 0) {
        summary += '\nCompleted:\n';
        tasks.completed.forEach(t => { summary += `- [x] ${t}\n`; });
      }
      if (tasks.inProgress.length > 0) {
        summary += '\nIn Progress:\n';
        tasks.inProgress.forEach(t => { summary += `- [ ] ${t}\n`; });
      }
      if (tasks.pending.length > 0) {
        summary += '\nPending:\n';
        tasks.pending.forEach(t => { summary += `- [ ] ${t}\n`; });
      }
      content += redact(summary);
    }

    fs.writeFileSync(sessionFile, redact(content));
    process.stderr.write(`${TAG} 已更新会话文件: ${sessionFile}\n`);
  } else {
    // 创建新的会话文件模板
    let completedItems = '- [ ]';
    let inProgressItems = '- [ ]';

    if (hasTaskData) {
      if (tasks.completed.length > 0) {
        completedItems = tasks.completed.map(t => `- [x] ${t}`).join('\n');
      }
      if (tasks.inProgress.length + tasks.pending.length > 0) {
        inProgressItems = [...tasks.inProgress, ...tasks.pending].map(t => `- [ ] ${t}`).join('\n');
      }
    }

    const template = `# Session: ${today}
**Date:** ${today}
**Started:** ${now}
**Last Updated:** ${now}

---

## Current State

[会话上下文]

### Completed
${completedItems}

### In Progress
${inProgressItems}

### Notes for Next Session
-

### Context to Load
\`\`\`
[相关文件]
\`\`\`
`;
    fs.writeFileSync(sessionFile, redact(template));
    process.stderr.write(`${TAG} 已创建会话文件: ${sessionFile}\n`);
  }

  if (hasTaskData) {
    const total = tasks.completed.length + tasks.inProgress.length + tasks.pending.length;
    process.stderr.write(`${TAG} 自动摘要: ${tasks.completed.length} 完成, ${tasks.inProgress.length} 进行中, ${tasks.pending.length} 待办 (共 ${total} 项)\n`);
  }

  process.exit(0);
} catch (e) {
  logError(TAG, e);
  process.exit(0);
}
