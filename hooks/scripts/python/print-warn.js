// Warn about print() statements in Python files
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
      let inDocstring = false;
      let docQuote = '';
      lines.forEach((l, idx) => {
        const trimmed = l.trim();
        // 跟踪三引号 docstring 状态
        if (!inDocstring) {
          const tripleMatch = trimmed.match(/^("""|''')/);
          if (tripleMatch) {
            docQuote = tripleMatch[1];
            // 检查是否同一行关闭
            const rest = trimmed.substring(3);
            if (!rest.includes(docQuote)) {
              inDocstring = true;
            }
            return;
          }
        } else {
          if (trimmed.includes(docQuote)) {
            inDocstring = false;
          }
          return;
        }
        // 跳过注释行
        if (/^\s*#/.test(l)) return;
        // 剥离行内注释
        let line = l;
        // 简单处理：移除 # 后的内容（不在字符串内的）
        const noStrings = line
          .replace(/"(?:[^"\\]|\\.)*"/g, '""')
          .replace(/'(?:[^'\\]|\\.)*'/g, "''");
        // 移除行内注释
        const hashIdx = noStrings.indexOf('#');
        const checkLine = hashIdx !== -1 ? noStrings.substring(0, hashIdx) : noStrings;
        // 检测独立的 print( 调用，排除 pprint / sprint / blueprint 等
        if (/(?<![a-zA-Z_])print\s*\(/.test(checkLine)) {
          matches.push((idx + 1) + ': ' + trimmed);
        }
      });
      if (matches.length) {
        console.error('[Hook] WARNING: print() found in ' + p);
        matches.slice(0, 5).forEach(m => console.error(m));
        console.error('[Hook] Use logging module instead (logging.info/debug/error)');
      }
    }
    console.log(d);
  } catch (e) {
    console.log(d);
  }
});
