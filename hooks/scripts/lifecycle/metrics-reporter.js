#!/usr/bin/env node
/**
 * Metrics Reporter — 读取 ~/.claude/metrics/ 数据生成报告
 * 供 /doctor 或手动调用: node metrics-reporter.js [days]
 *
 * 功能:
 * 1. 成本汇总（按日/按模型）
 * 2. 智能体调用排行
 * 3. MCP 使用分析（低频建议禁用）
 * 4. 工具调用热力图
 */

const fs = require('fs');
const path = require('path');
const { METRICS_DIR, ensureDir, readJsonSafe } = require('./utils');

const days = parseInt(process.argv[2] || '7', 10);

ensureDir(METRICS_DIR);

// 收集最近 N 天的 metrics 文件
const files = fs.readdirSync(METRICS_DIR)
  .filter(f => f.endsWith('.json'))
  .sort()
  .slice(-days);

if (files.length === 0) {
  console.log('暂无 metrics 数据。工具调用后会自动收集。');
  process.exit(0);
}

const allMetrics = files.map(f => readJsonSafe(path.join(METRICS_DIR, f), null)).filter(Boolean);

console.log(`\n📊 METRICS REPORT (最近 ${files.length} 天)\n${'='.repeat(50)}`);

// 1. 成本汇总
console.log('\n💰 成本估算');
console.log('-'.repeat(40));
let totalUSD = 0;
let totalInputTokens = 0;
let totalOutputTokens = 0;
for (const m of allMetrics) {
  totalUSD += m.costEstimate?.estimatedUSD || 0;
  totalInputTokens += m.costEstimate?.inputTokens || 0;
  totalOutputTokens += m.costEstimate?.outputTokens || 0;
  console.log(`  ${m.date}: ~$${(m.costEstimate?.estimatedUSD || 0).toFixed(3)} (${Math.round((m.costEstimate?.inputTokens || 0)/1000)}k in / ${Math.round((m.costEstimate?.outputTokens || 0)/1000)}k out)`);
}
console.log(`  合计: ~$${totalUSD.toFixed(3)} (${Math.round(totalInputTokens/1000)}k in / ${Math.round(totalOutputTokens/1000)}k out)`);

// 2. 智能体调用排行
const agentAgg = {};
for (const m of allMetrics) {
  for (const [agent, data] of Object.entries(m.agentCalls || {})) {
    if (!agentAgg[agent]) agentAgg[agent] = { count: 0, models: {} };
    agentAgg[agent].count += data.count;
    for (const [model, cnt] of Object.entries(data.models || {})) {
      agentAgg[agent].models[model] = (agentAgg[agent].models[model] || 0) + cnt;
    }
  }
}
if (Object.keys(agentAgg).length > 0) {
  console.log('\n🤖 智能体调用排行');
  console.log('-'.repeat(40));
  const sorted = Object.entries(agentAgg).sort((a, b) => b[1].count - a[1].count);
  for (const [agent, data] of sorted) {
    const modelInfo = Object.entries(data.models).map(([m, c]) => `${m}:${c}`).join(', ');
    console.log(`  ${agent}: ${data.count} 次 (${modelInfo})`);
  }
  // 成本优化建议
  for (const [agent, data] of sorted) {
    if (data.models['opus'] && data.models['opus'] > 5 && data.count > 10) {
      console.log(`  ⚠️  ${agent} 频繁使用 opus (${data.models['opus']} 次), 考虑降级为 haiku/sonnet`);
    }
  }
}

// 3. MCP 使用分析
const mcpAgg = {};
for (const m of allMetrics) {
  for (const [mcp, data] of Object.entries(m.mcpCalls || {})) {
    if (!mcpAgg[mcp]) mcpAgg[mcp] = { count: 0, totalChars: 0 };
    mcpAgg[mcp].count += data.count;
    mcpAgg[mcp].totalChars += data.totalChars;
  }
}
if (Object.keys(mcpAgg).length > 0) {
  console.log('\n🔌 MCP 使用分析');
  console.log('-'.repeat(40));
  const sorted = Object.entries(mcpAgg).sort((a, b) => b[1].count - a[1].count);
  for (const [mcp, data] of sorted) {
    // 提取 server 名
    const server = mcp.split('__')[1] || mcp;
    console.log(`  ${server}: ${data.count} 次, ~${Math.round(data.totalChars/1000)}k chars`);
  }

  // 找出注册但未使用的 MCP（需与 hooks.json 对比，这里简单列低频）
  const lowFreq = sorted.filter(([, d]) => d.count <= 2);
  if (lowFreq.length > 0) {
    console.log(`\n  💡 低频 MCP (≤2 次调用), 考虑在项目级 .claude.json 禁用以节省上下文:`);
    lowFreq.forEach(([mcp]) => {
      const server = mcp.split('__')[1] || mcp;
      console.log(`     - ${server}`);
    });
  }
}

// 4. 工具调用热力图 (Top 10)
const toolAgg = {};
for (const m of allMetrics) {
  for (const [tool, data] of Object.entries(m.toolCalls || {})) {
    if (!toolAgg[tool]) toolAgg[tool] = { count: 0, totalChars: 0 };
    toolAgg[tool].count += data.count;
    toolAgg[tool].totalChars += data.totalChars;
  }
}
if (Object.keys(toolAgg).length > 0) {
  console.log('\n🔧 工具调用 Top 10');
  console.log('-'.repeat(40));
  const sorted = Object.entries(toolAgg).sort((a, b) => b[1].count - a[1].count).slice(0, 10);
  const maxCount = sorted[0]?.[1]?.count || 1;
  for (const [tool, data] of sorted) {
    const bar = '█'.repeat(Math.max(1, Math.round(data.count / maxCount * 20)));
    console.log(`  ${tool.padEnd(25)} ${String(data.count).padStart(4)} ${bar}`);
  }
}

const totalToolCalls = Object.values(toolAgg).reduce((s, t) => s + t.count, 0);
console.log(`\n${'='.repeat(50)}`);
console.log(`总计: ${totalToolCalls} 次工具调用, ${Object.keys(agentAgg).length} 种智能体, ${Object.keys(mcpAgg).length} 种 MCP`);
