#!/usr/bin/env python3
"""fastclone.py SRC DST: copy on write of a scratchpad: one clonefile() call for each entry and each workspace below w/."""
import ctypes,os,sys,time
from concurrent.futures import ThreadPoolExecutor
libc=ctypes.CDLL(None,use_errno=True); libc.clonefile.argtypes=[ctypes.c_char_p,ctypes.c_char_p,ctypes.c_uint32]
src,dst=sys.argv[1].rstrip('/'),sys.argv[2].rstrip('/'); t=time.time()
assert os.path.isdir(src) and not os.path.lexists(dst),'source missing or target there already'
os.makedirs(dst+'/w'); jobs=[(src+'/'+e,dst+'/'+e) for e in os.listdir(src) if e!='w']+[(src+'/w/'+e,dst+'/w/'+e) for e in os.listdir(src+'/w')]
def one(j):
    a,b=j
    if libc.clonefile(a.encode(),b.encode(),1): return a,os.strerror(ctypes.get_errno())
with ThreadPoolExecutor(6) as x: bad=[r for r in x.map(one,jobs) if r]
print(len(jobs),'entries in',round(time.time()-t,1),'s;',len(bad),'not cloned',bad[:5])
