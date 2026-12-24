"""Saves the unfinished work of every workspace as a commit on branch saved-<time>; index and files stay untouched."""
import os, subprocess, sys, filecmp, tempfile
from concurrent.futures import ThreadPoolExecutor
W = '$WORK'; NEXT = f'{W}/next'; NAME = 'saved-' + sys.argv[1]
WHO = {'GIT_AUTHOR_NAME': 'Akxan', 'GIT_COMMITTER_NAME': 'Akxan', 'GIT_AUTHOR_EMAIL': '137117276+Akxan@users.noreply.github.com', 'GIT_COMMITTER_EMAIL': '137117276+Akxan@users.noreply.github.com'}
def git(d, *a, env=None, inp=None):
    r = subprocess.run(['git', '-C', d, *a], capture_output=True, env={**os.environ, 'GIT_OPTIONAL_LOCKS': '0', **WHO, **(env or {})}, input=inp)
    if r.returncode: raise RuntimeError(f'{a[0]}: {r.stderr.decode()[:200]}')
    return r.stdout
def save(d):
    try:
        changed = [p for p in git(d, 'diff', '--name-only', '-z', 'HEAD').split(b'\0') if p]
        new = []
        for p in git(d, 'ls-files', '-o', '--exclude-standard', '-z').split(b'\0'):
            if not p: continue
            s = p.decode(); a, b = f'{d}/{s}', f'{NEXT}/{s}'
            if os.path.isfile(a) and not (os.path.isfile(b) and filecmp.cmp(a, b, shallow=False)): new.append(p)
        head = git(d, 'rev-parse', '--short', 'HEAD').decode().strip()
        if not changed and not new: return f'{d[len(W)+1:]:26s} clean at {head}'
        size = sum(os.path.getsize(f'{d}/{p.decode()}') for p in changed + new if os.path.isfile(f'{d}/{p.decode()}'))
        with tempfile.TemporaryDirectory() as t:
            e = {'GIT_INDEX_FILE': f'{t}/index'}
            git(d, 'read-tree', 'HEAD', env=e)
            git(d, 'update-index', '--add', '--remove', '-z', '--stdin', env=e, inp=b'\0'.join(changed + new) + b'\0')
            tree = git(d, 'write-tree', env=e).decode().strip()
        c = git(d, 'commit-tree', tree, '-p', 'HEAD', '-m', f'Unfinished work of {os.path.basename(d)}, saved {sys.argv[1]}\n\nCo-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>').decode().strip()
        git(d, 'update-ref', f'refs/heads/{NAME}', c)
        return f'{d[len(W)+1:]:26s} SAVED {c[:8]} on {head}: {len(changed)} changed, {len(new)} new, {size//1024} KB'
    except Exception as x: return f'{d[len(W)+1:]:26s} FAILED {x}'
dirs = [f'{W}/lab/w/{n}' for n in sorted(os.listdir(f'{W}/lab/w')) if os.path.isdir(f'{W}/lab/w/{n}/.git')] + [f'{W}/{n}' for n in ('game', 'next', 'publish')]
with ThreadPoolExecutor(4) as x:
    for r in x.map(save, dirs): print(r, flush=True)
