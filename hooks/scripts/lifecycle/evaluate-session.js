#!/usr/bin/env node
/**
 * Evaluate Session Hook (Stop) - 评估会话是否值得提取模式
 * 检查 CLAUDE_TRANSCRIPT_PATH 中的消息数量
 * 超过阈值时提示提取可复用模式
 */

const fs = require('fs');
const { LEARNED_DIR, ensureDir, logError } = require('./utils');

try {
  ensureDir(LEARNED_DIR);

  const transcriptPath = process.env.CLAUDE_TRANSCRIPT_PATH;
  if (!transcriptPath || !fs.existsSync(transcriptPath)) {
    process.exit(0);
  }

  const minMessages = parseInt(process.env.MIN_SESSION_LENGTH || '10', 10);

  // 统计用户消息数
  const content = fs.readFileSync(transcriptPath, 'utf8');
  const msgCount = (content.match(/"type":"user"/g) || []).length;

  if (msgCount < minMessages) {
    process.stderr.write(`[Evaluate] 会话较短 (${msgCount} 条消息)，跳过\n`);
    process.exit(0);
  }

  process.stderr.write(`[Evaluate] 会话包含 ${msgCount} 条消息 - 建议提取可复用模式\n`);
  process.stderr.write(`[Evaluate] 技能保存目录: ${LEARNED_DIR}\n`);

  process.exit(0);
} catch (e) {
  logError('[Evaluate]', e);
  process.exit(0);
}
