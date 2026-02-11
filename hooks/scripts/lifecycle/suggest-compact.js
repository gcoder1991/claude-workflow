#!/usr/bin/env node
/**
 * Strategic Compact Suggester (PreToolUse)
 * 双维度感知：工具调用次数 + 累计 token 估算
 *
 * 借鉴 OpenClaw: 40k token 自动 flush 思路
 * 适配 Claude Code: 策略性手动 /compact（逻辑阶段间）
 */

const fs = require('fs');
const path = require('path');
const os = require('os');

try {
  const sessionId = process.env.CLAUDE_SESSION_ID || process.ppid || 'default';
  const stateFile = path.join(os.tmpdir(), `claude-compact-state-${sessionId}`);
  const callThreshold = parseInt(process.env.COMPACT_THRESHOLD || '50', 10);
  const tokenThreshold = parseInt(process.env.COMPACT_TOKEN_THRESHOLD || '40000', 10);

  // 读取或初始化状态
  let state = { calls: 0, estimatedTokens: 0 };
  if (fs.existsSync(stateFile)) {
    try { state = JSON.parse(fs.readFileSync(stateFile, 'utf8')); } catch {}
  }

  state.calls++;

  // 从 stdin 估算本次工具调用的 token 消耗
  let input = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', d => { input += d; });
  process.stdin.on('end', () => {
    // 粗略估算: 1 token ≈ 4 字符 (英文), 1 token ≈ 1.5 字符 (中文混合)
    const charCount = input.length;
    const estimatedNewTokens = Math.ceil(charCount / 3);
    state.estimatedTokens += estimatedNewTokens;

    fs.writeFileSync(stateFile, JSON.stringify(state));

    // 工具调用次数阈值
    if (state.calls === callThreshold) {
      process.stderr.write(`[StrategicCompact] 已达 ${callThreshold} 次工具调用 (~${Math.round(state.estimatedTokens/1000)}k tokens) - 如果正在切换阶段，考虑 /compact\n`);
    }

    // Token 估算阈值 (借鉴 OpenClaw 40k 阈值)
    if (state.estimatedTokens >= tokenThreshold && state.estimatedTokens - estimatedNewTokens < tokenThreshold) {
      process.stderr.write(`[StrategicCompact] 估算已消耗 ~${Math.round(state.estimatedTokens/1000)}k tokens - 建议 /compact 释放上下文空间\n`);
    }

    // 超过阈值后每 25 次提醒
    if (state.calls > callThreshold && state.calls % 25 === 0) {
      process.stderr.write(`[StrategicCompact] ${state.calls} 次调用, ~${Math.round(state.estimatedTokens/1000)}k tokens - 如果上下文陈旧，适合 /compact\n`);
    }

    // 透传 stdin → stdout
    process.stdout.write(input);
    process.exit(0);
  });
} catch (e) {
  require('./utils').logError('[StrategicCompact]', e);
  process.exit(0);
}
