#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")"

if [ ! -d "node_modules" ]; then
  echo "[setup] Installing root dependencies..."
  npm install
fi

npm run dev
