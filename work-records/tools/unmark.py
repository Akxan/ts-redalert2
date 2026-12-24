#!/usr/bin/env python3
"""unmark.py [--write] [WORKSPACE …]: resolves conflict marks that the replay left behind, by comparing every way of resolving with the true sources (game/).
Of a block <<<<<<< a ======= b >>>>>>> the candidates are a, b, a+b, b+a, and what stands in the true file between the same neighbours. The one closest to the truth wins."""
import os, sys, subprocess, difflib, collections, re, json
W='$WORK/'; S=W+'replay/scratchpad/'; T=W+'game/'
write='--write' in sys.argv; names=[a for a in sys.argv[1:] if not a.startswith('--')]
L=re.compile(r'^<<<<<<< '); M=re.compile(r'^=======\r?\n?$'); R=re.compile(r'^>>>>>>> '); B=re.compile(r'^\|\|\|\|\|\|\| ')

def parse(lines,i=0,depth=0):
    """List of strings and of blocks (ours, theirs), both again such lists."""
    out=[]; side=None; ours=None
    while i<len(lines):
        l=lines[i]
        if L.match(l):
            block,i=parse_block(lines,i+1); out.append(block); continue
        if depth and (M.match(l) or R.match(l) or B.match(l)): return out,i
        out.append(l); i+=1
    return out,i
def parse_block(lines,i):
    ours,i=parse(lines,i,1)
    if i<len(lines) and B.match(lines[i]): _,i=parse(lines,i+1,1)
    if i<len(lines) and M.match(lines[i]): theirs,i=parse(lines,i+1,1)
    else: theirs=[]
    # a second ======= belongs to a nested leftover: take it into theirs
    while i<len(lines) and M.match(lines[i]): more,i=parse(lines,i+1,1); theirs=theirs+more
    if i<len(lines) and R.match(lines[i]): i+=1
    return (ours,theirs),i

def score(cand,truth_near,truth_all):
    """Lines that the true file has in the same order near the place, minus lines it does not have."""
    if not cand: return 0.0
    sm=difflib.SequenceMatcher(None,cand,truth_near,autojunk=False); hit=sum(b.size for b in sm.get_matching_blocks())
    miss=[c for c in cand if c.strip() and c not in truth_all]
    return hit*1.0-0.9*len(miss)-0.6*(len(cand)-hit-len(miss))

def resolve(tree,truth,notes,where):
    flat=[]; tset=set(truth)
    def place(before):
        """Where in the true file are we? After the last lines before the block that it has too."""
        for n in (6,4,3,2,1):
            key=before[-n:]
            if len(key)<n: continue
            at=[k for k in range(len(truth)-n+1) if truth[k:k+n]==key]
            if len(at)==1: return at[0]+n
        for back in range(1,40):
            if back>len(before): break
            l=before[-back]
            if l.strip() and truth.count(l)==1: return truth.index(l)+1
        return None
    def after(tree,k):
        rest=[]
        for x in tree[k+1:]:
            if isinstance(x,str): rest.append(x)
            else: break
            if len(rest)>=6: break
        return rest
    for k,x in enumerate(tree):
        if isinstance(x,str): flat.append(x); continue
        ours=resolve(x[0],truth,notes,where); theirs=resolve(x[1],truth,notes,where)
        at=place(flat); rest=after(tree,k); near=truth
        end=None
        if at is not None:
            near=truth[max(0,at-3):at+3*(len(ours)+len(theirs))+30]
            for n in (4,3,2,1):
                key=rest[:n]
                if len(key)<n or not ''.join(key).strip(): continue
                hits=[j for j in range(at,min(len(truth),at+3*(len(ours)+len(theirs))+60)) if truth[j:j+n]==key]
                if hits: end=hits[0]; break
        cands={'ours':ours,'theirs':theirs,'ours+theirs':ours+theirs,'theirs+ours':theirs+ours,'none':[]}
        between=truth[at:end] if at is not None and end is not None else None
        if between is not None:
            for name,c in cands.items():
                if c==between: notes.append((where,'exact',name,len(ours),len(theirs))); flat+=c; break
            else:
                best=max(cands,key=lambda n:difflib.SequenceMatcher(None,''.join(cands[n]),''.join(between),autojunk=False).ratio() if len(''.join(cands[n]))+len(''.join(between))<60000 else score(cands[n],between,tset))
                r=difflib.SequenceMatcher(None,''.join(cands[best]),''.join(between),autojunk=False).ratio()
                # The union without doubles: what both sides say, in the order of the truth
                uni=[l for l in between if l in ours or l in theirs]
                ru=difflib.SequenceMatcher(None,''.join(uni),''.join(between),autojunk=False).ratio()
                if ru>r+0.02: notes.append((where,'mixed %.2f'%ru,'lines of both in the order of the truth',len(ours),len(theirs))); flat+=uni
                else: notes.append((where,'near %.2f'%r,best,len(ours),len(theirs))); flat+=cands[best]
        else:
            best=max(cands,key=lambda n:score(cands[n],near,tset)); notes.append((where,'guess',best,len(ours),len(theirs))); flat+=cands[best]
    return flat

def files(d):
    r=subprocess.run(['git','-C',d,'grep','-lE','^<<<<<<< ','--','.',':!*.md'],capture_output=True,text=True).stdout.split('\n')
    return [f for f in r if f]
spaces=[]
for base in ('w/','' ):
    for n in sorted(os.listdir(S+base)):
        d=S+base+n
        if os.path.isdir(d) and os.path.exists(d+'/.git') and (not names or n in names): spaces.append((n,d))
if not names: spaces.append(('repo',W+'replay/repo'))
seen={}; total=collections.Counter()
for n,d in spaces:
    for f in files(d):
        p=d+'/'+f
        try: s=open(p,newline='',encoding='utf8').read()
        except Exception: continue
        if '<<<<<<< ' not in s: continue
        t=T+f
        if not os.path.exists(t): print(n,f,'NOT IN THE TRUTH'); total['no truth']+=1; continue
        key=(f,s)
        if key not in seen:
            notes=[]; truth=open(t,newline='',encoding='utf8').read().splitlines(True); out=''.join(resolve(parse(s.splitlines(True))[0],truth,notes,f)); seen[key]=out
            for x in notes: print(n,*x); total[x[1].split()[0]]+=1
        out=seen[key]
        if write: open(p,'w',newline='',encoding='utf8').write(out)
        total['files']+=1
print(dict(total))
out=W+'tmp/unmark/'; os.makedirs(out,exist_ok=True); index=[]
import hashlib
for (f,s0),r in seen.items():
    h=hashlib.md5(s0.encode()).hexdigest()[:6]; q=out+h+'-'+os.path.basename(f); open(q,'w',newline='',encoding='utf8').write(r); index.append([f,h,q])
json.dump(index,open(out+'index.json','w'))
