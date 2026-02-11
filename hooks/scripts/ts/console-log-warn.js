// Warn about console.log statements in JS/TS files after edits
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
        // 处理块注释：可能一行内有多个 /* */ 段
        if (inBlockComment) {
          const closeIdx = line.indexOf('*/');
          if (closeIdx === -1) return; // 整行在块注释内
          line = line.substring(closeIdx + 2);
          inBlockComment = false;
        }
        // 移除行内所有 /* ... */ 块注释
        line = line.replace(/\/\*[\s\S]*?\*\//g, '');
        // 检查是否有未闭合的 /* 开启新块注释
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
        // 跳过 eslint-disable / debug / TODO 标记行
        if (/\/\/\s*(eslint-disable|debug|TODO|FIXME|HACK|NOSONAR)/.test(l)) return;
        // 剥离字符串内容
        const noStrings = line.replace(/(['"`])(?:(?!\1|\\).|\\.)*\1/g, '""');
        // 检测 console.log
        if (/console\.log\s*\(/.test(noStrings)) {
          matches.push((idx + 1) + ': ' + l.trim());
        }
      });
      if (matches.length) {
        console.error('[Hook] WARNING: console.log found in ' + p);
        matches.slice(0, 5).forEach(m => console.error(m));
        console.error('[Hook] Remove console.log before committing');
      }
    }
    console.log(d);
  } catch (e) {
    console.log(d);
  }
});
