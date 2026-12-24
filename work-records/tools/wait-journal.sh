#!/bin/zsh
# wait-journal.sh RUN_ID COUNT : ends when the journal of that workflow holds COUNT results
J=~/.claude/projects/project/9e2485ef-61b9-4092-9957-b99686a600dd/subagents/workflows/$1/journal.jsonl
while true; do
  N=$(grep -c '"type":"result"' $J 2>/dev/null); [ "${N:-0}" -ge "$2" ] && break
  sleep 5
done
grep '"type":"result"' $J | tail -1 | cut -c1-600
