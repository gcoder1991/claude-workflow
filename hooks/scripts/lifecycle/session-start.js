#!/usr/bin/env node
/**
 * SessionStart Hook - 加载上一次会话上下文
 * 独立实现，不依赖 ECC 插件
 * 借鉴 OpenClaw: 自动摘要上次未完成任务，减少手动 /sessions load
 */

const { SESSIONS_DIR, LEARNED_DIR, ensureDir, findSessions, logError } = require('./utils');
const { listAliases } = require('./session-aliases');
const fs = require('fs');
const path = require('path');

try {
  ensureDir(SESSIONS_DIR);
  ensureDir(LEARNED_DIR);

  // 查找最近 7 天的会话文件
  const recent = findSessions(7);
  if (recent.length > 0) {
    const latest = recent[0];
    process.stderr.write(`[SessionStart] 找到 ${recent.length} 个近期会话\n`);
    process.stderr.write(`[SessionStart] 最新: ${latest.name}\n`);

    // 自动摘要最近会话的未完成任务
    try {
      const content = fs.readFileSync(latest.path, 'utf8');
      const inProgress = [];
      const lines = content.split('\n');
      let inSection = false;
      for (const line of lines) {
        if (/^###?\s*(In Progress|进行中)/i.test(line)) { inSection = true; continue; }
        if (/^###?\s/.test(line)) { inSection = false; continue; }
        if (inSection && /^- \[ \]/.test(line)) {
          const item = line.replace(/^- \[ \]\s*/, '').trim();
          if (item) inProgress.push(item);
        }
      }
      if (inProgress.length > 0) {
        process.stderr.write(`[SessionStart] 上次未完成 (${inProgress.length}):\n`);
        inProgress.slice(0, 3).forEach(t => process.stderr.write(`[SessionStart]   - ${t}\n`));
        if (inProgress.length > 3) process.stderr.write(`[SessionStart]   ... 还有 ${inProgress.length - 3} 项\n`);
      }
    } catch {}
  }

  // 自动归档 >30 天的会话文件
  try {
    const archiveDir = path.join(SESSIONS_DIR, 'archive');
    const allSessions = findSessions(null); // 全部会话
    const now = Date.now();
    const stale = allSessions.filter(s => (now - s.mtime) / 86400000 > 30);
    if (stale.length > 0) {
      ensureDir(archiveDir);
      let archived = 0;
      for (const s of stale) {
        try {
          const dest = path.join(archiveDir, path.basename(s.path));
          fs.renameSync(s.path, dest);
          archived++;
        } catch {}
      }
      if (archived > 0) {
        process.stderr.write(`[SessionStart] 已归档 ${archived} 个超过 30 天的会话到 sessions/archive/\n`);
      }
    }
  } catch {}

  // 检查已学习的技能
  if (fs.existsSync(LEARNED_DIR)) {
    const skills = fs.readdirSync(LEARNED_DIR).filter(f => f.endsWith('.md'));
    if (skills.length > 0) {
      process.stderr.write(`[SessionStart] ${skills.length} 个已学习技能可用 (${LEARNED_DIR})\n`);
    }
  }

  // 检查会话别名
  const aliases = listAliases({ limit: 5 });
  if (aliases.length > 0) {
    const names = aliases.map(a => a.name).join(', ');
    process.stderr.write(`[SessionStart] ${aliases.length} 个会话别名: ${names}\n`);
    process.stderr.write(`[SessionStart] 使用 /sessions load <alias> 加载历史会话\n`);
  }

  process.exit(0);
} catch (e) {
  logError('[SessionStart]', e);
  process.exit(0);
}
