#!/usr/bin/env node
/**
 * Rust 编译检查 — cargo check (PostToolUse)
 * 编辑 .rs 文件后自动执行 cargo check
 */

const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const { logError } = require('../lifecycle/utils');

const TAG = '[RustCheck]';

let d = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', c => { d += c; });
process.stdin.on('end', () => {
  try {
    const input = JSON.parse(d);
    const filePath = input.tool_input?.file_path;

    if (filePath && fs.existsSync(filePath)) {
      // 向上查找 Cargo.toml 所在目录
      let dir = path.dirname(path.resolve(filePath));
      let cargoDir = null;
      for (let i = 0; i < 10; i++) {
        if (fs.existsSync(path.join(dir, 'Cargo.toml'))) {
          cargoDir = dir;
          break;
        }
        const parent = path.dirname(dir);
        if (parent === dir) break;
        dir = parent;
      }

      if (cargoDir) {
        try {
          execSync('cargo check --message-format=short 2>&1', {
            cwd: cargoDir,
            encoding: 'utf8',
            timeout: 60000,
            stdio: ['pipe', 'pipe', 'pipe']
          });
        } catch (e) {
          const output = (e.stdout || '') + (e.stderr || '');
          // 只提取 error 行
          const errors = output.split('\n').filter(l => /^error/.test(l));
          if (errors.length > 0) {
            process.stderr.write(`${TAG} cargo check 发现错误:\n`);
            errors.slice(0, 8).forEach(l => process.stderr.write(`  ${l}\n`));
            if (errors.length > 8) {
              process.stderr.write(`  ... 还有 ${errors.length - 8} 个错误\n`);
            }
          }
        }
      }
    }
  } catch (e) {
    logError(TAG, e);
  }
  process.stdout.write(d);
});
