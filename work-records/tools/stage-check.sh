#!/bin/zsh
# After a stage of the replay: stage-check.sh FROM TO LOGFILE NAME   (times in UTC as in the calls). Compares, looks for damage, makes a snapshot. All parts run at the same time.
W=$WORK; FROM=$1 TO=$2 LOG=$3 NAME=$4; S=$W/replay/scratchpad; O=$(mktemp -d $W/tmp/check-XXXX)
(echo "== end:"; grep -E "^END|^-- " $LOG | tail -1 | cut -c1-200) > $O/1
(echo "== facts"; MAX=14 python3 $W/tools/diverge.py $FROM $TO 2>&1 | cut -c1-230) > $O/2 &
(echo "== edits without a place"; python3 $W/tools/misses.py $FROM 2>&1 | cut -c1-230 | head -12) > $O/3 &
(echo "== conflict marks"; python3 $W/tools/marks.py 2>&1 | cut -c1-230 | head -40) > $O/4 &
(echo "== workspaces without a commit or with a stale lock"; print -l $S/w/*(N/) $W/replay/repo | xargs -P 8 -I{} sh -c 'd="{}"; git -C "$d" rev-parse -q --verify HEAD >/dev/null 2>&1 || { [ -d "$d/src" ] && echo "$(basename $d): no commit"; }; [ -e "$d/.git/index.lock" ] && echo "$(basename $d): lock"; true' | head -20) > $O/5 &
(echo "== cut off or refused"; python3 - $FROM $TO <<'P'
import json,sys,sqlite3,os
W=os.path.expanduser('~/ts-redalert2-work/'); a,b=sys.argv[1:3]; db=sqlite3.connect(W+'recovery/calls.sqlite'); last={}
for l in open(W+'replay/log/run.jsonl'):
    try: r=json.loads(l)
    except: continue
    if a<=r['start']<b: last[r['id']]=r
cut=[r for r in last.values() if r.get('cut') or r.get('timeout') or r.get('killed')]
print(len(last),'steps,',len(cut),'cut off')
n=0
for r in sorted(cut,key=lambda r:r['start']):
    x=db.execute('select input from calls where id=?',(r['id'],)).fetchone(); c=json.loads(x[0]).get('command') or ''
    if any(k in c for k in ('git ','mkfrom','mkclone','cp -','mv ','cat >','python3 - <<','merge')) and n<16: n+=1; print(r['start'][5:19],r['agent'][6:14],r.get('seconds'),c[:170].replace('\n',' / '))
P
) > $O/6 &
(echo "== commits known by their old number"; python3 - <<'P'
import json,os
W=os.path.expanduser('~/ts-redalert2-work/replay/log/mapping.json'); m=json.load(open(W)); m=m if isinstance(m,dict) else {}
for k in '2c87f40 799eb3b 42b8248 e426f31 225a940 494050e fb939e7 1a22487 331acb3 8ebedc7 c96a26c 3a980e7 1db9735 4272efc 014e655 f842c30 098f75d ea75d3b 24017b8 f7f9b0e 7fb35a4 0699e0b 156bf94 a1b5829'.split():
    v=[y for x,y in m.items() if x.startswith(k)]; print(k,(v[0][:8] if v else '-'),end='  ')
print()
P
) > $O/7 &
(if [ -n "$NAME" ]; then D=$W/replay/snap/b2-$NAME; if [ -e $D ]; then echo "snapshot $D is there already"; else mkdir -p $D && for e in $W/replay/scratchpad/*(DN) ; do case ${e:t} in w) mkdir -p $D/scratchpad/w; print -l $e/*(DN) | xargs -P 6 -I{} cp -Rc {} $D/scratchpad/w/ ;; *) mkdir -p $D/scratchpad; cp -Rc $e $D/scratchpad/ ;; esac; done 2>/dev/null; echo "snapshot $D made"; fi; fi) > $O/8 &
wait
cat $O/*
