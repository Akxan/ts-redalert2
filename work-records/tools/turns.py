#!/usr/bin/env python3
"""turns.py [KEEP]: only KEEP (3) type checks of the workspaces run at a time, the others stand still until it is their turn.
Fifty groups share the machine and some start the compiler themselves: twelve at once held twelve gigabytes and none came to its end (24 December, 15:08)."""
import os, re, signal, subprocess, sys, time
W = '$WORK'; KEEP = int(sys.argv[1]) if len(sys.argv) > 1 else 3
places = {}; held = set(); chosen = set(); begun = {}

def ours(pid):
    if pid not in places:
        out = subprocess.run(['/usr/sbin/lsof', '-a', '-p', str(pid), '-d', 'cwd', '-Fn'], capture_output=True, text=True).stdout
        places[pid] = next((l[1:] for l in out.splitlines() if l.startswith('n')), '')
    return places[pid].startswith(W)

def seconds(t):
    s = 0.0
    for part in t.replace('-', ':').split(':'): s = s * 60 + float(part)
    return s

def since(pid):
    """Order in which they came: the first look that saw them (process numbers begin again from time to time)."""
    return begun.setdefault(pid, len(begun))

def tell(pid, sig):
    try: os.kill(pid, sig)
    except ProcessLookupError: pass

def leave(*_):
    for pid in held: tell(pid, signal.SIGCONT)
    sys.exit(0)

signal.signal(signal.SIGTERM, leave); signal.signal(signal.SIGINT, leave)
while True:
    rows = []
    for line in subprocess.run(['ps', '-axo', 'pid=,stat=,time=,command='], capture_output=True, text=True).stdout.splitlines():
        m = re.match(r'\s*(\d+)\s+(\S+)\s+(\S+)\s+(?:\S*/)?node .*typescript/(?:bin/tsc|lib/tsc\.js)(?:\s|$)', line)
        if m and 'watch' not in line and ours(int(m[1])): rows.append((seconds(m[3]), int(m[1]), m[2]))
    # Who runs goes on to its end; the next one is who has waited longest. The old ones of the lowest class crawl anyway: two of them beside the others.
    for low in (False, True):
        mine = [r for r in rows if ('N' in r[2]) == low]; most = 2 if low else KEEP
        going = [r for r in mine if not r[2].startswith('T')]; waiting = sorted((r for r in mine if r[2].startswith('T')), key=lambda r: since(r[1]))
        going.sort(key=lambda r: (r[1] not in chosen, since(r[1])))
        for k, (_, pid, _) in enumerate(going):
            if k < most: chosen.add(pid)
            else: tell(pid, signal.SIGSTOP); held.add(pid); chosen.discard(pid)
        for _, pid, _ in waiting[:max(0, most - len(going))]: tell(pid, signal.SIGCONT); held.discard(pid); chosen.add(pid)
    alive = {pid for _, pid, _ in rows}; held &= alive; chosen &= alive
    for pid in [p for p in places if p not in alive]: del places[pid]
    time.sleep(1.2)
