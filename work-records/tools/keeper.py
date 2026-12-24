#!/usr/bin/env python3
"""keeper.py [GIGABYTES]: the big programs of the groups (node, bun, python, not the test browsers and their servers) take turns, so that together they hold at most so much memory (7).
All at once they asked for twice the memory of the machine and the processor did little else than move pages (24 December, 15:20). Who is held stands still and loses nothing; after a minute and a half the next one goes on.
Small and short programs never notice it. tsc has its own turns (turns.py)."""
import os, re, signal, subprocess, sys, time
W = '$WORK/'; BUDGET = float(sys.argv[1]) * 1024 if len(sys.argv) > 1 else 7 * 1024
SMALL = 260; TURN = 90; REST = 5
held = {}; begun = {}; cwd = {}
SKIP = re.compile(r'harness/(run|server)\.mjs|run\.mjs --ws|server\.mjs|startall|shoot|par2\.py|again2|/tools/|bin/tsc|vite|TestChrome|claude|Code Helper|guard\.sh|glserver')

def leave(*_):
    for pid in held: tell(pid, signal.SIGCONT)
    sys.exit(0)
def tell(pid, sig):
    try: os.kill(pid, sig)
    except (ProcessLookupError, PermissionError): pass
def ours(pid, command):
    if W + 'lab' in command: return True
    if pid not in cwd:
        out = subprocess.run(['/usr/sbin/lsof', '-a', '-p', str(pid), '-d', 'cwd', '-Fn'], capture_output=True, text=True).stdout
        cwd[pid] = next((l[1:] for l in out.splitlines() if l.startswith('n')), '')
    return cwd[pid].startswith(W + 'lab')
def size(m):
    n = float(re.sub(r'[^0-9.]', '', m) or 0); return n * 1024 if 'G' in m else n / 1024 if 'K' in m else n

signal.signal(signal.SIGTERM, leave); signal.signal(signal.SIGINT, leave); last = ''
while True:
    big = {}
    for l in subprocess.run(['top', '-l', '1', '-o', 'mem', '-n', '160', '-stats', 'pid,mem'], capture_output=True, text=True).stdout.splitlines():
        m = re.match(r'(\d+)\s+([\d.]+[KMGB]\S*)', l)
        if m and size(m[2]) >= SMALL: big[int(m[1])] = size(m[2])
    rows = {}
    if big:
        for l in subprocess.run(['ps', '-o', 'pid=,command=', '-p', ','.join(map(str, big))], capture_output=True, text=True).stdout.splitlines():
            pid, command = l.split(None, 1); pid = int(pid); program = command.split()[0].split('/')[-1]
            if re.match(r'(node|bun-real|realbun|Python|python3?)$', program) and not SKIP.search(command) and ours(pid, command): rows[pid] = (big[pid], command)
    now = time.time()
    for pid in list(held):
        if pid not in rows:   # ended, or it has become small: it goes on
            tell(pid, signal.SIGCONT); del held[pid]
    for pid in list(begun):
        if pid not in rows: del begun[pid]
    for pid in rows: begun.setdefault(pid, now)
    going = sorted((p for p in rows if p not in held), key=lambda p: begun[p])   # who runs longest is first to rest
    total = sum(rows[p][0] for p in going); waiting = sorted(held, key=lambda p: held[p])
    # Too much: those who have had their turn rest, then the youngest
    for pid in [p for p in going if now - begun[p] > TURN] + [p for p in reversed(going) if now - begun[p] <= TURN]:
        if total <= BUDGET or len([p for p in going if p not in held]) <= 1: break
        tell(pid, signal.SIGSTOP); held[pid] = now; total -= rows[pid][0]
    # Room, or somebody has waited long enough: the one who has rested longest goes on
    for pid in waiting:
        if pid in held and total + rows[pid][0] > BUDGET:
            done = [p for p in going if p not in held and now - begun[p] > TURN]
            if done: rest = done[0]; tell(rest, signal.SIGSTOP); held[rest] = now; total -= rows[rest][0]
        if pid in held and (total + rows[pid][0] <= BUDGET or total == 0): tell(pid, signal.SIGCONT); del held[pid]; begun[pid] = now; total += rows[pid][0]
    text = f'{time.strftime("%H:%M:%S")} going {len(rows) - len(held)} with {total / 1024:.1f} GB, held {len(held)} with {sum(rows[p][0] for p in held if p in rows) / 1024:.1f} GB'
    if text[9:] != last: print(text, flush=True); last = text[9:]
    time.sleep(REST)
