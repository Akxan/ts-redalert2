# history.py Name.ts [folder part]: all calls in the record that write or change a file, oldest first
import sqlite3,json,re,sys
c=sqlite3.connect('$WORK/recovery/calls.sqlite'); n=sys.argv[1]; part=sys.argv[2] if len(sys.argv)>2 else ''
for id,s,a,k,i,e in c.execute("select id,start,agent,name,input,error from calls where name in('Bash','Write','Edit') and input like ? order by start",('%'+n+'%',)):
    d=json.loads(i); t=d.get('command') or ''
    if k=='Bash':
        if not re.search(r'(>|tee|sed -i|cp|mv|git (add|checkout|apply))[^\n]*'+re.escape(n)+r"|['\"][^'\"\n]*"+re.escape(n)+r"['\"]",t): continue
        kind='heredoc' if re.search(r'cat\s*>\s*\S*'+re.escape(n)+r'\s*<<',t) else 'python' if 'python3' in t else 'other'
    else: kind=k; t=d['file_path']
    if part and part not in t: continue
    m=re.search(r'[^\n]*'+re.escape(n)+r'[^\n]*',t)
    print(s[5:19],a[-17:][:8] if a.startswith('agent') else 'MAIN',kind,'ERR' if e else '',id[-6:],m.group(0).strip()[:150] if m else '')
