import re,struct,collections,sys
W='$WORK/'
def ini(p):
    d={};cur=None
    for l in open(p,encoding='latin-1'):
        l=l.split(';')[0].strip()
        if l.startswith('['): cur=d.setdefault(l[1:l.index(']')],{})
        elif '=' in l and cur is not None:
            k,v=l.split('=',1); cur[k.strip()]=v.strip()
    return d
R=ini(W+'stage/gamedata/inimix-rules.ini'); S=ini(W+'stage/gamedata/inimix-sound.ini')
low={k.lower():k for k in S}
names={}
for l in open(W+'tmp/names.txt'):
    n,at,sec,peak=l.split(); names[n]=(at,float(sec),float(peak))
groups=collections.defaultdict(list)
for n,(at,_,_) in names.items(): groups[at].append(n)
side='Russians'
seen={}
for typ in('InfantryTypes','VehicleTypes','AircraftTypes','BuildingTypes'):
    for u in R[typ].values():
        r=R.get(u)
        if not r or side not in r.get('Owner','') or 'Americans' in r.get('Owner','') or r.get('TechLevel','-1')=='-1' and typ!='BuildingTypes': continue
        out=[]
        for k in('MoveSound','WorkingSound','AuxSound1','CreateSound','DieSound','DeploySound','CrushSound','AmbientSound','NotWorkingSound'):
            if r.get(k): out.append((k,r[k]))
        for k in('Primary','Secondary','ElitePrimary'):
            w=R.get(r.get(k,''))
            if w and w.get('Report'):
                for x in re.split(r'[ ,]+',w['Report']): out.append((k,x))
        for k,x in out:
            s=S.get(low.get(x.lower(),''))
            if not s: print(u,k,x,'NO SECTION'); continue
            fs=s.get('Sounds','').replace('$','').split()
            for f in fs:
                f=f.lower().strip('#')
                if f not in names: print(u,k,x,f,'NO FILE'); continue
                at,sec,peak=names[f]
                others=[g for g in groups[at] if g not in fs][:6]
                seen.setdefault((u,k,x),[]).append(f"{f} {sec}s p{peak}"+(f" (also {' '.join(others)})" if others else ''))
for (u,k,x),v in seen.items(): print(u,k,x,'|',' ; '.join(v)[:230])
