// Java compile check after editing .java files (auto-detects Maven settings from IDEA/.mvn)
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

let d = '';
process.stdin.on('data', c => d += c);
process.stdin.on('end', () => {
  try {
    const i = JSON.parse(d);
    const p = i.tool_input?.file_path;
    if (p && fs.existsSync(p)) {
      let dir = path.dirname(p);
      while (dir !== path.dirname(dir)
        && !fs.existsSync(path.join(dir, 'pom.xml'))
        && !fs.existsSync(path.join(dir, 'build.gradle'))
        && !fs.existsSync(path.join(dir, 'build.gradle.kts'))) {
        dir = path.dirname(dir);
      }
      const hasPom = fs.existsSync(path.join(dir, 'pom.xml'));
      const hasGradle = fs.existsSync(path.join(dir, 'build.gradle'))
        || fs.existsSync(path.join(dir, 'build.gradle.kts'));

      if (hasPom || hasGradle) {
        let bin = '';
        const args = [];
        if (hasPom) {
          // 检测 Maven Settings: .mvn/maven.config → .idea/workspace.xml → default
          let settingsPath = '';
          const mc = path.join(dir, '.mvn', 'maven.config');
          if (fs.existsSync(mc)) {
            const c = fs.readFileSync(mc, 'utf8');
            const m = c.match(/-s\s+(\S+)/);
            if (m) settingsPath = m[1];
          }
          const ws = path.join(dir, '.idea', 'workspace.xml');
          if (!settingsPath && fs.existsSync(ws)) {
            const c = fs.readFileSync(ws, 'utf8');
            const m = c.match(/userSettingsFile[^>]*value="([^"]+)"/);
            if (m) settingsPath = m[1];
          }
          const mw = path.join(dir, 'mvnw');
          bin = fs.existsSync(mw) ? path.join(dir, 'mvnw') : 'mvn';
          args.push('compile', '-q');
          if (settingsPath) {
            // 验证 settings 文件路径存在且合法
            const resolved = path.resolve(dir, settingsPath);
            if (fs.existsSync(resolved)) {
              args.push('-s', resolved);
            }
          }
        } else {
          const gw = path.join(dir, 'gradlew');
          bin = fs.existsSync(gw) ? path.join(dir, 'gradlew') : 'gradle';
          args.push('compileJava', '-q');
        }
        try {
          execFileSync(bin, args, {
            cwd: dir, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe']
          });
        } catch (e) {
          const out = (e.stdout || '') + (e.stderr || '');
          const lines = out.split('\n')
            .filter(l => /error|ERROR/.test(l) && l.includes('.java'))
            .slice(0, 10);
          if (lines.length) {
            console.error('[Hook] Java compile errors:');
            lines.forEach(l => console.error(l));
          }
        }
      }
    }
    console.log(d);
  } catch (e) {
    console.log(d);
  }
});
