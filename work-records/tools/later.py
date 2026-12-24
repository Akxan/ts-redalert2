#!/usr/bin/env python3
"""later.py FROM: names of files that are really written after FROM (UTC), read-only parts of the commands are left out. Writes tmp/later-written.json."""
import sqlite3,json,re,sys
W='$WORK/'; a=sys.argv[1]
c=sqlite3.connect('file:'+W+'recovery/calls.sqlite?mode=ro',uri=True)
READ=re.compile(r"^\s*(?:\(|\{|then|do|else|time|nice(?: -n \d+)?|sudo|env|[A-Z]\w*=\S*)*\s*(?:grep|egrep|rg|sed -n|cat(?! *>)|head|tail|git (?:-C \S+ )?(?:diff|show|log|grep|status|blame|ls-files|ls-tree|merge-base|rev-parse|rev-list|cat-file|branch|stash list)|ls|wc|cmp|diff|echo|printf|for|if|\[|test|awk|find|sort|uniq|cut|cd|node|bun|perl -e|python3? -c|python3 \S+\.py|sh|bash|zsh|date|sleep|kill|pkill|ps|du|stat|md5|shasum|uptime|jq|xargs|column|tr|open|true|false|wait|export|source|npx|curl)\b")
CREATE=re.compile(r"(?<![<\d&])>{1,2}\s*([^\s;|&<>]+)")
WORD=re.compile(r'[A-Za-z_][\w.-]*\.(?:tsx|ts|css|json|html|mjs|js|ini)\b')
names={}
for t,ag,n,i in c.execute("select start,agent,name,input from calls where start>=? order by start",(a,)):
    d=json.loads(i)
    if n in('Edit','Write','NotebookEdit'):
        for w in WORD.findall(d.get('file_path','').split('/')[-1]): names.setdefault(w,[]).append((t[5:16],ag[-17:-9]))
        continue
    q=d.get('command') or ''
    if not q: continue
    # bodies of here documents stay as they are when a program or a file gets them
    bodies=re.findall(r"<<-?\s*'?\"?(\w+)'?\"?[^\n]*\n(.*?)\n\1\s*(?:\n|$)",q,re.S); shell=re.sub(r"(<<-?\s*'?\"?(\w+)'?\"?[^\n]*)\n.*?\n\2(?=\s|$)",r"\1",q,flags=re.S)
    found=set()
    for _,b in bodies:
        if re.search(r"write\(|write_text|writeFile|\bout\b|save\(|edit\(|sub\(|rep\(|change\(",b): found|=set(WORD.findall(b))
    for part in re.split(r"\n|;|&&|\|\|?",shell):
        found|={w for g in CREATE.findall(part) for w in WORD.findall(g.split('/')[-1])}
        if not READ.match(part): found|=set(WORD.findall(part))
    for w in found: names.setdefault(w,[]).append((t[5:16],ag[-17:-9]))
json.dump(names,open(W+'tmp/later-written.json','w')); print(len(names))
