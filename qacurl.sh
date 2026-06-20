#!/bin/bash
# Usage: qacurl.sh <path>
# Retries until server is back up
PATH_ARG="$1"
MAX_RETRIES=15
for i in $(seq 1 $MAX_RETRIES); do
  code=$(curl -s --max-time 6 -o /tmp/qaresponse.txt -w "%{http_code}" "http://localhost:3000${PATH_ARG}")
  if [ "$code" != "000" ]; then
    echo "$code"
    cat /tmp/qaresponse.txt
    exit 0
  fi
  # Try to start server if dead
  pid=$(pgrep -f "next dev" | head -1)
  if [ -z "$pid" ]; then
    cd /home/z/my-project && setsid nohup ./node_modules/.bin/next dev -p 3000 > /home/z/my-project/dev.log 2>&1 &
    disown
  fi
  sleep 3
done
echo "000 (failed after $MAX_RETRIES retries)"
exit 1
