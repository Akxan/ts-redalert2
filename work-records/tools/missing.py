# Every import in the sources whose file is not there. Type-only ones do no harm in the browser, the others break a page.
import os,re,sys,collections
R=sys.argv[1] if len(sys.argv)>1 else '$WORK/game'
IMP=re.compile(r"""(?:^|[;\n}])\s*(import|export)\s+(type\s+)?([^'"`;]*?)\s*(?:from\s*)?['"]([^'"\n]+)['"]|(?:import|URL)\(\s*(?:/\*[^*]*\*/\s*)?['"]([^'"\n]+)['"]""")
def find(base,p):
    p=p.split('?')[0]
    if p.startswith('@/'): q=os.path.join(R,'src',p[2:])
    elif p.startswith('.'): q=os.path.normpath(os.path.join(base,p))
    else: return True
    c=[q]+[q+e for e in('.ts','.tsx','.js','.json','.css','/index.ts','/index.tsx')]
    if q.endswith('.js'): c+=[q[:-3]+'.ts',q[:-3]+'.tsx']
    return True if any(os.path.isfile(x) for x in c) else os.path.relpath(q,R)
types=collections.defaultdict(set); real=collections.defaultdict(set)
for d,ds,fs in os.walk(os.path.join(R,'src')):
    if '/test' in d[len(R):]: continue
    for f in fs:
        if not f.endswith(('.ts','.tsx','.js')): continue
        s=open(os.path.join(d,f),encoding='utf8').read(); s=re.sub(r'/\*.*?\*/','',s,flags=re.S)
        for m in IMP.finditer(s):
            p=m.group(4) or m.group(5)
            if not p: continue
            r=find(d,p)
            if r is True: continue
            names=(m.group(3) or '').strip()
            only=bool(m.group(2)) or names.startswith('{') and names.strip('{} \n') and all(x.strip().startswith('type ') for x in names.strip('{} \n').split(',') if x.strip())
            (types if only else real)[r].add(os.path.relpath(os.path.join(d,f),R))
print('BREAKS A PAGE',len(real))
for k,v in sorted(real.items()): print('  ',k,'<-',', '.join(sorted(v))[:140])
print('TYPES ONLY',len(types)); print('  ',' '.join(sorted(types)))
