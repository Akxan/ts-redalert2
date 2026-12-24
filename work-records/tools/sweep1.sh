#!/bin/zsh
# one scenario: sweep1.sh <workspace> <out folder> <scenario>
WS=$1; OUT=$2; s=$3; cd ~/ts-redalert2-work/lab/harness
HARNESS_PLACES=3 perl -e "alarm ${LIMIT:-45}; exec @ARGV" nice -n 5 node run.mjs --ws $WS --scenario $s --size 1512x860 --dpr 1 --fit --out $OUT/$s.png > $OUT/$s.txt 2>&1; c=$?
f=$(grep -v "not found in VFS\|asset module(s) failed\|dev server for" $OUT/$s.txt | grep -iE "error|missing|failed|404|not |cannot" | head -2 | cut -c1-220 | tr "\n" "~")
[ $c = 0 ] && echo "ok $s ${f:+| $f}" || echo "FAILED($c) $s | $f"
