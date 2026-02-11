// 会话别名管理 - 独立实现，不依赖 ECC 插件
// 存储在 ~/.claude/session-aliases.json

const fs = require('fs');
const path = require('path');
const os = require('os');

const CLAUDE_DIR = path.join(os.homedir(), '.claude');
const ALIASES_PATH = path.join(CLAUDE_DIR, 'session-aliases.json');
const SESSIONS_DIR = path.join(CLAUDE_DIR, 'sessions');

// ── 基础工具 ──

function ensureDir(d) {
  if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true });
}

function defaultData() {
  return { version: '1.0', aliases: {}, metadata: { totalCount: 0, lastUpdated: new Date().toISOString() } };
}

// ── 加载/保存 ──

function loadAliases() {
  if (!fs.existsSync(ALIASES_PATH)) return defaultData();
  try {
    const data = JSON.parse(fs.readFileSync(ALIASES_PATH, 'utf8'));
    if (!data.aliases || typeof data.aliases !== 'object') return defaultData();
    if (!data.metadata) data.metadata = { totalCount: Object.keys(data.aliases).length, lastUpdated: new Date().toISOString() };
    return data;
  } catch { return defaultData(); }
}

function saveAliases(data) {
  data.metadata = { totalCount: Object.keys(data.aliases).length, lastUpdated: new Date().toISOString() };
  ensureDir(path.dirname(ALIASES_PATH));
  const tmp = ALIASES_PATH + '.tmp';
  try {
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
    if (fs.existsSync(ALIASES_PATH)) fs.unlinkSync(ALIASES_PATH);
    fs.renameSync(tmp, ALIASES_PATH);
    return true;
  } catch (e) {
    if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
    return false;
  }
}

// ── CRUD 操作 ──

const RESERVED = ['list', 'help', 'remove', 'delete', 'create', 'set'];
const NAME_RE = /^[a-zA-Z0-9_-]+$/;

function setAlias(alias, sessionPath, title) {
  if (!alias) return { success: false, error: '别名不能为空' };
  if (!NAME_RE.test(alias)) return { success: false, error: '别名只能包含字母、数字、连字符和下划线' };
  if (RESERVED.includes(alias.toLowerCase())) return { success: false, error: `'${alias}' 是保留名称` };

  const data = loadAliases();
  const existing = data.aliases[alias];
  data.aliases[alias] = {
    sessionPath,
    createdAt: existing ? existing.createdAt : new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    title: title || null
  };

  return saveAliases(data)
    ? { success: true, isNew: !existing, alias, sessionPath }
    : { success: false, error: '保存失败' };
}

function resolveAlias(alias) {
  if (!NAME_RE.test(alias)) return null;
  const d = loadAliases().aliases[alias];
  return d ? { alias, sessionPath: d.sessionPath, createdAt: d.createdAt, title: d.title || null } : null;
}

function listAliases(opts = {}) {
  const { search, limit } = opts;
  let list = Object.entries(loadAliases().aliases).map(([name, info]) => ({
    name, sessionPath: info.sessionPath, createdAt: info.createdAt, updatedAt: info.updatedAt, title: info.title
  }));
  list.sort((a, b) => new Date(b.updatedAt || b.createdAt) - new Date(a.updatedAt || a.createdAt));
  if (search) {
    const s = search.toLowerCase();
    list = list.filter(a => a.name.toLowerCase().includes(s) || (a.title && a.title.toLowerCase().includes(s)));
  }
  if (limit && limit > 0) list = list.slice(0, limit);
  return list;
}

function deleteAlias(alias) {
  const data = loadAliases();
  if (!data.aliases[alias]) return { success: false, error: `别名 '${alias}' 不存在` };
  delete data.aliases[alias];
  return saveAliases(data) ? { success: true, alias } : { success: false, error: '删除失败' };
}

function renameAlias(oldName, newName) {
  const data = loadAliases();
  if (!data.aliases[oldName]) return { success: false, error: `别名 '${oldName}' 不存在` };
  if (data.aliases[newName]) return { success: false, error: `别名 '${newName}' 已存在` };
  if (!NAME_RE.test(newName)) return { success: false, error: '新别名只能包含字母、数字、连字符和下划线' };

  const info = data.aliases[oldName];
  delete data.aliases[oldName];
  info.updatedAt = new Date().toISOString();
  data.aliases[newName] = info;

  if (saveAliases(data)) return { success: true, oldName, newName };
  data.aliases[oldName] = info; // rollback
  return { success: false, error: '重命名失败' };
}

function updateTitle(alias, title) {
  const data = loadAliases();
  if (!data.aliases[alias]) return { success: false, error: `别名 '${alias}' 不存在` };
  data.aliases[alias].title = title;
  data.aliases[alias].updatedAt = new Date().toISOString();
  return saveAliases(data) ? { success: true, alias, title } : { success: false, error: '更新失败' };
}

function getAliasesForSession(sessionPath) {
  return Object.entries(loadAliases().aliases)
    .filter(([, info]) => info.sessionPath === sessionPath)
    .map(([name, info]) => ({ name, createdAt: info.createdAt, title: info.title }));
}

function cleanupAliases() {
  ensureDir(SESSIONS_DIR);
  const data = loadAliases();
  const removed = [];
  for (const [name, info] of Object.entries(data.aliases)) {
    const full = path.join(SESSIONS_DIR, info.sessionPath);
    if (!fs.existsSync(full)) {
      removed.push(name);
      delete data.aliases[name];
    }
  }
  if (removed.length > 0) saveAliases(data);
  return { checked: Object.keys(data.aliases).length + removed.length, removed };
}

// ── 会话管理辅助 ──

function findSessionFiles(opts = {}) {
  ensureDir(SESSIONS_DIR);
  const { maxAge, search, limit } = opts;
  const now = Date.now();
  let files = fs.readdirSync(SESSIONS_DIR)
    .filter(f => f.endsWith('-session.md'))
    .map(f => {
      const full = path.join(SESSIONS_DIR, f);
      const stat = fs.statSync(full);
      // 解析文件名: YYYY-MM-DD-<shortid>-session.md
      const m = f.match(/^(\d{4}-\d{2}-\d{2})-(.+?)-session\.md$/);
      return { filename: f, path: full, date: m ? m[1] : '', shortId: m ? m[2] : '', mtime: stat.mtimeMs, size: stat.size };
    });

  if (maxAge) files = files.filter(f => (now - f.mtime) / 86400000 <= maxAge);
  if (search) {
    const s = search.toLowerCase();
    files = files.filter(f => f.filename.toLowerCase().includes(s) || f.shortId.toLowerCase().includes(s));
  }
  files.sort((a, b) => b.mtime - a.mtime);
  if (limit && limit > 0) files = files.slice(0, limit);
  return files;
}

function getSessionById(idOrAlias) {
  // 先尝试别名
  const resolved = resolveAlias(idOrAlias);
  const target = resolved ? resolved.sessionPath : idOrAlias;

  const files = findSessionFiles();
  // 精确匹配文件名
  let found = files.find(f => f.filename === target);
  if (found) return found;
  // shortId 匹配
  found = files.find(f => f.shortId === target);
  if (found) return found;
  // 前缀匹配
  found = files.find(f => f.shortId.startsWith(target) || f.date === target);
  return found || null;
}

function getSessionStats(filepath) {
  if (!fs.existsSync(filepath)) return { lines: 0, completed: 0, inProgress: 0 };
  const content = fs.readFileSync(filepath, 'utf8');
  const lines = content.split('\n');
  return {
    lines: lines.length,
    completed: (content.match(/- \[x\]/g) || []).length,
    inProgress: (content.match(/- \[ \]/g) || []).length,
    size: fs.statSync(filepath).size
  };
}

function formatSize(bytes) {
  if (bytes < 1024) return bytes + 'B';
  if (bytes < 1048576) return (bytes / 1024).toFixed(1) + 'KB';
  return (bytes / 1048576).toFixed(1) + 'MB';
}

module.exports = {
  ALIASES_PATH, SESSIONS_DIR,
  loadAliases, saveAliases,
  setAlias, resolveAlias, listAliases, deleteAlias, renameAlias, updateTitle,
  getAliasesForSession, cleanupAliases,
  findSessionFiles, getSessionById, getSessionStats, formatSize
};
