#!/bin/zsh
# cpu.sh [SECONDS]: who uses the processor, by kind of program and by group (workspace below lab/w), measured over SECONDS (default 8).
A=$(mktemp) B=$(mktemp); N=${1:-8}
ps -Ao pid=,cputime=,nice=,state=,command= > $A; sleep $N; ps -Ao pid=,cputime=,nice=,state=,command= > $B
python3 - $A $B $N <<'P'
import sys,re,collections
def read(f):
    r={}
    for l in open(f,errors='replace'):
        p=l.split(None,4)
        if len(p)<5: continue
        t=0.0
        for x in p[1].replace('-',':').split(':'): t=t*60+float(x)
        r[p[0]]=(t,p[2],p[3],p[4])
    return r
a,b=read(sys.argv[1]),read(sys.argv[2]); n=float(sys.argv[3]); kind=collections.Counter(); group=collections.Counter(); one=[]
def what(c):
    if 'TestChrome' in c: return 'test browser, drawing' if 'gpu-process' in c else 'test browser, page' if 'renderer' in c else 'test browser, rest'
    if '/tsc' in c: return 'type checks'
    if 'bun-real' in c or 'bun.exe' in c: return 'bun tests' if ' test' in c else 'bun, other'
    if 'server.mjs' in c and 'harness' in c: return 'test servers'
    if 'harness/run.mjs' in c: return 'harness itself'
    if 'par2.py' in c: return 'recovery'
    if re.search(r'(^|/)node ',c): return 'node, other'
    if 'ython' in c: return 'python'
    if 'claude' in c: return 'claude'
    if 'Google Chrome' in c: return 'player: Chrome'
    if 'Visual Studio Code' in c or '.vscode' in c: return 'player: VS Code'
    if 'mds' in c or 'mdworker' in c: return 'Spotlight'
    if 'WindowServer' in c or 'kernel_task' in c: return 'system'
    if re.search(r'clang|\bcc1|c\+\+|/ld ',c): return 'compilers'
    if re.search(r'\bgit\b',c): return 'git'
    if 'grep' in c or '/find' in c: return 'grep and find'
    return 'other'
for p,(t,ni,st,c) in b.items():
    d=(t-a[p][0] if p in a else t)/n*100
    if d<=0.5: continue
    kind[what(c)]+=d; m=re.search(r'lab/w/([\w-]+?)(?:-tmp)?(?:/|\s|$)',c); group[m.group(1) if m else '-']+=d; one.append((d,ni,c))
print('sum %.0f of 1200 %%'%sum(kind.values()))
for k,v in kind.most_common(20): print('%6.0f %%  %s'%(v,k))
print('by group:',', '.join('%s %.0f'%x for x in group.most_common(24)))
for d,ni,c in sorted(one,reverse=True)[:14]: print('%5.0f %% nice %s %s'%(d,ni,re.sub(r'$WORK/|~/Documents/个人项目/','',c)[:150]))
P
rm -f $A $B
