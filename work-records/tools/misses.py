# misses.py [from] : edits and patches of the replay that found no place
import json,os,sqlite3,sys
W=os.path.expanduser('~/ts-redalert2-work/'); a=sys.argv[1] if len(sys.argv)>1 else '0'
db=sqlite3.connect(W+'recovery/calls.sqlite'); last={}
for l in open(W+'replay/log/run.jsonl'):
    try: r=json.loads(l)
    except: continue
    last[r['id']]=r
for i,r in sorted(last.items(),key=lambda x:x[1]['start']):
    if r['start']<a or not (r.get('edit') or r.get('error')): continue
    x=db.execute('select name,input,agent from calls where id=?',(i,)).fetchone(); d=json.loads(x[1])
    print(r['start'][5:19],x[2][6:14],x[0],r.get('edit'),(d.get('file_path') or '')[-100:],'|',(d.get('old_string') or '')[:110].replace('\n',' / '))
