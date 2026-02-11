// Reminder to use tmux for long-running commands
let d = '';
process.stdin.on('data', c => d += c);
process.stdin.on('end', () => {
  try {
    if (!process.env.TMUX) {
      console.error('[Hook] Consider running in tmux for session persistence');
      console.error('[Hook] tmux new -s dev  |  tmux attach -t dev');
    }
    console.log(d);
  } catch (e) {
    console.log(d);
  }
});
