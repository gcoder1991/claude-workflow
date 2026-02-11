// 会话生命周期 hooks 共享工具库
const fs = require('fs');
const path = require('path');
const os = require('os');

const CLAUDE_DIR = path.join(os.homedir(), '.claude');
const SESSIONS_DIR = path.join(CLAUDE_DIR, 'sessions');
const LEARNED_DIR = path.join(CLAUDE_DIR, 'skills', 'learned');

function ensureDir(d) {
  if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true });
  return d;
}

function dateStr() {
  const n = new Date();
  return `${n.getFullYear()}-${String(n.getMonth()+1).padStart(2,'0')}-${String(n.getDate()).padStart(2,'0')}`;
}

function timeStr() {
  const n = new Date();
  return `${String(n.getHours()).padStart(2,'0')}:${String(n.getMinutes()).padStart(2,'0')}`;
}

function dateTimeStr() {
  return `${dateStr()} ${timeStr()}:${String(new Date().getSeconds()).padStart(2,'0')}`;
}

function sessionId() {
  const sid = process.env.CLAUDE_SESSION_ID;
  if (sid && sid.length > 0) return sid.slice(-8);
  try {
    const { execSync } = require('child_process');
    const top = execSync('git rev-parse --show-toplevel', { encoding: 'utf8', stdio: ['pipe','pipe','pipe'] }).trim();
    return path.basename(top);
  } catch { return 'default'; }
}

function findSessions(maxAgeDays) {
  ensureDir(SESSIONS_DIR);
  if (!fs.existsSync(SESSIONS_DIR)) return [];
  const now = Date.now();
  return fs.readdirSync(SESSIONS_DIR)
    .filter(f => f.endsWith('-session.md'))
    .map(f => {
      const full = path.join(SESSIONS_DIR, f);
      const stat = fs.statSync(full);
      return { path: full, name: f, mtime: stat.mtimeMs };
    })
    .filter(f => !maxAgeDays || (now - f.mtime) / 86400000 <= maxAgeDays)
    .sort((a, b) => b.mtime - a.mtime);
}

const HOOKS_ERROR_LOG = path.join(CLAUDE_DIR, 'hooks', 'error.log');
const METRICS_DIR = path.join(CLAUDE_DIR, 'metrics');
const TASK_TRACKER_FILE = path.join(CLAUDE_DIR, 'task-tracker.json');

/**
 * 统一错误日志 — 写入 ~/.claude/hooks/error.log
 * @param {string} tag - 脚本标签，如 '[SessionEnd]'
 * @param {Error|string} err - 错误对象或消息
 */
function logError(tag, err) {
  try {
    const msg = err instanceof Error ? err.message : String(err);
    const stack = err instanceof Error && err.stack ? '\n  ' + err.stack.split('\n').slice(1, 3).join('\n  ') : '';
    const line = `[${dateTimeStr()}] ${tag} ${msg}${stack}\n`;
    fs.appendFileSync(HOOKS_ERROR_LOG, line);
    process.stderr.write(`${tag} Error: ${msg}\n`);
  } catch {
    // 日志本身失败时静默，不阻断
  }
}

/**
 * 包裹 stdin 读取 + 业务逻辑的通用模式
 * 用于 PostToolUse / PreToolUse 脚本
 * @param {string} tag - 脚本标签
 * @param {function(object, string): void} handler - 接收 (parsedInput, rawData)
 */
function hookMain(tag, handler) {
  let d = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', c => { d += c; });
  process.stdin.on('end', () => {
    try {
      const input = JSON.parse(d);
      handler(input, d);
    } catch (e) {
      logError(tag, e);
    }
    // 透传原始数据
    process.stdout.write(d);
  });
}

/**
 * 原子写入 JSON 文件
 */
function writeJsonAtomic(filePath, data) {
  const tmp = filePath + '.tmp.' + process.pid;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, filePath);
}

/**
 * 安全读取 JSON 文件
 */
function readJsonSafe(filePath, fallback) {
  try {
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, 'utf8'));
    }
  } catch {}
  return fallback;
}

module.exports = {
  CLAUDE_DIR, SESSIONS_DIR, LEARNED_DIR, HOOKS_ERROR_LOG, METRICS_DIR, TASK_TRACKER_FILE,
  ensureDir, dateStr, timeStr, dateTimeStr, sessionId, findSessions,
  logError, hookMain, writeJsonAtomic, readJsonSafe
};
