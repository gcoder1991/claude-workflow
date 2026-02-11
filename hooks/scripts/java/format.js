// Auto-format Java files with google-java-format or Spotless after edits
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
        execFileSync('google-java-format', ['--replace', p], { stdio: ['pipe', 'pipe', 'pipe'] });
        console.error('[Hook] Java formatted: ' + p);
      } catch (e) {
        try {
          execFileSync('mvn', ['spotless:apply', '-q'], { stdio: ['pipe', 'pipe', 'pipe'] });
          console.error('[Hook] Java formatted via spotless: ' + p);
        } catch (e2) {}
      }
    }
    console.log(d);
  } catch (e) {
    console.log(d);
  }
});
