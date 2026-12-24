#!/bin/zsh
OUT=$1; URL=$2; c=${3%%|*}; m=${3#*|}; t=st-$(echo "$m" | md5 | cut -c1-8)
r=$(perl -e 'alarm 70; exec @ARGV' nice -n 5 node ~/ts-redalert2-work/tools/play.mjs "$c" "$m" $t $URL 2>&1 | head -8 | cut -c1-260 | tr '\n' '~')
echo "$t | ${r:-NO ANSWER $c $m}" >> $OUT
