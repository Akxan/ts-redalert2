"""Clears a jam: of all runs of the harness that hold a place only KEEP go on, the others sleep (SIGSTOP) and wake up one after the other as soon as one has finished."""
import os,signal,subprocess,time,sys,atexit
R='$WORK/lab/harness/.run/places'; KEEP=int(sys.argv[1]) if len(sys.argv)>1 else 4
def table():
    kids={}; age={}
    for l in subprocess.run(['ps','-Ao','pid=,ppid=,etime='],capture_output=True,text=True).stdout.splitlines():
        p,q,e=l.split(); p,q=int(p),int(q); kids.setdefault(q,[]).append(p)
        d,_,t=e.rpartition('-'); s=0
        for x in t.split(':'): s=s*60+int(x)
        age[p]=s+int(d or 0)*86400
    return kids,age
def tree(p,kids):
    out=[p]
    for k in kids.get(p,[]): out+=tree(k,kids)
    return out
def send(p,sig):
    kids,_=table(); t=tree(p,kids)
    # helpers of the browser are children of the browser, the browser is a child of the run
    for x in (t if sig==signal.SIGCONT else t[::-1]):
        try: os.kill(x,sig)
        except ProcessLookupError: pass
    return len(t)
def holders():
    _,age=table(); return sorted([int(f) for f in os.listdir(R) if f.isdigit() and int(f) in age],key=lambda p:-age[p])
asleep=[]
def wake_all():
    for p in list(asleep): send(p,signal.SIGCONT)
atexit.register(wake_all); signal.signal(signal.SIGTERM,lambda *a: sys.exit(0))
for p in holders()[KEEP:]:
    print('sleep',p,send(p,signal.SIGSTOP),'processes',flush=True); asleep.append(p)
end=time.time()+1500
while asleep and time.time()<end:
    time.sleep(2)
    h=holders(); asleep[:]=[p for p in asleep if p in h]; awake=[p for p in h if p not in asleep]
    if len(awake)<KEEP and asleep:
        p=asleep.pop(0); print(time.strftime('%H:%M:%S'),'wake',p,send(p,signal.SIGCONT),flush=True)
print('done',time.strftime('%H:%M:%S'))
