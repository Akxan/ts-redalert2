#!/bin/zsh
# The graphics card belongs to the player. 'playing' = a match runs in their browser; 'card-free' = nobody has touched the computer for three minutes and nothing draws.
R=~/ts-redalert2-work/lab/harness/.run
while true; do
  if ps -axo pcpu,command | awk '/\/Applications\/Google Chrome.app/ && /Helper/ && $1>45 {f=1} END{exit !f}'; then touch $R/playing; fi
  idle=$(ioreg -c IOHIDSystem -d 4 -r | awk '/"HIDIdleTime"/ {print int($NF/1000000000); exit}')
  if [ "${idle:-0}" -gt 180 ] && [ ! -e $R/hold ] && [ -z "$(find $R/playing -newermt '-60 seconds' 2>/dev/null)" ]; then touch $R/card-free; else rm -f $R/card-free; fi
  sleep 10
done
