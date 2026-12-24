#!/usr/bin/env python3
"""keeper2.py [GIGABYTES] [PROGRAMS]: the long programs of the groups (node, bun, python; not the test browsers, their servers and the type checks, which have turns of their own) take turns, so that
together they hold at most so much memory (7) and at most so many of them (7) compute at the same moment. Everybody at once gave each a fifth of a processor, and the pictures that all wait for as well
(24 December, 15:50). Who is held stands still and loses nothing; after a minute somebody else rests. A program that has used less than 8 seconds of the processor is never held."""
import os, re, signal, subprocess, sys, time
W = '$WORK/'; BUDGET = float(sys.argv[1]) * 1024 if len(sys.argv) > 1 else 7 * 1024; MOST = int(sys.argv[2]) if len(sys.argv) > 2 else 7
SMALL = 260; TURN = 60; REST = 4; YOUNG = 8
held = {}; begun = {}; cwd = {}; before = {}; busy = {}
SKIP = re.compile(r'harness/(run|server)\.mjs|run\.mjs --ws|server\.mjs|startall|par2\.py|again2|ts-redalert2-work/tools/|^\S*[Pp]ython3? tools/|\S*Python tools/|bin/tsc|vite|TestChrome|claude|Code Helper|guard\.sh|replay\.noindex/scratchpad|s/340308472179/scratchpad')
PROGRAM = re.compile(r'(node|bun-real|realbun|Python|python3?(\.\d+)?|clang.*|cc1.*|esbuild)$')

def leave(*_):
    for pid in list(held): tell(pid, signal.SIGCONT)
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
def seconds(t):
    s = 0.0
    for x in t.replace('-', ':').split(':'): s = s * 60 + float(x)
    return s

signal.signal(signal.SIGTERM, leave); signal.signal(signal.SIGINT, leave); last = ''; then = time.time()
while True:
    mem = {}
    for l in subprocess.run(['top', '-l', '1', '-o', 'mem', '-n', '160', '-stats', 'pid,mem'], capture_output=True, text=True).stdout.splitlines():
        m = re.match(r'(\d+)\s+([\d.]+[KMGB]\S*)', l)
        if m: mem[int(m[1])] = size(m[2])
    now = time.time(); rows = {}; used = {}
    for l in subprocess.run(['ps', '-Ao', 'pid=,time=,command='], capture_output=True, text=True).stdout.splitlines():
        p = l.split(None, 2)
        if len(p) < 3 or not PROGRAM.search(p[2].split()[0].split('/')[-1]) or SKIP.search(p[2]): continue
        pid = int(p[0]); t = seconds(p[1]); used[pid] = t
        if t < YOUNG and mem.get(pid, 0) < SMALL: continue
        share = (t - before.get(pid, t)) / max(1, now - then)
        if pid not in held: busy[pid] = share > 0.06 or busy.get(pid, True) and share > 0.02
        if (mem.get(pid, 0) >= SMALL or busy.get(pid, True)) and ours(pid, p[2]): rows[pid] = (mem.get(pid, 0), 1 if busy.get(pid, True) else 0, p[2])
    before = used; then = now
    for d in (held, begun, busy, cwd):
        for pid in list(d):
            if pid not in used: d.pop(pid)
    for pid in list(held):
        if pid not in rows: tell(pid, signal.SIGCONT); del held[pid]
    for pid in list(begun):
        if pid not in rows: del begun[pid]
    for pid in rows: begun.setdefault(pid, now)
    going = sorted((p for p in rows if p not in held), key=lambda p: begun[p])
    def full(extra=(0, 0)):
        on = [rows[p] for p in rows if p not in held]
        return sum(r[0] for r in on) + extra[0] > BUDGET or sum(r[1] for r in on) + extra[1] > MOST
    def rest(pid): tell(pid, signal.SIGSTOP); held[pid] = now
    # Too much: first rests who has had a turn, then the youngest
    for pid in [p for p in going if now - begun[p] > TURN] + [p for p in reversed(going) if now - begun[p] <= TURN]:
        if not full() or sum(1 for p in rows if p not in held) <= 1: break
        rest(pid)
    # Room, or somebody has waited long enough: who has rested longest goes on
    for pid in sorted(held, key=lambda p: held[p]):
        if held.get(pid) == now or pid not in held: continue
        if full(rows[pid][:2]):
            done = [p for p in going if p not in held and now - begun[p] > TURN]
            if done: rest(done[0])
        if not full(rows[pid][:2]) or len(held) == len(rows): tell(pid, signal.SIGCONT); del held[pid]; begun[pid] = now
    text = f'{time.strftime("%H:%M:%S")} going {len(rows) - len(held)} with {sum(rows[p][0] for p in rows if p not in held) / 1024:.1f} GB, held {len(held)} with {sum(rows[p][0] for p in held) / 1024:.1f} GB'
    if text[9:] != last: print(text, flush=True); last = text[9:]
    time.sleep(REST)
