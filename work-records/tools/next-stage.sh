#!/bin/zsh
# next-stage.sh UNTIL NUMBER : waits until the snapshot is made, then runs the next stage of the replay at normal priority and waits for its end.
cd $WORK/replay
while pgrep -f "cp -Rc $WORK/replay/scratchpad" >/dev/null || pgrep -f stage-check.sh >/dev/null; do sleep 1; done
echo "start $(date +%H:%M:%S)"
N=16 python3 -W ignore par2.py $1 > log/par2-$2.txt 2>&1
echo "end $(date +%H:%M:%S)"; tail -2 log/par2-$2.txt | cut -c1-200
