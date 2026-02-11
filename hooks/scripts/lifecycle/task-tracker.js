#!/usr/bin/env node
/**
 * 跨会话任务追踪器
 * 持久化大型任务的进度，跨多次会话保留
 * 存储: ~/.claude/task-tracker.json
 *
 * 用法:
 *   node task-tracker.js add "任务名" "描述"
 *   node task-tracker.js update <id> <status> ["备注"]
 *   node task-tracker.js list [--active|--all]
 *   node task-tracker.js report
 *   node task-tracker.js cleanup [days]
 */

const fs = require('fs');
const { TASK_TRACKER_FILE, dateTimeStr, readJsonSafe, writeJsonAtomic, logError } = require('./utils');

const TAG = '[TaskTracker]';

function loadTracker() {
  return readJsonSafe(TASK_TRACKER_FILE, {
    version: 1,
    tasks: [],
    nextId: 1
  });
}

function saveTracker(data) {
  writeJsonAtomic(TASK_TRACKER_FILE, data);
}

function addTask(name, description) {
  const tracker = loadTracker();
  const task = {
    id: tracker.nextId++,
    name,
    description: description || '',
    status: 'active',          // active | paused | completed | abandoned
    createdAt: dateTimeStr(),
    updatedAt: dateTimeStr(),
    sessions: [],              // 关联的会话记录
    checkpoints: [],           // 进度检查点
    totalSessions: 0
  };
  tracker.tasks.push(task);
  saveTracker(tracker);
  console.log(`✅ 任务 #${task.id} 已创建: ${name}`);
  return task;
}

function updateTask(id, status, note) {
  const tracker = loadTracker();
  const task = tracker.tasks.find(t => t.id === parseInt(id));
  if (!task) {
    console.log(`❌ 任务 #${id} 不存在`);
    return;
  }

  const validStatuses = ['active', 'paused', 'completed', 'abandoned'];
  if (!validStatuses.includes(status)) {
    console.log(`❌ 无效状态: ${status} (可选: ${validStatuses.join(', ')})`);
    return;
  }

  task.status = status;
  task.updatedAt = dateTimeStr();
  if (note) {
    task.checkpoints.push({
      time: dateTimeStr(),
      status,
      note
    });
  }
  saveTracker(tracker);
  console.log(`✅ 任务 #${id} 状态更新为: ${status}${note ? ' — ' + note : ''}`);
}

function recordSession(taskId, sessionInfo) {
  const tracker = loadTracker();
  const task = tracker.tasks.find(t => t.id === parseInt(taskId));
  if (!task) return;

  task.sessions.push({
    time: dateTimeStr(),
    ...sessionInfo
  });
  task.totalSessions++;
  task.updatedAt = dateTimeStr();
  saveTracker(tracker);
}

function listTasks(filter) {
  const tracker = loadTracker();
  let tasks = tracker.tasks;

  if (filter === '--active') {
    tasks = tasks.filter(t => t.status === 'active' || t.status === 'paused');
  } else if (filter !== '--all') {
    // 默认显示非 abandoned 的
    tasks = tasks.filter(t => t.status !== 'abandoned');
  }

  if (tasks.length === 0) {
    console.log('暂无跨会话任务。使用 add 命令创建。');
    return;
  }

  const statusIcons = { active: '🔵', paused: '⏸️ ', completed: '✅', abandoned: '❌' };

  console.log(`\n跨会话任务追踪 (${tasks.length} 项)\n${'─'.repeat(50)}`);
  for (const t of tasks) {
    const icon = statusIcons[t.status] || '  ';
    const sessions = t.totalSessions > 0 ? ` [${t.totalSessions} 个会话]` : '';
    const checkpoints = t.checkpoints.length > 0 ? ` [${t.checkpoints.length} 个检查点]` : '';
    console.log(`${icon} #${t.id} ${t.name} — ${t.status}${sessions}${checkpoints}`);
    if (t.description) console.log(`     ${t.description}`);
    if (t.checkpoints.length > 0) {
      const latest = t.checkpoints[t.checkpoints.length - 1];
      console.log(`     最新: [${latest.time}] ${latest.note}`);
    }
    console.log(`     创建: ${t.createdAt} | 更新: ${t.updatedAt}`);
  }
}

function report() {
  const tracker = loadTracker();
  const tasks = tracker.tasks;

  const byStatus = {};
  for (const t of tasks) {
    byStatus[t.status] = (byStatus[t.status] || 0) + 1;
  }

  console.log(`\n📋 任务追踪报告\n${'─'.repeat(40)}`);
  console.log(`总任务数: ${tasks.length}`);
  for (const [status, count] of Object.entries(byStatus)) {
    console.log(`  ${status}: ${count}`);
  }

  const totalSessions = tasks.reduce((s, t) => s + t.totalSessions, 0);
  const totalCheckpoints = tasks.reduce((s, t) => s + t.checkpoints.length, 0);
  console.log(`总会话数: ${totalSessions}`);
  console.log(`总检查点: ${totalCheckpoints}`);

  // 长期未更新的活跃任务
  const now = Date.now();
  const stale = tasks.filter(t => {
    if (t.status !== 'active') return false;
    const updated = new Date(t.updatedAt.replace(' ', 'T')).getTime();
    return (now - updated) / 86400000 > 7;
  });
  if (stale.length > 0) {
    console.log(`\n⚠️  ${stale.length} 个活跃任务超过 7 天未更新:`);
    stale.forEach(t => console.log(`   #${t.id} ${t.name} (最后更新: ${t.updatedAt})`));
  }
}

function cleanup(days) {
  const maxAge = parseInt(days || '30', 10);
  const tracker = loadTracker();
  const now = Date.now();
  const before = tracker.tasks.length;

  tracker.tasks = tracker.tasks.filter(t => {
    if (t.status === 'active' || t.status === 'paused') return true;
    const updated = new Date(t.updatedAt.replace(' ', 'T')).getTime();
    return (now - updated) / 86400000 <= maxAge;
  });

  const removed = before - tracker.tasks.length;
  if (removed > 0) {
    saveTracker(tracker);
    console.log(`✅ 已清理 ${removed} 个已完成/废弃的过期任务 (>${maxAge} 天)`);
  } else {
    console.log('无需清理。');
  }
}

// CLI 入口
const [,, cmd, ...args] = process.argv;

try {
  switch (cmd) {
    case 'add':
      addTask(args[0] || '未命名任务', args[1]);
      break;
    case 'update':
      updateTask(args[0], args[1], args[2]);
      break;
    case 'list':
      listTasks(args[0]);
      break;
    case 'report':
      report();
      break;
    case 'cleanup':
      cleanup(args[0]);
      break;
    case 'record-session':
      recordSession(args[0], { summary: args[1] || '' });
      break;
    default:
      console.log('用法: task-tracker.js <add|update|list|report|cleanup> [args]');
      console.log('  add "名称" "描述"       — 创建跨会话任务');
      console.log('  update <id> <status>    — 更新状态 (active|paused|completed|abandoned)');
      console.log('  list [--active|--all]   — 列出任务');
      console.log('  report                  — 生成汇总报告');
      console.log('  cleanup [days]          — 清理过期任务 (默认 30 天)');
  }
} catch (e) {
  logError(TAG, e);
}

module.exports = { loadTracker, saveTracker, addTask, updateTask, recordSession, listTasks, report };
