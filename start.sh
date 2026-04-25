#!/bin/bash
# サーバーとクライアントを同時起動

ROOT="$(cd "$(dirname "$0")" && pwd)"

echo "Starting server on http://localhost:3001"
node "$ROOT/server/index.js" &
SERVER_PID=$!

echo "Starting client on http://localhost:5173"
cd "$ROOT/client" && npm run dev &
CLIENT_PID=$!

trap "kill $SERVER_PID $CLIENT_PID 2>/dev/null" EXIT INT TERM
wait
