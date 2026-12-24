#!/usr/bin/env python3
"""brought.py: which files do the merges after 04:30Z bring into the trunk? (from the first run of the stage; commits "restore:" do not count). Writes tmp/brought.json {file: [from]}."""
import subprocess,json,re,collections
W='$WORK/'; M=W+'replay/scratchpad/w/m3d'
def git(*a): return subprocess.run(['git','-C',M,*a],capture_output=True,text=True).stdout
base=git('log','--format=%H','--grep=^restore: files').split()[-1]
out=collections.defaultdict(set)
for l in git('log','--first-parent','--format=%H %P|%s',base+'..HEAD').splitlines():
    h,s=l.split('|',1); p=h.split()
    if len(p)>2:
        n=0
        for q in p[2:]:
            for c in git('log','--no-merges','--format=%H|%s',p[1]+'..'+q).splitlines():
                x,t=c.split('|',1)
                if t.startswith('restore:'): continue
                for f in git('show','--name-only','--format=',x).split('\n'):
                    if f: out[f].add('merge '+s[:60]); n+=1
        print(p[0][:7],'merge',n,'files |',s[:110])
    else: print(p[0][:7],len(git('show','--name-only','--format=',p[0]).split()),'files |',s[:110])
patch=W+'replay/scratchpad/w/bodies/onto-m3d-62e9533.patch'
for l in open(patch,errors='replace'):
    m=re.match(r'\+\+\+ b/(\S+)',l)
    if m: out[m.group(1)].add('patch bodies')
json.dump({k:sorted(v) for k,v in out.items()},open(W+'tmp/brought.json','w')); print(len(out),'files brought')
