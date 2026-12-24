#!/bin/zsh
# starts.sh <list of "country|map"> <result file> [at a time] [url]: every line is one start of a match like a person does it
W=~/ts-redalert2-work; : > $2
tr '\n' '\0' < $1 | xargs -0 -P ${3:-3} -n 1 $W/tools/start1.sh $2 ${4:-http://localhost:4011/play.html}
