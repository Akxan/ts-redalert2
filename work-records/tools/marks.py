#!/usr/bin/env python3
"""marks.py: files with conflict marks in the recovered workspaces, by file and version of the file."""
import os, subprocess, collections, hashlib
from concurrent.futures import ThreadPoolExecutor
S='$WORK/replay/scratchpad/w/'
def look(d):
    p=S+d
    if not os.path.isdir(p+'/src'): return []
    r=subprocess.run(['grep','-rlE','^<<<<<<< ',p+'/src','--include=*.ts','--include=*.tsx'],capture_output=True,text=True).stdout.split('\n')
    return [(f[len(p)+1:],hashlib.md5(open(f,'rb').read()).hexdigest()[:6],d) for f in r if f]
with ThreadPoolExecutor(6) as ex: rows=[x for l in ex.map(look,sorted(os.listdir(S))) for x in l]
g=collections.defaultdict(list)
for f,h,d in rows: g[f,h].append(d)
for (f,h),ds in sorted(g.items()): print(f,h,len(ds),' '.join(ds)[:300])
