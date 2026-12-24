#!/bin/zsh
# Lets every tsc of the workspaces wait for its turn (see lab/tools/turn.cjs). New workspaces get it with their copy of next.
W=$WORK; n=0
for d in $W/next $W/lab/w/*(N/) $W/lab/w/*-tmp/*(N/); do
  f=$d/node_modules/typescript/bin/tsc; [ -L $d/node_modules ] && continue; [ -f $f ] || continue; grep -q turn.cjs $f && continue
  cat > $f.new <<'J'
#!/usr/bin/env node
if (!process.env.RA2_HAS_TURN) try { require('$WORK/lab/tools/turn.cjs')('checks', 3); } catch { /* another computer: no turns there */ }
require('../lib/tsc.js')
J
  chmod +x $f.new; mv $f.new $f; n=$((n+1))
done
echo "$n workspaces changed"
