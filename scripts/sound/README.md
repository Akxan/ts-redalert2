# Recordings of nature, of the storms and of the panels

Everything in `public/res/sound` is calculated by the recipes in this folder: no downloads, no samples, nothing of the original
game, no voices of a computer. The seeds are fixed, so the same recipes give the same files down to the last byte.

Not in this folder yet: the recipes of `air`, `bank`, `energy`, `hits`, `iron`, `ore`, `radiation` and `rock`. Of these the repository has
only the finished files and their lists.

## Rules
1. **The recordings of the original game always win.** They come from the player's own copy. Nothing here replaces, mutes or covers
   them. The original has guns, explosions, voices, engines, sounds of buildings and some fixed sounds that a map can place. It has no
   rain, no snow, no foot steps, no tracks on the ground, no puddles, no falling pieces. That is what is made here.
2. **It must sound like a recording of the real thing.** Work out what really happens (drops of many sizes that hit leaves, soil and
   puddles; bubbles that ring at 1 to 8 kHz; grains of snow that break; thunder as thousands of small shocks from a crooked channel
   kilometres long that arrive one after the other and lose their highs in the air) and build it from many small independent events
   and air, not from one oscillator or one filtered noise. No beeps, no steady tones, no stepped volume, no low sample rate, no
   repetition that can be noticed. The picture may look like 8 bit, the sound never.
3. Calm and in the background: these sounds run for hours. Nothing sharp, nothing that tires, no jumps of level.
4. Who cannot hear it has to measure it: numbers, and pictures of the spectrum over time that somebody looked at. Say honestly what no
   ear has judged.

## Make them again, and prove it
Needs python with numpy, scipy and Pillow (`lib/check.py` also matplotlib), and ffmpeg with libmp3lame.

    cd scripts/sound
    python3 build_env.py [name ...]          # recipes -> env/<name>_<variant>.wav (48 kHz, 16 bit), half an hour for all on a busy computer
    python3 pack_env.py ../..                # surroundings -> public/res/sound/*.mp3 and src/engine/vfx/sound/recordings.ts
    python3 pack_storms.py ../..             # storms -> public/res/sound/weather and src/engine/vfx/sound/stormRecordings.ts
    python3 pack_volt.py ../..               # electricity in water -> public/res/sound/volt and src/engine/vfx/sound/voltRecordings.ts
    python3 pack_horde.py ../..              # the dead who walk again -> public/res/sound/horde and src/engine/vfx/sound/horde/hordeRecordings.ts
    python3 pack_interface.py ../..          # keys and panels -> public/res/sound/ui and src/engine/sound/uiRecordings.ts
    python3 check_packed.py                  # every file against the lists
    python3 picture_packed.py out.png --round ../../public/res/sound/rainSoft.mp3 ...

`SOUND_ENV` names another folder for the wave files, `SOUND_JOBS` the number of processes. A packer removes files of its own folder that
no recipe makes any more, and writes its list anew.

A take in a list is `[file, start, seconds, loudness]`, the loudness in dB below full scale as the ear weighs it. `VERSION` is the
beginning of a sha1 over the bytes of all files of the list in their order: if `check_packed.py` finds the same hash, every file is the one
that the list was written with. It was found the same with numpy 2.5.5, scipy 1.18.1, ffmpeg 9.1 and lame 4.1:
`d011bb81` surroundings, `203d6cca` storms, `b6cb75ed` electricity in water, `bbf31072` interface,
`a2559ae1` the dead. Another encoder gives other bytes and then another
VERSION, which does no harm: the app only uses it to renew the copies that browsers keep.

## Files
`make_env/<track>.py` holds recipes: `@sound('stepSnow', variants=8, lufs=-22)` above `def step_snow(r, v)`, which returns samples at
48 kHz, shape `(n,)` for mono or `(n, 2)` for stereo. `r` is the source of all chance and belongs to this name and variant. A loop
(`loop=True`) returns exactly one round whose end runs into its start. `lib/dsp.py` has the building blocks, new ones belong into the file
that needs them: a change in `lib` or in a helper that others use changes other sounds too.

- `weather.py`: rain, wind, sand storm, thunder, gusts
- `steps.py`: feet, paws and legs of machines on every ground, what rolls and hovers (only the contact with the ground, never the
  engine: the original has that), bow waves, splashes, mud
- `things.py`: what falls, is kicked, scrapes, breaks and burns, cases and magazines, drops, bubbles, trees, birds, river, sea, trembling
  ground
- `storms.py` and `ice.py`: gale, blizzard, tornado, still heat and frost, hail, freezing rain, ice (they use tools of the three above)
- `volt.py`: electricity that runs through water and over wet ground (uses tools of `things.py`)
- `throat.py`: a throat that is calculated: lungs, two pairs of uneven vocal folds (two masses on each side), false folds above them,
  a tube of flesh with tongue, jaw, lips and nose, hiss where the air is squeezed, slime that tears. No recipe, a tool for
  `horde.py`. Set to a healthy person who speaks it must give about 133 Hz with 17 to 20 dB between tone and noise and a spectrum that
  falls by about 15 dB from 500 Hz to 4 kHz: check that after every change. A growl comes by itself when the sides are uneven, the
  breath is strong and the false folds are close. Chaos is part of it, so another numpy or processor gives other, equally good takes
- `horde.py`: the voices of the dead who walk again: groans, snarls, barks, roars, choking, and the murmur of a crowd made from them
- `horde_things.py`: their teeth and claws, acid, gas, fists, graves that open
- `scene.py`: the switches and panels of the interface, and the guns, impacts, engines and planes of the battle that once stood behind the
  main menu (nothing packs those any more)

Loudness in a recipe is that of a sound close by, the mixing happens in the app. Loops are 16 to 24 seconds long, those of vehicles 8 to 10.
