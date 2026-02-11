// Auto-format Python files with ruff (fallback to black) after edits
const { execFileSync } = require('child_process');
const fs = require('fs');

let d = '';
process.stdin.on('data', c => d += c);
process.stdin.on('end', () => {
  try {
    const i = JSON.parse(d);
    const p = i.tool_input?.file_path;
    if (p && fs.existsSync(p)) {
      try {
        // 优先 ruff format（更快）
        execFileSync('ruff', ['format', p], { stdio: ['pipe', 'pipe', 'pipe'] });
      } catch (e) {
        try {
          // fallback 到 black
          execFileSync('black', ['--quiet', p], { stdio: ['pipe', 'pipe', 'pipe'] });
        } catch (e2) {}
      }
    }
    console.log(d);
  } catch (e) {
    console.log(d);
  }
});
