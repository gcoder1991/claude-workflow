// Block creation of unnecessary .md/.txt files
let d = '';
process.stdin.on('data', c => d += c);
process.stdin.on('end', () => {
  try {
    const i = JSON.parse(d);
    const p = i.tool_input?.file_path || '';
    if (/\.(md|txt)$/.test(p) && !/(README|CLAUDE|AGENTS|CONTRIBUTING)\.md$/.test(p)) {
      console.error('[Hook] BLOCKED: Unnecessary documentation file creation');
      console.error('[Hook] File: ' + p);
      console.error('[Hook] Use README.md for documentation instead');
      process.exit(1);
    }
    console.log(d);
  } catch (e) {
    console.log(d);
  }
});
