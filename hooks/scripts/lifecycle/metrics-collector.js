#!/usr/bin/env node
/**
 * 成本感知 + 智能体监控 + MCP 使用分析 — 统一 metrics 收集器
 * 挂载在 PostToolUse，记录每次工具调用的工具名、模型、耗时
 * 数据存储: ~/.claude/metrics/YYYY-MM-DD.json
 */

const fs = require('fs');
const path = require('path');
const { METRICS_DIR, ensureDir, dateStr, logError, readJsonSafe, writeJsonAtomic } = require('./utils');

const TAG = '[Metrics]';

// 模型成本估算 (USD per 1M tokens, input/output)
const MODEL_COSTS = {
  'claude-opus-4-6':    { input: 15, output: 75 },
  'claude-sonnet-4-5':  { input: 3,  output: 15 },
  'claude-haiku-4-5':   { input: 0.8, output: 4 },
  // 默认按 sonnet 估算
  'default':            { input: 3,  output: 15 }
};

let d = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', c => { d += c; });
process.stdin.on('end', () => {
  try {
    ensureDir(METRICS_DIR);
    const input = JSON.parse(d);

    const today = dateStr();
    const metricsFile = path.join(METRICS_DIR, `${today}.json`);
    const metrics = readJsonSafe(metricsFile, {
      date: today,
      toolCalls: {},      // { toolName: { count, totalChars } }
      mcpCalls: {},       // { mcpServer__tool: { count, totalChars } }
      agentCalls: {},     // { agentType: { count, successes, failures } }
      costEstimate: { inputTokens: 0, outputTokens: 0, estimatedUSD: 0 }
    });

    const toolName = input.tool_name || input.tool || 'unknown';
    const inputChars = d.length;
    const estimatedTokens = Math.ceil(inputChars / 3);

    // 1. 工具调用统计
    if (!metrics.toolCalls[toolName]) {
      metrics.toolCalls[toolName] = { count: 0, totalChars: 0 };
    }
    metrics.toolCalls[toolName].count++;
    metrics.toolCalls[toolName].totalChars += inputChars;

    // 2. MCP 调用统计（工具名以 mcp__ 开头）
    if (toolName.startsWith('mcp__')) {
      const mcpKey = toolName;
      if (!metrics.mcpCalls[mcpKey]) {
        metrics.mcpCalls[mcpKey] = { count: 0, totalChars: 0 };
      }
      metrics.mcpCalls[mcpKey].count++;
      metrics.mcpCalls[mcpKey].totalChars += inputChars;
    }

    // 3. 智能体调用统计（Task 工具）
    if (toolName === 'Task') {
      const agentType = input.tool_input?.subagent_type || 'unknown';
      const model = input.tool_input?.model || 'default';
      if (!metrics.agentCalls[agentType]) {
        metrics.agentCalls[agentType] = { count: 0, models: {} };
      }
      metrics.agentCalls[agentType].count++;
      if (!metrics.agentCalls[agentType].models[model]) {
        metrics.agentCalls[agentType].models[model] = 0;
      }
      metrics.agentCalls[agentType].models[model]++;
    }

    // 4. 成本估算
    metrics.costEstimate.inputTokens += estimatedTokens;
    // 输出 token 粗略按输入的 1.5 倍估算
    const estOutputTokens = Math.ceil(estimatedTokens * 1.5);
    metrics.costEstimate.outputTokens += estOutputTokens;

    // 估算当前模型（从环境变量或默认）
    const modelId = process.env.CLAUDE_MODEL_ID || 'default';
    const costs = MODEL_COSTS[modelId] || MODEL_COSTS['default'];
    const inputCost = (metrics.costEstimate.inputTokens / 1000000) * costs.input;
    const outputCost = (metrics.costEstimate.outputTokens / 1000000) * costs.output;
    metrics.costEstimate.estimatedUSD = Math.round((inputCost + outputCost) * 1000) / 1000;

    writeJsonAtomic(metricsFile, metrics);

    // 成本里程碑提醒
    const usd = metrics.costEstimate.estimatedUSD;
    const totalCalls = Object.values(metrics.toolCalls).reduce((s, t) => s + t.count, 0);
    if (totalCalls === 100) {
      process.stderr.write(`${TAG} 今日已达 100 次工具调用, 估算成本 ~$${usd}\n`);
    } else if (totalCalls === 200) {
      process.stderr.write(`${TAG} 今日已达 200 次工具调用, 估算成本 ~$${usd}\n`);
    }

    // 每 50 次 MCP 调用提醒
    const totalMcp = Object.values(metrics.mcpCalls).reduce((s, t) => s + t.count, 0);
    if (totalMcp > 0 && totalMcp % 50 === 0) {
      // 找出最高频的 MCP
      const sorted = Object.entries(metrics.mcpCalls).sort((a, b) => b[1].count - a[1].count);
      const top = sorted[0];
      process.stderr.write(`${TAG} 今日 ${totalMcp} 次 MCP 调用, 最活跃: ${top[0]} (${top[1].count} 次)\n`);
    }

  } catch (e) {
    logError(TAG, e);
  }
  process.stdout.write(d);
});
