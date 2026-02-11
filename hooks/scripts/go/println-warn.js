// Warn about fmt.Println and fmt.Printf in Go files
const fs = require('fs');

let d = '';
process.stdin.on('data', c => d += c);
process.stdin.on('end', () => {
  try {
    const i = JSON.parse(d);
    const p = i.tool_input?.file_path;
    if (p && fs.existsSync(p)) {
      const c = fs.readFileSync(p, 'utf8');
      const lines = c.split('\n');
      const matches = [];
      let inBlockComment = false;
      lines.forEach((l, idx) => {
        let line = l;
        // 处理跨行块注释
        if (inBlockComment) {
          const closeIdx = line.indexOf('*/');
          if (closeIdx === -1) return;
          line = line.substring(closeIdx + 2);
          inBlockComment = false;
        }
        // 移除行内 /* ... */ 块注释
        line = line.replace(/\/\*[\s\S]*?\*\//g, '');
        // 检查未闭合 /*
        const openIdx = line.indexOf('/*');
        if (openIdx !== -1) {
          inBlockComment = true;
          line = line.substring(0, openIdx);
        }
        // 跳过单行注释
        const slashIdx = line.indexOf('//');
        if (slashIdx !== -1) {
          line = line.substring(0, slashIdx);
        }
        // 剥离字符串（Go 双引号和反引号）
        const noStrings = line.replace(/"(?:[^"\\]|\\.)*"/g, '""').replace(/`[^`]*`/g, '""');
        // 检测 fmt.Print / fmt.Println / fmt.Printf
        if (/fmt\.(Print|Println|Printf)\s*\(/.test(noStrings)) {
          matches.push((idx + 1) + ': ' + l.trim());
        }
      });
      if (matches.length) {
        console.error('[Hook] WARNING: fmt.Print/Println/Printf found in ' + p);
        matches.slice(0, 5).forEach(m => console.error(m));
        console.error('[Hook] Use structured logging instead (log/slog, zerolog, zap)');
      }
    }
    console.log(d);
  } catch (e) {
    console.log(d);
  }
});
