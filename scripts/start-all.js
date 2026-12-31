const { spawn, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const backend = path.join(root, 'backend');
const pythonService = path.join(backend, 'python');
const isWin = process.platform === 'win32';
const npmCommand = isWin ? 'npm.cmd' : 'npm';
const localPython = path.join(
  root,
  '.venv',
  isWin ? 'Scripts/python.exe' : 'bin/python',
);

function runSync(command, args, cwd, useShell = false) {
  const result = spawnSync(command, args, {
    cwd,
    env: process.env,
    stdio: 'inherit',
    shell: useShell,
  });
  if (result.status !== 0) {
    throw new Error(`Command failed: ${command} ${args.join(' ')}`);
  }
}

function findSystemPython() {
  if (process.env.PYTHON) return { cmd: process.env.PYTHON, args: [] };
  if (isWin) {
    const py311 = spawnSync('py', ['-3.11', '--version'], { stdio: 'ignore' });
    if (py311.status === 0) return { cmd: 'py', args: ['-3.11'] };
    return { cmd: 'python', args: [] };
  }
  const py3 = spawnSync('python3', ['--version'], { stdio: 'ignore' });
  return { cmd: py3.status === 0 ? 'python3' : 'python', args: [] };
}

function ensureSetup() {
  if (!fs.existsSync(path.join(backend, 'node_modules'))) {
    console.log('[setup] Installing backend dependencies...');
    runSync(npmCommand, ['install'], backend, isWin);
  }

  const backendEnv = path.join(backend, '.env');
  const backendEnvExample = path.join(backend, '.env.example');
  if (!fs.existsSync(backendEnv) && fs.existsSync(backendEnvExample)) {
    console.log('[setup] Creating backend/.env from .env.example...');
    fs.copyFileSync(backendEnvExample, backendEnv);
  }

  if (!fs.existsSync(localPython)) {
    console.log('[setup] Creating Python virtual environment (.venv)...');
    const sysPy = findSystemPython();
    runSync(sysPy.cmd, [...sysPy.args, '-m', 'venv', '.venv'], root, false);
    console.log('[setup] Installing Python dependencies...');
    runSync(
      localPython,
      ['-m', 'pip', 'install', '-r', path.join(pythonService, 'requirements.txt')],
      root,
      false,
    );
  }
}

ensureSetup();

const pythonCommand = process.env.PYTHON || localPython;

const services = [
  {
    name: 'frontend',
    command: npmCommand,
    args: ['start'],
    cwd: root,
    shell: isWin,
    env: { ...process.env, GENERATE_SOURCEMAP: 'false' },
  },
  { name: 'backend', command: npmCommand, args: ['run', 'dev'], cwd: backend, shell: isWin },
  { name: 'search/assistant', command: pythonCommand, args: ['app.py'], cwd: pythonService, shell: false },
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
    env: service.env || process.env,
    stdio: 'inherit',
    shell: service.shell,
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
