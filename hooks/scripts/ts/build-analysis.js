// Build output analysis - bundle size report + large file warnings
const fs = require('fs');
const path = require('path');

// 递归扫描目录，收集文件大小
function scanDir(dir) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...scanDir(fullPath));
    } else {
      results.push({ path: fullPath, size: fs.statSync(fullPath).size });
    }
  }
  return results;
}

// 格式化文件大小
function formatSize(bytes) {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
}

// 按扩展名分组统计
function groupByExt(files) {
  const groups = {};
  for (const f of files) {
    const ext = path.extname(f.path) || '(no ext)';
    if (!groups[ext]) groups[ext] = { count: 0, size: 0 };
    groups[ext].count++;
    groups[ext].size += f.size;
  }
  return groups;
}

const LARGE_FILE_THRESHOLD = 500 * 1024; // 500KB
const WARN_TOTAL_THRESHOLD = 5 * 1024 * 1024; // 5MB

let d = '';
process.stdin.on('data', c => d += c);
process.stdin.on('end', () => {
  try {
    const i = JSON.parse(d);
    const cmd = i.tool_input?.command || '';

    // 从构建命令推断项目目录
    let cwd = process.cwd();

    // 常见构建产物目录
    const outputDirs = ['dist', 'build', 'out', '.next/static'];
    let foundDir = '';
    for (const dir of outputDirs) {
      const full = path.join(cwd, dir);
      if (fs.existsSync(full)) {
        foundDir = full;
        break;
      }
    }

    if (!foundDir) {
      console.error('[Hook] Build analysis: no output directory found (checked dist/, build/, out/, .next/static/)');
      console.log(d);
      return;
    }

    const files = scanDir(foundDir);
    if (files.length === 0) {
      console.error('[Hook] Build analysis: output directory is empty');
      console.log(d);
      return;
    }

    const totalSize = files.reduce((sum, f) => sum + f.size, 0);
    const relDir = path.relative(cwd, foundDir);

    // 总览
    console.error('[Hook] Build analysis: ' + relDir + '/');
    console.error('[Hook]   Files: ' + files.length + '  Total: ' + formatSize(totalSize));

    // 按扩展名统计
    const groups = groupByExt(files);
    const sortedExts = Object.entries(groups)
      .sort((a, b) => b[1].size - a[1].size)
      .slice(0, 6);
    const extLine = sortedExts
      .map(([ext, g]) => ext + ': ' + formatSize(g.size) + ' (' + g.count + ')')
      .join('  ');
    console.error('[Hook]   ' + extLine);

    // 总体积告警
    if (totalSize > WARN_TOTAL_THRESHOLD) {
      console.error('[Hook]   ⚠ Total bundle size ' + formatSize(totalSize) + ' exceeds 5MB threshold');
    }

    // 大文件告警
    const largeFiles = files
      .filter(f => f.size > LARGE_FILE_THRESHOLD)
      .sort((a, b) => b.size - a.size);

    if (largeFiles.length > 0) {
      console.error('[Hook]   ⚠ Large files (>' + formatSize(LARGE_FILE_THRESHOLD) + '):');
      largeFiles.slice(0, 5).forEach(f => {
        console.error('[Hook]     ' + formatSize(f.size) + '  ' + path.relative(cwd, f.path));
      });
      if (largeFiles.length > 5) {
        console.error('[Hook]     ... and ' + (largeFiles.length - 5) + ' more');
      }
    }

    // source map 检查
    const sourceMaps = files.filter(f => f.path.endsWith('.map'));
    if (sourceMaps.length > 0) {
      const mapSize = sourceMaps.reduce((sum, f) => sum + f.size, 0);
      console.error('[Hook]   ⚠ Source maps found: ' + sourceMaps.length + ' files (' + formatSize(mapSize) + ') - verify this is intentional for production');
    }

    console.log(d);
  } catch (e) {
    console.log(d);
  }
});
