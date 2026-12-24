#!/bin/zsh
# sweep.sh <workspace> <out folder> <list file> [at a time]
mkdir -p $2; xargs -P ${4:-4} -n 1 ~/ts-redalert2-work/tools/sweep1.sh $1 $2 < $3
