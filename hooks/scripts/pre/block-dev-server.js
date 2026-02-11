// Block dev servers outside tmux
let d = '';
process.stdin.on('data', c => d += c);
process.stdin.on('end', () => {
  try {
    if (!process.env.TMUX) {
      console.error('[Hook] BLOCKED: Dev server must run in tmux for log access');
      console.error('[Hook] Use: tmux new-session -d -s dev "npm run dev"');
      console.error('[Hook] Then: tmux attach -t dev');
      process.exit(1);
    }
    console.log(d);
  } catch (e) {
    console.log(d);
  }
});
