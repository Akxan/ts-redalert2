#!/usr/bin/env python3
"""cure.py WORKSPACE [--write] [--list KIND]: brings a recovered workspace (state of 04:30Z) in line with the published sources wherever nobody has written to a file after that time.
Kinds: same, cured (differs, nobody writes to it later), added (missing, nobody writes to it later), later (differs, somebody writes to it later: only looked at), absent (missing, written later)."""
import subprocess,sys,os,json,difflib,collections,re
W='$WORK/'; S=W+'replay/scratchpad/w/'; ws=sys.argv[1]; d=S+ws+'/'; G=W+'game'; TRUE='5624647'
write='--write' in sys.argv; show=sys.argv[sys.argv.index('--list')+1] if '--list' in sys.argv else None
later=set(json.load(open(W+'tmp/later-written.json')))
truth=W+'tmp/truth/'
if not os.path.isdir(truth):
    os.makedirs(truth); p=subprocess.Popen(['git','-C',G,'archive',TRUE],stdout=subprocess.PIPE); subprocess.run(['tar','-x','-C',truth],stdin=p.stdout,check=True)
kinds=collections.defaultdict(list)
for f in subprocess.run(['git','-C',G,'ls-tree','-r','--name-only',TRUE,'src','public/css','index.html'],capture_output=True,text=True).stdout.split('\n'):
    if not f or f.startswith('src/test/'): continue
    t=open(truth+f,'rb').read(); p=d+f; l=os.path.basename(f) in later
    if not os.path.exists(p): kinds['absent' if l else 'added'].append((f,t.count(b'\n'),0)); continue
    m=open(p,'rb').read()
    if m.replace(b'\r\n',b'\n').rstrip()==t.replace(b'\r\n',b'\n').rstrip(): kinds['same'].append((f,0,0)); continue
    try: a=m.decode().splitlines(); b=t.decode().splitlines()
    except UnicodeDecodeError: kinds['later' if l else 'cured'].append((f,-1,0)); continue
    n=sum(1 for x in difflib.unified_diff(a,b,n=0,lineterm='') if x[:1] in '+-' and x[:3] not in('+++','---'))
    kinds['later' if l else 'cured'].append((f,n,len(b)))
print(ws,{k:len(v) for k,v in sorted(kinds.items())})
if show:
    for f,n,m in sorted(kinds[show],key=lambda r:-r[1]): print('%5d of %5d  %s'%(n,m,f))
if write:
    n=0
    for f,_,_ in kinds['cured']+kinds['added']:
        os.makedirs(os.path.dirname(d+f),exist_ok=True); open(d+f,'wb').write(open(truth+f,'rb').read()); n+=1
    print('written',n)
