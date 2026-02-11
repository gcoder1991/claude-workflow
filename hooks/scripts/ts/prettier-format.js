// Auto-format JS/TS files with Prettier after edits
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

// 向上查找本地 prettier 二进制文件
function findLocalPrettier(filePath) {
  let dir = path.dirname(filePath);
  while (dir !== path.dirname(dir)) {
    const bin = path.join(dir, 'node_modules', '.bin', 'prettier');
    if (fs.existsSync(bin)) return bin;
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
      try {
        const localBin = findLocalPrettier(p);
        if (localBin) {
          // 优先使用本地 prettier（快 1-3 秒）
          execFileSync(localBin, ['--write', p], { stdio: ['pipe', 'pipe', 'pipe'] });
        } else {
          // fallback 到 npx
          execFileSync('npx', ['prettier', '--write', p], { stdio: ['pipe', 'pipe', 'pipe'] });
        }
      } catch (e) {}
    }
    console.log(d);
  } catch (e) {
    console.log(d);
  }
});
