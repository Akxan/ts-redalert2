# volt-sound: what one hears of electricity in water

**Nobody has heard these sounds yet.** They were built by computation and judged by numbers and spectrograms. Whether they please the ear, only the player can say: `listen.html` (double click, Chinese, files beside it in `listen/`).

Workspace `lab/w/volt-sound`, branch `volt-sound`, commits on top of the event of volt-rules (`8eea3da`, not mine): `93a2c2b`, `8cb682e`, `84439d8`.
It merges with volt-show `89ac264`, volt-weather `a7d285a` and volt-rules `34eb556` without a conflict, and a battle runs in the joined copy without an error.

## For the other groups
- **volt-show, please use these two, so that picture and sound come at the same moment**:
  - `src/engine/vfx/core/currentPace.ts`: `STEP_SECONDS` (0.04 s from one step of the path to the next) and `getFlicker(power)` (0.4 s for a weak, 0.7 s for a strong shot). You have both already, thank you.
    If you need other numbers, change them **in that file**, the sound follows.
  - `ctx.signals.sputter.emit({ x, y, z, size })`: send it in the moment in which you draw a small discharge on a coil (size 1) or a Tesla tank (size about 0.6) at rest in the rain; x y z is where the spark is.
    The sound module plays the crackle there. It has no clock of its own for that. **As of `89ac264` nobody sends it yet, so resting coils are still silent.**
- Everything else comes from `ConductionEvent` alone. Please do not send `signals.splash` for the same shot, the sound of the bolt going into the water has its splash in it. (`signals.ripple` as you do it now is fine, and so is `kit.splash`, which only draws.)

## What was checked
| What | Result | Repaired | Still open |
|---|---|---|---|
| The game's own electric sounds | not one file of them touched, not one replaced, nothing made softer | – | in this copy they are stand-ins that the project made earlier, not the recordings of the original game: "beside the original" means beside those |
| 103 new recordings, each measured (`look.py`) and drawn | no clipping, ends at least 74 dB below the peak, no tone stands out by more than 14.9 dB (a whistle begins at about 20), sharpness 1.3 to 2.2 (the game's zaps: 1.9 to 2.0), loudness of the variants of a kind within 2.4 dB | last ticks had gaps like a bouncing ball and one of them rang at 2157 Hz: gaps uneven, drops damped | between 2 and 5 kHz they have a little more than the game's zaps, above 5 kHz less |
| The packed mp3 files, decoded again | start to the sample where the table says, what the coding adds is below what the sound itself hides | – | – |
| A real match without a screen: real map, real rule (`f12f4f2` and later), real sound module, a list instead of a loudspeaker | a coil at the shore shoots at a ship: the blow in the frame of the shot, the crackle after 23 ms, arrivals after 63 and 143 ms, the last ticks after 0.83 s. A minute of battle in the rain with two storms: 98 currents, 451 sounds, **at most 16 voices**, no recording twice in a row, no error | – | – |
| Cost | half of all frames 0.02 ms, 99 of 100 below 2 ms of processor time (measured while 45 others were working) | – | – |
| Ten coils at once, a storm of three strokes a second | at most 4 voices on the lowest and 16 on the high level; of 39 and 58 sounds 9 and 7 are cut short | at first 61 of 88 sounds of the storm were cut off: only one current in 0.7 s is heard in full, one more without its tail, of the rest only the blow; the big stroke at most every 0.8 s | – |
| Can one hear it under the shots? (what a loud sound hides from the ear, computed) | a coil at the lake 10 to 32 dB above that threshold for more than two seconds, a trooper on puddles 5 to 15 dB for a second, in the battle every single current 8 to 25 dB at its best moment | hum, steam and drops raised | – |
| Shroud, own shots, own ships, pause, end of the match, hidden tab, no audio, places that are no numbers | 19 tests, 155 checks: `src/test/vfx/ConductionSound.test.ts` | – | – |
| Types | nothing left in my lines; the rest comes from the lost type files, as in the neighbouring files | one line of the fixture | – |
| Page to listen to | all links and files there, 103 number buttons lie inside their files, the script tested with stand-in players | a number did not start its sound in the click itself, Safari would have refused | BROWSER |

Pictures: `volt-sound-deep.png`, `volt-sound-wet.png`, `volt-sound-tail.png` (every recording; the first two of each sheet are the game's own), `volt-sound-scenes.png` (left as it is now, right with the water).

## What there is
All in `public/res/sound/volt/` (15 files, 1.1 MB, decoded 22 MB; loaded only when an electric weapon is in view and water or puddles too, or when a storm is announced).

| Name | Variants, seconds | What it is | Level (dB on the scale of `levels.ts`) |
|---|---|---|---|
| `voltPlunge` | 8, 1.4–2.5 | a coil's or tank's bolt goes into deep water: dull crack, bubbles below, fountain, hiss, water falls back | -18 |
| `voltDip` | 6, 0.9–1.2 | a trooper's bolt, or one into a pond | -21 |
| `voltStroke` | 5, 3.5–4.6 | lightning goes into the lake, the biggest one; the thunder stays the game's | -15 |
| `voltRun` | 8, 0.9–1.4 | crackle that runs outwards, moves from the hit to where the current runs | -23 |
| `voltDash` | 8, 0.4–0.7 | an arc arrives at the bank, at a stone, at somebody | -25 |
| `voltHum` | 6, 0.9–1.9 | the charged water, three places that beat unevenly against each other | -25 |
| `voltSteam` | 6, 1.0–2.8 | it boils on where the bolt went in | -27 |
| `voltTick` | 8, 0.7–1.2 | last sparks when the arcs are out | -33 |
| `voltDrip` | 6, 1.1–2.4 | what was thrown up falls back, at last drop by drop | -33 |
| `voltSnap` | 8, 0.7–1.0 | a bolt on a puddle | -19 |
| `voltHop` | 8, 0.3 | from one puddle to the next | -25 |
| `voltSizzle` | 6, 0.7–1.5 | a thin film of water boils away | -28 |
| `voltPatter` | 6, 0.6–1.2 | drops and mud fall down again | -32 |
| `voltHull` | 6, 0.9–1.0 | arcs around a ship or a tank, thick wet steel | -24 |
| `voltCoil` | 8, 0.4–1.1 | a coil at rest in the rain leaks | -31 |

Loudness: by the damage of the shot (exponent 0.3: a trooper is 3.6 dB softer than a coil, the Eiffel Tower 2.6 dB louder, no more), by what is left of the current at the place, and by distance like every other sound.

## Files
New: `src/engine/vfx/core/currentPace.ts`, `src/engine/vfx/sound/{Conduction,conductionScore,voltRecordings}.ts`, `src/test/vfx/{ConductionSound.test,soundFixture}.ts`, `public/res/sound/volt/*.mp3` (**have to be delivered with it**).
Changed, not made by me: `src/engine/vfx/sound/VfxSoundModule.ts` (7 lines), `sound/levels.ts` (15 rows), `sound/library.ts` (takes the second table in), `src/engine/vfx/core/VfxSignals.ts` (`sputter`).
`src/game` is not changed by me; the display only reads the event.

To build the sounds again (all in `lab/w/volt-sound-tmp/sound`): recipes `make/volt.py`; `build.py [names]`, then `pack_volt.py <workspace> --from ../env`, `mix.py`, `listen.py`, pictures with `look.py`.
`battle.scene.ts` and `scenes.scene.ts` beside it are the matches the scenes come from (copy into `src/test/vfx/` as a `.test.ts`, run with bun, delete again).
