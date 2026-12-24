"""Stops test servers nobody uses (no run of the harness for that workspace, no open connection). servers.py [--dry]"""
import json,os,subprocess,glob,re,signal,sys
R='$WORK/lab/harness/.run/servers/'
ps=subprocess.run(['ps','-Ao','pid=,command='],capture_output=True,text=True).stdout
used={os.path.realpath(u if u.startswith('/') else os.path.join('$WORK/lab',u.lstrip('./'))) for u in re.findall(r'--ws[ =](\S+)',ps)}
ports=set(re.findall(r'localhost:(4[23]\d\d)',ps)); n=k=0
for f in glob.glob(R+'*.json'):
    try: d=json.load(open(f))
    except Exception: continue
    ws,pid=os.path.realpath(d['ws']),d['pid']; n+=1
    c=subprocess.run(['lsof','-nP','-a','-p',str(pid),'-iTCP','-sTCP:ESTABLISHED'],capture_output=True,text=True).stdout.count('ESTABLISHED')
    if ws in used or c or str(d['port']) in ports or d.get('version')=='play': continue
    if '--dry' not in sys.argv:
        try: os.kill(pid,signal.SIGTERM); k+=1
        except ProcessLookupError: pass
print(n,'servers,',k,'stopped')
