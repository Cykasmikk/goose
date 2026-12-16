#!/usr/bin/env node
const { spawn } = require('node:child_process');
const path = require('node:path');
const electron = require('electron');

const resources = path.join(__dirname, 'resources');
const foreground = process.argv.includes('--foreground');
const args = process.argv.slice(2).filter((arg) => arg !== '--foreground');

const child = spawn(electron, [path.join(resources, 'app.asar'), ...args], {
  env: { ...process.env, GOOSE_RESOURCES_PATH: resources },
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
