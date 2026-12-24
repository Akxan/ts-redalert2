# diverge.py [from] [to]: where the recovered workspaces differ from what the commands printed originally (line counts, change statistics)
import sqlite3,json,re,os,sys,collections
W=os.path.expanduser('~/ts-redalert2-work/'); a=sys.argv[1] if len(sys.argv)>1 else '2026-12-23T13:09'; b=sys.argv[2] if len(sys.argv)>2 else '9'
db=sqlite3.connect(W+'recovery/calls.sqlite'); S='$SCRATCH'
EXT=r'(?:ts|tsx|mjs|py|md|css|json|js|html|sh|ini)'
STAT=re.compile(r'^\s*(\S+\.'+EXT+r')\s+\|\s+(\d+) ',re.M); WC=re.compile(r'^\s*(\d+) (\S+\.'+EXT+r')$',re.M); GREP=re.compile(r'^(\S+\.'+EXT+r'):(\d+):(.{12,90})',re.M)
def facts(o):
    f={}
    for m in STAT.finditer(o): f['stat '+m.group(1)]=m.group(2)
    for m in WC.finditer(o): f['lines '+m.group(2)]=m.group(1)
    for m in GREP.finditer(o): f['text '+m.group(1)+' '+m.group(3).strip()]=m.group(2)
    return f
last={}
for l in open(W+'replay/log/run.jsonl'):
    try: r=json.loads(l)
    except: continue
    if a<=r['start']<b: last[r['id']]=r
same=0; bad=[]; ws=collections.Counter(); good=collections.Counter()
for i,r in sorted(last.items(),key=lambda x:x[1]['start']):
    o=r.get('out') or ''
    if not o: continue
    x=db.execute('select input,output from calls where id=?',(i,)).fetchone(); cmd=json.loads(x[0]).get('command') or ''; p=facts(str(x[1] or '')); q=facts(o)
    w=re.findall(r'(?:cd|-C)\s+"?(?:\$S/w/|\$W/|/private/tmp/[^ ]*?/w/|w/)([\w-]+)',cmd); w=w[0] if w else '-'
    for k in p.keys()&q.keys():
        if p[k]==q[k]: same+=1; good[w]+=1
        else: bad.append((r['start'][5:19],r['agent'][6:14],w,k,p[k],q[k])); ws[w]+=1
print('facts that agree',same,', that differ',len(bad)); print('by workspace (differ/agree):',[(w,n,good[w]) for w,n in ws.most_common(30)])
seen=set()
for s,g,w,k,x,y in bad:
    f=k.split(' ')[1]
    if (w,f) in seen: continue
    seen.add((w,f)); print(s,g,w,k[:90],'was',x,'now',y)
    if len(seen)>int(os.environ.get('MAX','45')): break
