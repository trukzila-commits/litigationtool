#!/bin/bash
# Start VakalatDesk Pro
cd "$(dirname "$0")"
if [ ! -d node_modules ]; then
  echo "Installing dependencies (first run)..."
  npm install
fi
PORT="${PORT:-3001}" node server.js
