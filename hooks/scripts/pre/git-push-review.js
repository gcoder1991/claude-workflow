// Reminder before git push
let d = '';
process.stdin.on('data', c => d += c);
process.stdin.on('end', () => {
  try {
    console.error('[Hook] Review changes before push...');
    console.error('[Hook] Continuing with push (remove this hook to add interactive review)');
    console.log(d);
  } catch (e) {
    console.log(d);
  }
});
