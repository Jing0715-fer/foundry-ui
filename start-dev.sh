#!/bin/bash
cd /home/z/my-project
while true; do
  echo "[$(date)] starting next dev..." >> /home/z/my-project/supervisor.log
  ./node_modules/.bin/next dev -p 3000 > /home/z/my-project/dev.log 2>&1
  echo "[$(date)] next dev exited with $?, respawning in 1s..." >> /home/z/my-project/supervisor.log
  sleep 1
done
