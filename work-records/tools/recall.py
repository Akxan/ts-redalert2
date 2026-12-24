#!/usr/bin/env python3
"""recall.py NEEDLE [FROM] [TO]: calls whose recorded output holds NEEDLE (a line of a file), with the length of what was printed: finds full prints of a file."""
import sqlite3,json,sys,re
c=sqlite3.connect('file:$WORK/recovery/calls.sqlite?mode=ro',uri=True)
n=sys.argv[1]; a=sys.argv[2] if len(sys.argv)>2 else '0'; b=sys.argv[3] if len(sys.argv)>3 else '9'
for id,ag,nm,t,i,o in c.execute("select id,agent,name,start,input,output from calls where start>=? and start<? and output like ? order by start",(a,b,'%'+n+'%')):
    d=json.loads(i); q=d.get('command') or d.get('file_path') or json.dumps(d)
    print(t[5:19],ag[-17:-9],nm,id[-6:],'in',len(q),'out',len(o),q[:200].replace('\n',' / '))
