"""Writes one handover note per agent of the interrupted workflows: last own summary, what it said and did since."""
import json, os, re, sys
P = '~/.claude/projects/project/9e2485ef-61b9-4092-9957-b99686a600dd/subagents/workflows'
OUT = '$WORK/lab/handover'
RUNS = sys.argv[1:]
def text_of(c):
    if isinstance(c, str): return c
    return '\n'.join(b.get('text', '') for b in c if isinstance(b, dict) and b.get('type') == 'text')
for run in RUNS:
    started, done = {}, set()
    for l in open(f'{P}/{run}/journal.jsonl'):
        x = json.loads(l)
        if x.get('type') == 'started': started[x['agentId']] = x.get('label') or x['agentId']
        if x.get('type') == 'result': done.add(x.get('agentId'))
    for aid, label in started.items():
        if aid in done: continue
        f = f'{P}/{run}/agent-{aid}.jsonl'
        if not os.path.exists(f): print('no record', label); continue
        rows, summary, first = [], '', ''
        for l in open(f):
            try: x = json.loads(l)
            except Exception: continue
            if x.get('type') not in ('assistant', 'user'): continue
            m = x.get('message') or {}
            c = m.get('content')
            t = (x.get('timestamp') or '')[11:16]
            if x['type'] == 'user':
                s = text_of(c)
                if not first and s: first = s
                if 'being continued from a previous conversation' in s: summary, rows = s, []
                continue
            for b in c if isinstance(c, list) else []:
                if b.get('type') == 'text' and b['text'].strip(): rows.append((t, 'SAID', b['text'].strip()))
                if b.get('type') == 'tool_use':
                    i = b.get('input') or {}
                    d = i.get('description') or i.get('file_path') or ''
                    k = (i.get('command') or i.get('new_string') or i.get('content') or '')
                    rows.append((t, b['name'], f'{d} | {k[:420]}'))
        said = [r for r in rows if r[1] == 'SAID'][-40:]
        did = [r for r in rows if r[1] != 'SAID'][-45:]
        name = re.sub(r'[^a-z0-9-]+', '-', label.lower())
        with open(f'{OUT}/{name}.md', 'w') as o:
            o.write(f'# Handover for "{label}" (interrupted 24 December 15:57, times below are UTC = local minus 1 h)\n\nFull record: `{f}` (one JSON per line; search it with python or grep, do not print it whole).\n\n')
            if summary: o.write('## The last summary your predecessor wrote\n\n' + summary[:30000] + '\n\n')
            o.write('## What it said since\n\n' + '\n'.join(f'- {t} {s[:900]}' for t, _, s in said) + '\n\n')
            o.write('## Its last steps\n\n' + '\n'.join(f'- {t} {n}: {s}' for t, n, s in did) + '\n')
        print(f'{run} {label:24s} summary {len(summary):6d} said {len(said):3d} -> {name}.md {os.path.getsize(f"{OUT}/{name}.md")//1024} KB')
