#!/usr/bin/env python3
"""needed-sounds.py WORKSPACE [--files]: which sound and music files the lists of the client name, and which of them are not on the disk."""
import re, os, sys, json
ws = sys.argv[1]; names = '--files' in sys.argv
base = ws + '/public/res/sound'
have = {os.path.relpath(os.path.join(d, f), base).rsplit('.', 1)[0] for d, _, fs in os.walk(base) for f in fs if not f.startswith('.')}
total = missing = 0; used = set()
for d, _, fs in os.walk(ws + '/src'):
    for f in fs:
        if not re.search(r'ecordings\.ts$', f): continue
        s = open(os.path.join(d, f)).read()
        files = list(dict.fromkeys(re.findall(r"\[\s*[\"']([A-Za-z0-9_\-/]+)[\"']\s*,\s*[\d.]+\s*,", s))); used |= set(files)
        m = [x for x in files if x not in have]; total += len(files); missing += len(m)
        print(os.path.relpath(os.path.join(d, f), ws), 'files', len(files), 'missing', len(m)); 
        if m and names: print('   ', ' '.join(m))
print('needed', total, 'missing', missing, 'on the disk', len(have), 'not named by a list', len(have - used), sorted(have - used)[:12])
