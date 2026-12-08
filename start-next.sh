#!/bin/bash
# Launch Next.js dev server as a fully detached daemon that survives tool sessions
cd /home/z/my-project
rm -f dev.log

# Double-fork daemonization: child exits, grandchild is adopted by init
bun run dev < /dev/null > /tmp/next-daemon.log 2>&1 &
LAUNCHER_PID=$!
disown $LAUNCHER_PID 2>/dev/null

# Wait a moment and report
sleep 3
if kill -0 $LAUNCHER_PID 2>/dev/null; then
  echo "RUNNING: launcher pid $LAUNCHER_PID"
else
  echo "DIED: launcher pid $LAUNCHER_PID"
fi
