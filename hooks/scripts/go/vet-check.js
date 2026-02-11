// Go vet check after editing .go files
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
      // 向上查找 go.mod 确定项目根目录
      let dir = path.dirname(p);
      while (dir !== path.dirname(dir) && !fs.existsSync(path.join(dir, 'go.mod'))) {
        dir = path.dirname(dir);
      }
      if (fs.existsSync(path.join(dir, 'go.mod'))) {
        // vet 当前文件所在的包
        const pkg = './' + path.relative(dir, path.dirname(p));
        try {
          execFileSync('go', ['vet', pkg], {
            cwd: dir, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe']
          });
        } catch (e) {
          const out = (e.stdout || '') + (e.stderr || '');
          const lines = out.split('\n')
            .filter(l => l.includes('.go') && (l.includes(':') || /error|warning/i.test(l)))
            .slice(0, 10);
          if (lines.length) {
            console.error('[Hook] Go vet issues:');
            lines.forEach(l => console.error(l));
          }
        }
      }
    }
    console.log(d);
  } catch (e) {
    console.log(d);
  }
});
