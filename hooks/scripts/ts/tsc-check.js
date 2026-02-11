// TypeScript type check after editing .ts/.tsx files
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

// 向上查找本地 tsc 二进制文件
function findLocalTsc(filePath) {
  let dir = path.dirname(filePath);
  while (dir !== path.dirname(dir)) {
    const bin = path.join(dir, 'node_modules', '.bin', 'tsc');
    if (fs.existsSync(bin)) return { bin, cwd: dir };
    dir = path.dirname(dir);
  }
  return null;
}

let d = '';
process.stdin.on('data', c => d += c);
process.stdin.on('end', () => {
  try {
    const i = JSON.parse(d);
    const p = i.tool_input?.file_path;
    if (p && fs.existsSync(p)) {
      let dir = path.dirname(p);
      while (dir !== path.dirname(dir) && !fs.existsSync(path.join(dir, 'tsconfig.json'))) {
        dir = path.dirname(dir);
      }
      if (fs.existsSync(path.join(dir, 'tsconfig.json'))) {
        try {
          const local = findLocalTsc(p);
          let output = '';
          if (local) {
            // 优先使用本地 tsc
            output = execFileSync(local.bin, ['--noEmit', '--pretty', 'false'], {
              cwd: dir, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe']
            });
          } else {
            output = execFileSync('npx', ['tsc', '--noEmit', '--pretty', 'false'], {
              cwd: dir, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe']
            });
          }
          const lines = output.split('\n').filter(l => l.includes(p)).slice(0, 10);
          if (lines.length) console.error(lines.join('\n'));
        } catch (e) {
          const lines = ((e.stdout || '') + (e.stderr || ''))
            .split('\n').filter(l => l.includes(p)).slice(0, 10);
          if (lines.length) console.error(lines.join('\n'));
        }
      }
    }
    console.log(d);
  } catch (e) {
    console.log(d);
  }
});
