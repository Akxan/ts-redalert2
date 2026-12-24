#!/usr/bin/env python3
"""cure-all.py [--write]: repairs the state of 04:30Z in all recovered workspaces: published content where nobody writes later, resolved conflicts elsewhere, the terrain module from the record."""
import subprocess,sys,os,json,hashlib,re
W='$WORK/'; S=W+'replay/scratchpad/w/'; T=W+'tmp/truth/'; write='--write' in sys.argv
solved={(f,h):open(q,encoding='utf8',newline='').read() for f,h,q in json.load(open(W+'tmp/unmark/index.json'))}
MODULE='src/engine/vfx/terrain/TerrainModule.ts'; module=open(W+'tmp/TerrainModule.0430.ts').read()
TRUE={'src/engine/vfx/terrain/TileParts.ts','src/performance/quality/VisualQuality.ts','src/engine/vfx/sound/Nature.ts','src/engine/vfx/terrain/terrainShader.ts','src/engine/vfx/wreck/art/shellArt.ts',
      'src/engine/gfx/drawable/PalDrawable.ts','src/gui/MobileTouchControls.ts','src/gui/screen/game/worldInteraction/placementMode/PlacementGrid.ts','src/gui/screen/mainMenu/lobby/MapPreviewRenderer.ts'}
FULL=set(); SKIP={'full3d'}   # nothing from the published version is put in: later merges bring it. full3d only moves on by fast forward.
later=json.load(open(W+'tmp/later-written.0430.json'))
def git(d,*a,**k): return subprocess.run(['git','-C',d,*a],capture_output=True,text=True,**k)
truth=[os.path.relpath(os.path.join(d,f),T) for b in('src','public/css') for d,_,fs in os.walk(T+b) if '/src/test' not in d for f in fs]
for ws in sorted(os.listdir(S)):
    d=S+ws
    if ws in SKIP or not os.path.isdir(d+'/src') or not os.path.exists(d+'/.git'): continue
    out={}; unknown=[]
    r=subprocess.run(['grep','-rlE','^<<<<<<< ',d+'/src','--include=*.ts','--include=*.tsx'],capture_output=True,text=True).stdout.split('\n')
    for p in filter(None,r):
        f=p[len(d)+1:]; s=open(p,encoding='utf8',newline='').read(); h=hashlib.md5(s.encode()).hexdigest()[:6]
        if f==MODULE: out[f]=module
        elif f in TRUE: out[f]=open(T+f,encoding='utf8').read()
        elif ws=='craters-3d' and f.endswith('/SpriteBatch.ts'): out[f]=git(S+'m3d','show','HEAD:'+f).stdout
        elif (f,h) in solved: out[f]=solved[f,h]
        else: unknown.append(f)
    m=d+'/'+MODULE
    if os.path.exists(m) and open(m).read().count('\n')<20: out[MODULE]=module
    if ws in FULL:
        for f in truth:
            if os.path.basename(f) in later or f in out: continue
            t=open(T+f,'rb').read(); p=d+'/'+f
            if not os.path.exists(p) or open(p,'rb').read()!=t: out[f]=t
    if not out: continue
    bad=[f for f,s in out.items() if (s if isinstance(s,str) else s.decode('utf8','replace')).startswith('<<<<<<<') or '\n<<<<<<< ' in (s if isinstance(s,str) else s.decode('utf8','replace'))]
    print(ws,len(out),'files',('unknown '+' '.join(unknown)) if unknown else '',('STILL MARKED '+' '.join(bad)) if bad else '')
    if not write: continue
    for f,s in out.items():
        p=d+'/'+f; os.makedirs(os.path.dirname(p),exist_ok=True)
        open(p,'wb').write(s if isinstance(s,bytes) else s.encode())
    busy=any(os.path.exists(d+'/.git/'+x) for x in('MERGE_HEAD','CHERRY_PICK_HEAD','rebase-merge','rebase-apply'))
    names='\0'.join(out)
    git(d,'add','-f','--pathspec-from-file=-','--pathspec-file-nul',input=names)
    if not busy:
        env=dict(os.environ,GIT_AUTHOR_DATE='2026-12-24T05:29:58+0100',GIT_COMMITTER_DATE='2026-12-24T05:29:58+0100')
        r=subprocess.run(['git','-C',d,'-c','user.name=Akxan','-c','user.email=137117276+Akxan@users.noreply.github.com','commit','-q','--no-verify','--only','-m','restore: files that the replay had lost or left in conflict','--pathspec-from-file=-','--pathspec-file-nul'],input=names,capture_output=True,text=True,env=env)
        if r.returncode: print('  commit:',(r.stdout+r.stderr)[:200])
    else: print('  in the middle of a merge, not committed')
