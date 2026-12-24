# Old numbers of the first commits of workspaces ("baseline ..."), read from what the original commands printed, and their new counterparts.
import sqlite3,json,os,re,collections,subprocess,sys
db=sqlite3.connect('recovery/calls.sqlite'); c=db.cursor()
mapping=json.load(open('replay/log/mapping.json'))
S='replay/scratchpad/w/'
found=collections.defaultdict(collections.Counter)
for i,st,cwd,inp,out in c.execute("select id,start,cwd,input,output from calls where name like 'Bash%' and output like '%baseline%' order by start"):
    cmd=json.loads(inp).get('command') or ''
    for m in re.finditer(r'(?m)^\s*(?:\*\s*)?([0-9a-f]{7,40})\s+(?:\([^)]*\)\s+)?(baseline[^\n]*)',str(out)):
        # the workspace that the command had entered last
        ws=re.findall(r'(?:cd|-C)\s+"?(?:\$S/w/|\$W/|/private/tmp/[^ ]*/w/|\.\./|w/)([\w-]+)',cmd)
        if cwd and '/w/' in cwd: ws=ws or [cwd.split('/w/')[1].split('/')[0]]
        for w in set(ws): found[w][(m.group(1)[:7],m.group(2)[:60])]+=1
new={}
for w,cn in found.items():
    d=S+w
    if not os.path.isdir(d+'/.git'): continue
    roots=subprocess.run(['git','-C',d,'log','--format=%H %s','--all','--grep=^baseline'],capture_output=True,text=True).stdout.splitlines()
    for (h,subj),n in cn.most_common(6):
        if h in mapping or h in new: continue
        cand=[r.split(' ',1) for r in roots]
        same=[x for x in cand if x[1][:60]==subj]
        if len(same)==1 : new[h]=(same[0][0],w,subj)
        elif len(cand)==1 and not same: new[h]=(cand[0][0],w,subj+' ~ '+cand[0][1])
for h,(n,w,s) in new.items(): print(h,'->',n[:7],w,s[:70])
print(len(new),'new pairs')
if '--write' in sys.argv:
    for h,(n,w,s) in new.items(): mapping[h]=n
    json.dump(mapping,open('replay/log/mapping.json','w'))
