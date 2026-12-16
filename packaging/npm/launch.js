#!/usr/bin/env node
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const appDir = path.join(__dirname, 'app');
const executable = path.join(appDir, 'Goose.exe');

if (!fs.existsSync(executable)) {
  console.error(`Goose is missing from this package (${executable}). Reinstall goose-patina.`);
  process.exit(1);
}

const foreground = process.argv.includes('--foreground');
const args = process.argv.slice(2).filter((arg) => arg !== '--foreground');

const child = spawn(executable, args, {
  cwd: appDir,
  stdio: foreground ? 'inherit' : 'ignore',
  detached: !foreground,
  windowsHide: false,
});

if (foreground) {
  child.on('close', (code) => process.exit(code ?? 0));
} else {
  child.unref();
  console.log('Goose is starting. You can close this window.');
}
