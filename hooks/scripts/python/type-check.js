// Python type check after editing .py files (pyright)
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

let d = '';
process.stdin.on('data', c => d += c);
process.stdin.on('end', () => {
  try {
    const i = JSON.parse(d);
    const p = i.tool_input?.file_path;
    if (p && fs.existsSync(p)) {
      // 向上查找项目根目录（pyproject.toml / setup.py / setup.cfg）
      let dir = path.dirname(p);
      while (dir !== path.dirname(dir)
        && !fs.existsSync(path.join(dir, 'pyproject.toml'))
        && !fs.existsSync(path.join(dir, 'setup.py'))
        && !fs.existsSync(path.join(dir, 'setup.cfg'))) {
        dir = path.dirname(dir);
      }
      // 对单个文件运行 pyright
      try {
        execFileSync('pyright', [p], {
          cwd: dir, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe']
        });
      } catch (e) {
        const out = (e.stdout || '') + (e.stderr || '');
        const lines = out.split('\n')
          .filter(l => l.includes(path.basename(p)) && /error/i.test(l))
          .slice(0, 10);
        if (lines.length) {
          console.error('[Hook] Pyright errors:');
          lines.forEach(l => console.error(l));
        }
      }
    }
    console.log(d);
  } catch (e) {
    console.log(d);
  }
});
