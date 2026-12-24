#!/bin/zsh
# Memory (with what is squeezed or swapped) and processor use by kind of program, biggest first.
top -l 1 -o mem -n 260 -stats pid,mem,cpu,command 2>/dev/null | awk '/^PID/ {go=1; next} go {print}' > /tmp/.ra2-mem.$$
ps -axo pid=,command= > /tmp/.ra2-ps.$$
awk -v P=/tmp/.ra2-ps.$$ 'BEGIN {while ((getline l < P) > 0) {split(l,a," "); pid=a[1]; sub(/^ *[0-9]+ /,"",l); c[pid]=l}}
{m=$2; f=1; if (m ~ /G/) f=1024; else if (m ~ /K/) f=1/1024; gsub(/[^0-9.]/,"",m); m*=f; x=c[$1]; k="other: " $4;
 if (x ~ /TestChrome.*gpu-process/) k="test browser, drawing"; else if (x ~ /TestChrome/) k="test browser, page"; else if (x ~ /Applications\/Google Chrome/) k="player: Chrome";
 else if (x ~ /WeChat|WhatsApp/) k="player: chat programs"; else if (x ~ /Visual Studio Code|vscode/) k="player: VS Code and me"; else if (x ~ /bin\/tsc/) k="type checks";
 else if (x ~ /bun-real/) k="bun"; else if (x ~ /realbun/) k="bun, long programs"; else if (x ~ /Python/) k="python"; else if (x ~ /harness\/server/) k="test servers"; else if (x ~ /vite/) k="vite"; else if (x ~ /^(\/opt\/homebrew\/\S*)?node|\/bin\/node/) k="node, other";
 t[k]+=m; n[k]++; s+=m} END {for (k in t) if (t[k]>250) printf "%7.1f GB %4d  %s\n", t[k]/1024, n[k], k; printf "%7.1f GB       altogether\n", s/1024}' /tmp/.ra2-mem.$$ | sort -rn | head -24
rm -f /tmp/.ra2-mem.$$ /tmp/.ra2-ps.$$
vm_stat | awk '/occupied by compressor/ {printf "compressor %.1f GB, ", $5*16384/2^30}'; sysctl -n vm.swapusage | cut -c1-60
