"""Listens to the finished files: python3 scripts/music/check.py [battle-march ...] holds them, or all of them, against the list of the game.

A file must be there, decode to its last frame without a complaint, last as long as the list says, be as loud as the others without touching the
ceiling, and the jump from the end of its loop to the beginning must sound like the first time that place came by. What does not fit is named, and the
program ends with an error. MUSIC_WORK gets a picture of every spectrum and one of all joints. Each file is heard in a process of its own, which takes
less than a gigabyte of memory."""
import json
import subprocess
import sys

import numpy as np
from scipy import signal

import measure
from core import OUT, WORK

RATE = 44100
FRAME = 1152
# Kilobits per second by the index in the head of a frame, MPEG 1 layer III.
BITRATES = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 0]
# Seconds before a joint that are the same by construction, see loop_ready in desk.py, and as many after it.
SAME = 0.5
# Seconds in which the player goes over from one end to the other, see JOINT in src/engine/sound/music/PieceStream.ts.
FADE = 0.012
# Both ends of a loop are encoded separately. In dense places the noise of that alone comes up to 14 dB below the music, elsewhere it is 25 dB or more.
NOISE = -12


def level(x):
    return 10 * np.log10(np.mean(np.square(x, dtype=np.float64)) + 1e-15)


def frames(raw):
    """Walks from head to head. -> frames with music, their bitrates, bytes that belong to none"""
    at, rates, other = 0, [], 0
    while at + 4 <= len(raw):
        if raw[at] != 0xff or raw[at + 1] & 0xfe != 0xfa or raw[at + 2] >> 2 & 3 or not BITRATES[raw[at + 2] >> 4]:
            at, other = at + 1, other + 1
            continue
        rates.append(BITRATES[raw[at + 2] >> 4])
        at += 144000 * rates[-1] // RATE + (raw[at + 2] >> 1 & 1)
    # What the last head promises must be there, and the first frame only holds notes about the others.
    return len(rates) - 1, sorted(set(rates)), other + abs(at - len(raw))


def decode(path):
    """-> samples as they are stored, and what the decoder had to say"""
    done = subprocess.run(['ffmpeg', '-v', 'warning', '-err_detect', 'explode', '-i', str(path), '-f', 'f32le', '-'], capture_output=True)
    return np.frombuffer(done.stdout, np.float32).reshape(-1, 2), done.stderr.decode().strip()


def spread(x):
    """Loudness range after EBU Tech 3342, in LU."""
    short = measure.block_loudness(x, 3.0, 0.1)
    short = short[short > -70]
    short = short[short > 10 * np.log10(np.mean(10 ** (short / 10))) - 20]
    return np.subtract(*np.percentile(short, [95, 10]))


def flat_tops(x):
    """Longest run of equal samples close to the ceiling, what clipping leaves behind."""
    longest = 1
    for side in x.T:
        same = (np.diff(side) == 0) & (np.abs(side[1:]) > np.abs(side).max() * 0.9)
        ends = np.flatnonzero(np.diff(np.concatenate([[0], same, [0]])))
        longest = max(longest, 1 + (ends[1::2] - ends[::2]).max(initial=0))
    return longest


def holes(x):
    """Seconds without any sound before the last tone has died away, as a lost frame would leave them."""
    n = RATE // 100
    quiet = np.abs(x[:len(x) // n * n]).max(1).reshape(-1, n).max(1) < 10 ** (-80 / 20)
    sounding = np.flatnonzero(~quiet)
    return quiet[sounding[0]:sounding[-1]].sum() / 100


def third_octaves(x):
    f, power = signal.welch(x, RATE, nperseg=8192, axis=0)
    return np.array([10 * np.log10(power[(f >= c * 2 ** (-1 / 6)) & (f < c * 2 ** (1 / 6))].sum() + 1e-15) for c in measure.THIRDS[4:]])


def joint(x, loop):
    """The jump as it is heard, against the same place when it came for the first time."""
    a, b = (round(v * RATE) for v in loop)
    n, half = round(SAME * RATE), round(FADE * RATE / 2)
    ramp = np.clip((np.arange(2 * n) - n + half) / (2 * half), 0, 1)[:, None]
    last, first = x[b - n:b + n], x[a - n:a + n]
    jump = (last * (1 - ramp) + first * ramp).astype(np.float32)
    step = np.abs(np.diff(jump, axis=0)).max(1)
    above = signal.butter(6, 13000, 'high', fs=RATE, output='sos')
    near = slice(n - RATE // 200, n + RATE // 200)
    bursts = [np.abs(signal.sosfiltfilt(above, y, axis=0))[near].max() for y in (jump, first)]
    old, new = third_octaves(first), third_octaves(jump)
    audible = old > old.max() - 50
    return {
        'differs': level(last[:n] - first[:n]) - level(first[:n]),
        'step': step[n - 1], 'usual': np.percentile(step, 99), 'first': np.abs(first[n] - first[n - 1]).max(),
        'click': 20 * np.log10((bursts[0] + 1e-6) / (bursts[1] + 1e-6)),
        'colour': np.abs(new - old)[audible].max(),
        'jump': jump, 'straight': first,
    }


def check(entry):
    """-> what does not fit, and the joint if there is one"""
    path = OUT / f'{entry["id"]}.mp3'
    if not path.exists():
        return ['the file is missing'], None
    raw = path.read_bytes()
    count, rates, other = frames(raw)
    x, said = decode(path)
    heard = measure.read(path)
    seconds, peak, true = len(x) / RATE, 20 * np.log10(np.abs(x).max()), measure.true_peak(heard)
    loud, wide = measure.loudness(heard), spread(heard)
    tops, gaps, offset = flat_tops(x), holes(x), np.abs(x.mean(0)).max()
    print(f'{entry["id"]:13} {len(raw)} bytes, {count} frames of {"/".join(map(str, rates))} kbit/s, {seconds:.3f} s (list {entry["seconds"]:.3f}), {loud:.2f} LUFS, '
          f'range {wide:.1f} LU, peak {peak:.2f} dB, true peak {true:.2f} dB, longest flat top {tops}, offset {offset:.0e}')
    wrong = [
        (len(rates) != 1 or other, f'{other} bytes that belong to no frame, bitrates {rates}'),
        (said, f'the decoder says: {said}'),
        (abs(seconds - entry['seconds']) > 0.002 or count * FRAME < len(x), f'{seconds:.3f} s of music in {count} frames, the list says {entry["seconds"]:.3f}'),
        (abs(loud + entry['gain'] + 15) > 0.25, f'{loud:.2f} LUFS with a gain of {entry["gain"]} instead of -15'),
        (true > -1 or tops > 3, f'true peak {true:.2f} dB, {tops} equal samples at the top'),
        (gaps, f'{gaps:.2f} s of silence in the middle'),
        (offset > 1e-3, f'offset {offset:.4f}'),
    ]
    found = None
    if entry['loop']:
        begin, end = entry['loop']
        if not SAME < begin < end < seconds - SAME:
            return [text for bad, text in wrong if bad] + [f'the loop {entry["loop"]} does not fit into {seconds:.3f} s'], None
        found = joint(x, entry['loop'])
        print(f'{"":13} loop {begin:.3f} to {end:.3f}: both ends differ by {found["differs"]:.0f} dB, step of samples {found["step"]:.4f} (the first time {found["first"]:.4f}, '
              f'usual here up to {found["usual"]:.4f}), above 13 kHz {found["click"]:+.1f} dB, third octaves within {found["colour"]:.2f} dB')
        wrong += [
            (found['differs'] > NOISE, f'both ends of the loop differ by {found["differs"]:.0f} dB'),
            (found['step'] > max(found['usual'], 2 * found['first']), f'a step of {found["step"]:.4f} at the joint'),
            (found['click'] > 3, f'a click at the joint, {found["click"]:+.1f} dB above 13 kHz'),
            (found['colour'] > 2, f'the sound changes at the joint, one third octave by {found["colour"]:.1f} dB'),
        ]
    measure.picture([(f'{entry["id"]}  {loud:.1f} LUFS', heard)], WORK / f'{entry["id"]}.png', columns=1)
    return [text for bad, text in wrong if bad], found


def picture(joints, path):
    """Left what the samples do at the joint, right the spectrum around it. A click would be a bright line in the middle."""
    import matplotlib
    matplotlib.use('Agg')
    import matplotlib.pyplot as plt
    fig, axes = plt.subplots(len(joints), 2, figsize=(17, 2.1 * len(joints)), dpi=70, squeeze=False, gridspec_kw={'width_ratios': [1, 1.3], 'wspace': 0.08, 'hspace': 0.35})
    near = round(0.012 * RATE)
    for (name, j), (left, right) in zip(joints.items(), axes):
        n = len(j['jump']) // 2
        ms = np.arange(-near, near) / RATE * 1000
        left.plot(ms, j['straight'][n - near:n + near, 0], color='#e0a030', lw=2.5, label='the first time')
        left.plot(ms, j['jump'][n - near:n + near, 0], color='#1f4e79', lw=1, label='after the jump')
        left.axvline(0, color='red', lw=0.5)
        left.set_ylabel(name, fontsize=8)
        f, t, z = signal.spectrogram(j['jump'].mean(1), RATE, nperseg=512, noverlap=448)
        z = 10 * np.log10(z + 1e-14)
        right.pcolormesh(t - SAME, f / 1000, z, vmin=z.max() - 90, vmax=z.max(), cmap='magma', shading='auto', rasterized=True)
        right.set_ylim(0, 18)
    axes[0][0].legend(fontsize=7, loc='upper left')
    axes[0][0].set_title('left side, milliseconds around the joint', fontsize=9)
    axes[0][1].set_title('spectrum, seconds around the joint, up to 18 kHz', fontsize=9)
    fig.savefig(path, bbox_inches='tight')
    plt.close(fig)


def hear(name):
    """One piece, in this process. -> whether something is wrong with it"""
    entry = next((e for e in json.loads((OUT / 'index.json').read_text()) if e['id'] == name), None)
    wrong, found = check(entry) if entry else (['the list does not know it'], None)
    if found:
        np.savez(WORK / f'joint-{name}.npz', jump=found['jump'], straight=found['straight'])
    if wrong:
        print(f'WRONG {name}: ' + '; '.join(wrong))
    return bool(wrong)


if __name__ == '__main__':
    names = sys.argv[1:] or [e['id'] for e in json.loads((OUT / 'index.json').read_text())]
    WORK.mkdir(parents=True, exist_ok=True)
    if len(names) == 1:
        sys.exit(hear(names[0]))
    joints = {name: WORK / f'joint-{name}.npz' for name in names}
    for file in joints.values():
        file.unlink(missing_ok=True)
    wrong = [name for name in names if subprocess.run([sys.executable, __file__, name]).returncode]
    joints = {name: np.load(file) for name, file in joints.items() if file.exists()}
    if joints:
        picture(joints, WORK / 'joints.png')
    print(f'{len(names) - len(wrong)} of {len(names)} pieces are as they should be')
    sys.exit(bool(wrong))
