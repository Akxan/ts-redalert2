#!/bin/bash
# wait-end.sh LOG PROCESS-NUMBER : returns when the process is gone
while kill -0 "$2" 2>/dev/null; do sleep 4; done
tail -4 "$1" | cut -c1-300
exit 0
