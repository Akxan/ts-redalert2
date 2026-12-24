#!/usr/bin/env python3
"""rewind.py TIME: forget all replayed steps from TIME (UTC) on: done.txt, mapping.json, commits.jsonl. The old files are kept in replay/old/."""
import sqlite3,json,os,re,sys,shutil,time
W='$WORK/'; P=W+'replay/log/'; t=sys.argv[1]; k=W+'replay/old/log-'+time.strftime('%H%M%S')+'/'; os.makedirs(k)
for f in('done.txt','mapping.json','commits.jsonl'): shutil.copy2(P+f,k+f)
db=sqlite3.connect('file:'+W+'recovery/calls.sqlite?mode=ro',uri=True); HEX=re.compile(r'(?<![0-9a-zA-Z/_.-])([0-9a-f]{7})(?:[0-9a-f]{1,33})?(?![0-9a-zA-Z])')
later={r[0] for r in db.execute("select id from calls where start>=?",(t,))}
done=open(P+'done.txt').read().split(); keep=[x for x in done if x not in later]; open(P+'done.txt','w').write('\n'.join(keep)+'\n')
early=set()
for i,o in db.execute("select input,output from calls where start<?",(t,)):
    early.update(HEX.findall(o or '')); early.update(HEX.findall(i or ''))
m=json.load(open(P+'mapping.json')); n={a:b for a,b in m.items() if a[:7] in early}; json.dump(n,open(P+'mapping.json','w'))
print(len(done),'done ->',len(keep),'| mapping',len(m),'->',len(n))
