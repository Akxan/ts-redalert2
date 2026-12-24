# versus.py WORKSPACE [--list kind] : compares src/ of a recovered workspace with the true client sources of the published version (recovery/trial/src)
import json,os,sys,re,difflib,collections
W=os.path.expanduser('~/ts-redalert2-work/'); ws=sys.argv[1]; show=sys.argv[sys.argv.index('--list')+1] if '--list' in sys.argv else None
idx=json.load(open(W+'recovery/index.json'))
true={}
for e in idx:
    p=e[0]
    if p.startswith('/'): p=p[1:]
    if not p.startswith('src/'): continue
    f=W+'recovery/trial/'+p
    if os.path.isfile(f): true[p]=f
print('true sources',len(true),'kinds',collections.Counter(e[1] for e in idx if e[0].lstrip('/').startswith('src/')).most_common(6))
norm=lambda t: re.sub(r'[ \t]+$','',t.replace('\r\n','\n'),flags=re.M).strip()
same=[];diff=[];gone=[];marks=[]
for p,f in sorted(true.items()):
    g=os.path.join(ws,p)
    if not os.path.isfile(g): gone.append(p); continue
    a=open(f,errors='replace').read(); b=open(g,errors='replace').read()
    if '<<<<<<< ' in b: marks.append(p)
    if norm(a)==norm(b): same.append(p)
    else:
        n=sum(1 for l in difflib.unified_diff(norm(b).split('\n'),norm(a).split('\n'),n=0,lineterm='') if l[:1] in '+-' and l[:3] not in('+++','---'))
        diff.append((n,p))
print('same',len(same),'different',len(diff),'missing',len(gone),'with conflict marks',len(marks))
diff.sort(reverse=True)
json.dump({'same':same,'diff':diff,'gone':gone,'marks':marks},open(W+'tmp/versus-'+os.path.basename(ws.rstrip('/'))+'.json','w'))
if show=='diff': [print(n,p) for n,p in diff]
elif show=='gone': [print(p) for p in gone]
else:
    print('largest differences:'); [print('  ',n,p) for n,p in diff[:12]]
    print('missing (folders):',collections.Counter('/'.join(p.split('/')[:5]) for p in gone).most_common(12))
