const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const backend = path.join(root, 'backend');
const pythonService = path.join(backend, 'python');
const npmCommand = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const localPython = path.join(
  root,
  '.venv',
  process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python',
);
const pythonCommand = process.env.PYTHON || (fs.existsSync(localPython)
  ? localPython
  : process.platform === 'win32' ? 'python' : 'python3');

const services = [
  { name: 'frontend', command: npmCommand, args: ['start'], cwd: root },
  { name: 'backend', command: npmCommand, args: ['run', 'dev'], cwd: backend },
  { name: 'search/assistant', command: pythonCommand, args: ['app.py'], cwd: pythonService },
];

const children = [];
let stopping = false;

function stopAll(exitCode = 0) {
  if (stopping) return;
  stopping = true;
  for (const child of children) {
    if (!child.killed) child.kill();
  }
  setTimeout(() => process.exit(exitCode), 500).unref();
}

for (const service of services) {
  console.log(`[${service.name}] starting...`);
  const child = spawn(service.command, service.args, {
    cwd: service.cwd,
    env: process.env,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  children.push(child);
  child.on('error', (error) => {
    console.error(`[${service.name}] failed to start: ${error.message}`);
    stopAll(1);
  });
  child.on('exit', (code, signal) => {
    if (!stopping) {
      console.log(`[${service.name}] stopped (${signal || code})`);
      stopAll(code || 0);
    }
  });
}

process.on('SIGINT', () => stopAll(0));
process.on('SIGTERM', () => stopAll(0));
