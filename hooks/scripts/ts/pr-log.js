// Log PR URL and provide review command after PR creation
let d = '';
process.stdin.on('data', c => d += c);
process.stdin.on('end', () => {
  try {
    const i = JSON.parse(d);
    const cmd = i.tool_input?.command || '';
    if (/gh pr create/.test(cmd)) {
      const out = i.tool_output?.output || '';
      const m = out.match(/https:\/\/github.com\/[^/]+\/[^/]+\/pull\/\d+/);
      if (m) {
        console.error('[Hook] PR created: ' + m[0]);
        const repo = m[0].replace(/https:\/\/github.com\/([^/]+\/[^/]+)\/pull\/\d+/, '$1');
        const pr = m[0].replace(/.*\/pull\/(\d+)/, '$1');
        console.error('[Hook] To review: gh pr review ' + pr + ' --repo ' + repo);
      }
    }
    console.log(d);
  } catch (e) {
    console.log(d);
  }
});
