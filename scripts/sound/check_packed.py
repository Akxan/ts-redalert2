"""Holds the packed recordings of an app against the lists that name them.

python3 check_packed.py [<workspace>] [--only word,word] [--json out.json] [--quiet]

For every file of the four lists: it is there, decodes without a complaint, is as long as the list says, has a sound in every take
and silence between them, is as loud as the list says (within 0.5 dB), is not clipped, and a loop runs from its end into its
start without a joint. Last comes the VERSION of each list, which is a hash over the bytes of all its files: if that fits, every
file is the one that the list was made with. Ends with an error if anything is wrong.
"""
import hashlib
import json
import re
import subprocess
import sys
from pathlib import Path

import numpy as np
from scipy import signal

from pack_env import LEAD, PAUSE, RATE, ROUND_MARGIN, loudness

# Title, list, folder that the app puts in front of the names of the files.
LISTS = [('surroundings', 'src/engine/vfx/sound/recordings.ts', ''), ('storms', 'src/engine/vfx/sound/stormRecordings.ts', ''),
         ('electricity in water', 'src/engine/vfx/sound/voltRecordings.ts', ''),
         ('the dead', 'src/engine/vfx/sound/horde/hordeRecordings.ts', ''),
         ('menu', 'src/gui/screen/mainMenu/backdrop/sound/recordings.ts', ''), ('interface', 'src/engine/sound/uiRecordings.ts', 'ui/')]
# A frame of an MP3 lasts 0.026 seconds.
FRAME = 1152 / RATE
MOST_OFF = 0.5
# Beside the sound around it, in dB. What lies further below is covered by it.
LOUDEST_CLICK = -8


def read_list(path):
    """VERSION, {file: (is loop, [(start, seconds, loudness), ...])} in the order in which the packer wrote them."""
    text, files, is_loop = path.read_text(), {}, False
    for line in text.split('\n'):
        if line.startswith('export const'):
            is_loop = 'LOOPS' in line
        for file, *numbers in re.findall(r'\["([\w/]+)", ([\d.]+), ([\d.]+), (-?[\d.]+)\]', line):
            files.setdefault(file, (is_loop, []))[1].append(tuple(map(float, numbers)))
    return re.search(r'VERSION = "(\w+)"', text)[1], files


def decode(path):
    """Samples (n, channels) and what the decoder complained about."""
    info = subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'a:0', '-show_entries', 'stream=channels,sample_rate', '-of', 'csv=p=0', str(path)], capture_output=True, text=True)
    if info.returncode or not info.stdout.strip():
        return None, info.stderr.strip() or 'no sound in it'
    rate, channels = map(int, info.stdout.strip().split(',')[:2])
    done = subprocess.run(['ffmpeg', '-v', 'warning', '-err_detect', 'explode', '-i', str(path), '-f', 'f32le', '-'], capture_output=True)
    text = done.stderr.decode().strip()
    if rate != RATE:
        text += f' rate {rate}'
    return np.frombuffer(done.stdout, '<f4').reshape(-1, channels).astype(float), text


def level_db(x):
    return 20 * np.log10(np.abs(x).max() + 1e-9) if len(x) else -180.0


def part(x, start, end):
    return x[max(0, round(start * RATE)):max(0, round(end * RATE))]


def flat_tops(x, run=4):
    """Places where some samples in a row stand at the highest level: what clipping leaves behind."""
    top = np.abs(x).max()
    at = (np.abs(x) > 0.9995 * top) & (np.abs(x) > 0.9)
    return int(sum(np.convolve(side, np.ones(run), 'valid').max(initial=0) >= run for side in at.T.astype(float)))


def joint(x, start, seconds):
    """The app jumps from start + seconds back to start. What follows the end in the file is the same moment of the recording as the
    start, coded once more: the difference between those two samples is the step that the jump makes. Returns how far the click of
    that step lies above (or below, then it drowns) the sound of the tenth of a second before it in dB, both above 1 kHz."""
    a, b = round(start * RATE), round((start + seconds) * RATE)
    high = signal.butter(2, 1000, 'high', fs=RATE, output='sos')
    step = np.zeros(RATE // 5)
    step[RATE // 10:] = np.abs(x[min(b, len(x) - 1)] - x[a]).max()
    click = (signal.sosfilt(high, step)[RATE // 10:RATE // 10 + RATE // 100] ** 2).mean()
    around = (signal.sosfilt(high, x[b - RATE // 5:b], axis=0)[RATE // 10:] ** 2).mean()
    return 10 * np.log10((click + 1e-13) / (around + 1e-13))


def check(path, is_loop, takes):
    """Numbers of one file, and in 'wrong' everything that does not fit."""
    out, wrong = {'takes': len(takes), 'loop': is_loop}, []
    if not path.exists():
        return {**out, 'wrong': ['missing']}
    x, text = decode(path)
    out['bytes'] = path.stat().st_size
    if text:
        wrong.append('decoder: ' + text.replace('\n', ' ')[:120])
    if x is None:
        return {**out, 'wrong': wrong}
    start, seconds, _ = takes[-1]
    want = start + seconds + (ROUND_MARGIN if is_loop else PAUSE)
    out.update(channels=x.shape[1], seconds=round(len(x) / RATE, 4), wanted=round(want, 4), peak=round(level_db(x), 2))
    if abs(len(x) / RATE - want) > FRAME:
        wrong.append(f'length {len(x) / RATE:.2f} s instead of {want:.2f} s')
    # Coding moves peaks a little, some decoded ones lie above full scale. That is no clipping, the app calculates with floating point numbers.
    if flat_tops(x) or np.abs(x).max() > 1.12:
        wrong.append('clipped')
    off, rests = [], []
    for i, (start, seconds, loud) in enumerate(takes):
        y = part(x, start, start + seconds)
        if len(y) < 0.98 * seconds * RATE:
            wrong.append(f'take {i} is cut off')
            continue
        off.append(round(loudness(y, RATE, is_loop) - loud, 2))
        peak = level_db(y)
        if not is_loop:
            # A sound begins at its start and is over at its end: what lies in the pauses is only the ringing of the decoder.
            first = np.nonzero(np.abs(y).max(1) > 10 ** ((peak - 40) / 20))[0][0] / RATE
            if first > 0.5 * seconds:
                wrong.append(f'take {i} begins {first:.2f} s late')
            before = part(x, start - (LEAD if i == 0 else PAUSE) + 0.012, start - 0.004)
            after = part(x, start + seconds + 0.004, start + seconds + PAUSE - 0.012)
            rests.append(max(level_db(before), level_db(after)) - peak)
            if rests[-1] > -30:
                wrong.append(f'no silence around take {i}: {rests[-1]:.0f} dB')
        if peak < loud - 6:
            wrong.append(f'take {i} is empty')
    out['off'] = off
    if off and max(map(abs, off)) > MOST_OFF:
        wrong.append(f'loudness {max(off, key=abs):+.1f} dB')
    if rests:
        out['rest'] = round(max(rests), 1)
    if is_loop and not any('cut off' in w for w in wrong):
        out['click'] = round(float(joint(x, *takes[0][:2])), 1)
        if out['click'] > LOUDEST_CLICK:
            wrong.append(f'a click at the joint, {out["click"]:+.0f} dB')
    return {**out, 'wrong': wrong}


def main():
    args = sys.argv[1:]
    workspace = Path(args[0]) if args and not args[0].startswith('--') else Path(__file__).resolve().parents[2]
    only = args[args.index('--only') + 1].split(',') if '--only' in args else None
    book, bad = {}, 0
    for title, table, folder in LISTS:
        version, files = read_list(workspace / table)
        base = workspace / 'public/res/sound' / folder
        for file, (is_loop, takes) in files.items():
            if only and not any(word in file for word in only):
                continue
            row = book[f'{folder}{file}'] = {'list': title, **check(base / f'{file}.mp3', is_loop, takes)}
            bad += bool(row['wrong'])
            if '--quiet' not in args or row['wrong']:
                extra = f"joint {row['click']:.0f} dB" if 'click' in row else f"rest {row.get('rest', 0):.0f} dB"
                print(f"{folder + file:24} {row.get('seconds', 0):6.2f} s  peak {row.get('peak', 0):6.1f}  loudness {min(row.get('off') or [0]):+.2f} {max(row.get('off') or [0]):+.2f} dB  {extra:18}",
                      ' | '.join(row['wrong']) or 'fits', flush=True)
        paths = [base / f'{file}.mp3' for file in files]
        if all(p.exists() for p in paths):
            found = hashlib.sha1(b''.join(p.read_bytes() for p in paths)).hexdigest()
            print(f'{title}: {len(paths)} files, VERSION of the list {version}, hash of the files {found[:8]}:', 'the same' if found.startswith(version) else 'NOT THE SAME')
            bad += not found.startswith(version)
        else:
            print(f'{title}: {len(paths)} files, {sum(not p.exists() for p in paths)} missing, no hash')
            bad += 1
    if '--json' in args:
        Path(args[args.index('--json') + 1]).write_text(json.dumps(book, indent=0))
    sys.exit(1 if bad else 0)


if __name__ == '__main__':
    main()
