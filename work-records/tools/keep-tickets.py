#!/usr/bin/env python3
"""keep-tickets.py: whoever loses the place in the queue of the test harness (gave up, was cut off) keeps the turn: the next run of the same workspace goes on from the old time."""
import os,re,subprocess,time
R='$WORK/lab/harness/.run/'; os.makedirs(R+'lost',exist_ok=True); seen={}
def alive(p):
    try: os.kill(p,0); return True
    except OSError: return False
def place(ws,pid):
    if not ws.startswith('/'):
        d=subprocess.run(['/usr/sbin/lsof','-a','-p',pid,'-d','cwd','-Fn'],capture_output=True,text=True).stdout
        d=next((l[1:] for l in d.splitlines() if l.startswith('n')),''); ws=os.path.normpath(d+'/'+ws)
    return re.sub(r'^.*/lab/(w/)?','',ws.rstrip('/')).replace('/','+')
while True:
    try: now=set(os.listdir(R+'queue'))
    except OSError: now=set()
    new=[t for t in now if t not in seen and re.fullmatch(r'\d+-\d+',t)]
    for t in new:
        c=subprocess.run(['/bin/ps','-o','command=','-p',t.split('-')[1]],capture_output=True,text=True).stdout
        m=re.search(r'--ws[ =](\S+)',c)
        if m: seen[t]=place(m.group(1),t.split('-')[1])
    for t,ws in list(seen.items()):
        since,pid=t.split('-'); pid=int(pid)
        if t in now and alive(pid): continue
        del seen[t]
        if alive(pid) or since.startswith('0000'): continue      # it has its place now
        f=R+'lost/'+ws
        try: old=int(open(f).read())
        except Exception: old=0
        if not old or int(since)<old or time.time()*1000-old>3*3600e3:
            open(f,'w').write(since); print(time.strftime('%H:%M:%S'),ws,'keeps the turn of',time.strftime('%H:%M:%S',time.localtime(int(since)/1000)),flush=True)
    time.sleep(2)
