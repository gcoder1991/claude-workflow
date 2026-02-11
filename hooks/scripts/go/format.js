// Auto-format Go files with gofmt after edits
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
        execFileSync('gofmt', ['-w', p], { stdio: ['pipe', 'pipe', 'pipe'] });
      } catch (e) {}
    }
    console.log(d);
  } catch (e) {
    console.log(d);
  }
});
