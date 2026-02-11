#!/usr/bin/env node
/**
 * PreCompact Hook - 上下文压缩前保存状态
 * 记录压缩事件，标注活跃会话文件
 * 借鉴 OpenClaw: 压缩前蒸馏提示 + flush 统计到 session.md
 */

const fs = require('fs');
const path = require('path');
const { SESSIONS_DIR, ensureDir, dateTimeStr, timeStr, findSessions, logError } = require('./utils');

try {
  ensureDir(SESSIONS_DIR);

  const compactionLog = path.join(SESSIONS_DIR, 'compaction-log.txt');
  const timestamp = dateTimeStr();

  // 记录压缩事件
  fs.appendFileSync(compactionLog, `[${timestamp}] Context compaction triggered\n`);

  // 在活跃会话文件中标注压缩，并保存工具调用统计
  const sessions = findSessions(1);
  if (sessions.length > 0) {
    const active = sessions[0].path;
    const now = timeStr();

    // 读取工具调用统计
    const sessionId = process.env.CLAUDE_SESSION_ID || process.ppid || 'default';
    const stateFile = path.join(require('os').tmpdir(), `claude-compact-state-${sessionId}`);
    let statsInfo = '';
    if (fs.existsSync(stateFile)) {
      try {
        const state = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
        statsInfo = ` | ${state.calls} 次工具调用, ~${Math.round(state.estimatedTokens/1000)}k tokens`;
      } catch {}
    }

    fs.appendFileSync(active, `\n---\n**[Compaction at ${now}]**${statsInfo} - 上下文已压缩\n`);
  }

  // 蒸馏提示 — 引导 Claude 在压缩摘要中保留关键决策
  // 借鉴 OpenClaw: "Distill to memory. Focus on decisions, state changes, lessons, blockers."
  process.stderr.write('[PreCompact] 压缩前状态已保存\n');
  process.stderr.write('[PreCompact] 蒸馏提示: 压缩摘要中请保留以下内容:\n');
  process.stderr.write('[PreCompact]   1. 关键决策和选择理由 (为什么选 A 不选 B)\n');
  process.stderr.write('[PreCompact]   2. 当前任务状态 (已完成/进行中/阻塞)\n');
  process.stderr.write('[PreCompact]   3. 发现的问题和解决方案\n');
  process.stderr.write('[PreCompact]   4. 下一步计划\n');
  process.stderr.write('[PreCompact]   5. 需要记住的文件路径和架构决策\n');
  process.stderr.write('[PreCompact] 如果本次会话无值得保留的内容，可跳过蒸馏\n');

  process.exit(0);
} catch (e) {
  logError('[PreCompact]', e);
  process.exit(0);
}
