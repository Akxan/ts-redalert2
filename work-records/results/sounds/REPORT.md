# The lost recordings are back

**All 263 files of the four lists are there again, every one byte for byte the file that the list was written with.**

| list | files | were missing | older copies exchanged | missing now | VERSION in the list | sha1 over the files |
|---|---|---|---|---|---|---|
| surroundings (`src/engine/vfx/sound/recordings.ts`) | 126 | 21 | 7 | 0 | `d011bb81` | `d011bb817050b7da54590ded550ffc332bf16b0e` |
| storms (`src/engine/vfx/sound/stormRecordings.ts`) | 43 | 25 | 0 | 0 | `203d6cca` | `203d6ccaadd04056713b679dbb687688f9d88ca1` |
| menu (`src/gui/screen/mainMenu/backdrop/sound/recordings.ts`) | 93 | 4 | 0 | 0 | `410cea08` | `410cea08c058336b6245f3c9fc02e0050b3d475f` |
| interface (`src/engine/sound/uiRecordings.ts`) | 1 | 0 | 0 | 0 | `bbf31072` | `bbf31072833b9f8426b5a825c78339653cfc6a6e` |
| together | 263 | 50 | 7 | 0 | | |

## Why the VERSION is a proof
`pack_env.py` writes the first 8 letters of a sha1 over the bytes of all mp3 files of a list, one after the other in the order of the list. It fits only if every
single file is the same to the last byte. The recipes in the copy were already in their last state (the last edits in the record are of 23 December 22:38 and 22:39 UTC,
the packing that wrote `d011bb81` followed at 22:39), so nothing had to be brought up to date. Everything was made anew from the recipes, not only what was missing:
all 190 names, 802 wave files. The packers then wrote all four lists anew in an empty folder: they are byte for byte the lists of the workspace, and so are the 263 files.

## What was wrong with files that had survived
Seven of the 213 were not the recordings that the list means but older ones, from before the last change of the recipes: `birdsDay` (1.7 dB too quiet, fewer birds and flat tones)
and `thunderFar_0` to `_5` (they lack what small loudspeakers can show; in loudness and length they fitted within the tolerance, only the hash gave them away). They are made again.
No file was cut off, all of them decode. The other 206 are what the recipes give, byte for byte.

## What was checked, and the result
| check | result |
|---|---|
| length of the file against the list | at most 0.1 ms off |
| every take at its time, with a sound in it | all 734 takes; 697 begin within 50 ms, the other 37 swell by nature or come from far away: thunder, gusts, jets, falling shells, far rifles (at most 0.74 s, `thunderFar_4`) |
| silence between the takes | the loudest pause lies 38 dB below the peak of its take |
| loudness as the ear weighs it, decoded file against the list | at most 0.5 dB off (`sandPuff`, `weather/hotDrop`), 239 of 263 within 0.2 dB. That is what the encoder adds or takes: the wave files give exactly the numbers of the list |
| clipping | none. One decoded peak lies above full scale (`menu/machineGun`, +0.3 dB) without a flat top: the encoder moved it, and the app calculates with floating point numbers |
| joints of the 61 loops | the step at the joint is always at least 14 dB below the sound around it (above 1 kHz), so no click can be heard |
| decoding | all 263 with ffmpeg (Chrome uses its decoder too) and with the decoder of Apple (Safari), which begins at most 13 ms later, inside of the pauses of 90 ms and the margins of the loops of 120 ms |
| pictures of the spectrum, looked at | `loops-ground.png`, `loops-storms.png` (the new loops, turned so that the joint lies in the middle under the white mark), `singles-ground.png`, `singles-storms.png` (all new singles), `exchanged.png` (left the right file, right the older copy), `loops-survived.png` (all other loops): broad spectra of single events and air, no lines of a synthesizer, no edge at any joint |
| `ui/interface.mp3` | the list calls it `interface`, `UiSounds.ts` puts the folder `/res/sound/ui/` in front: it is there and right (`bbf31072`), it was not made twice. `needed-sounds.py` does not know that folder and still calls one file missing: a false alarm |

## Commits on the branch `sounds`
| commit | what |
|---|---|
| 00dc3d1 | Bring back the 25 lost recordings of hail, frost, heat and tornado |
| 022af7d | Bring back the four lost recordings of the scene behind the main menu |
| f76e75f | Bring back the 21 lost recordings of wheels, hovercraft, machines on legs, steps, sea and burning trees |
| ac9512d | Exchange the morning birds and the far thunder for the recordings that the list means |
| 76ab486 | Keep the recipes of all self-made sounds with the client, so that lost recordings can be made again |
| 1b60595 | Say how long it really takes to render all sounds |

The generators are now below `scripts/sound/` (manual in its `README.md`), without private paths. `python3 scripts/sound/check_packed.py` holds all files against the lists and
ends with an error if one is missing, does not fit or if a hash differs. Older tools of the copy that only made stand-ins for the test harness (`build.py`, `make/first.py`,
`names.py`, `sounds.placeholder.mjs`) and the computer voices (`voice/`) are not in it: no list of the client uses them.

## To take it over
- In every other workspace the files of `public/res/sound` lie outside of git. **The seven exchanged ones exist there as older copies, and `git merge` refuses to write over files that it does
  not know.** Remove them in the target first: `rm public/res/sound/birdsDay.mp3 public/res/sound/thunderFar_[0-5].mp3`, then merge.
- I tried it on a clone with the untracked files of the running game: git refuses once, after removing the seven the merge passes and all four hashes fit.
- The other 206 files are not in git, neither here nor in `game`. They need not be, `scripts/sound` makes them again, but whoever publishes the client has to take the folder `public/res/sound` along.
- The exchanged files keep their address, for the VERSION is the same. The development server lets browsers ask again each time; a server that lets them keep files with `?v=` for long would go on with the older copies where they were heard already.
- The rendered waves stay in `lab/sound-tools/env` for the next packing: a packer needs all waves of its list, not only the new ones.

## Open
- Nobody has judged these sounds by ear here, only by numbers and pictures. They are exactly the files of before the restart, nothing in them was changed.

## All files
Loudness and lengths as in the list; the difference is that of the decoded file.

### surroundings, 126 files
| file | in the list | made again | difference in dB | remarks |
|---|---|---|---|---|
| rainSoft.mp3 | loop, 24.00 s, -28.9 dB | no | -0.3 | step at the joint 36 dB below the sound around it |
| rainSteady.mp3 | loop, 23.04 s, -24.0 dB | no | -0.3 | step at the joint 43 dB below the sound around it |
| rainStorm.mp3 | loop, 22.40 s, -19.3 dB | no | -0.4 | step at the joint 36 dB below the sound around it |
| rainPuddles.mp3 | loop, 21.33 s, -26.5 dB | no | -0.2 | step at the joint 26 dB below the sound around it |
| rainRoof.mp3 | loop, 20.48 s, -24.1 dB | no | -0.4 | step at the joint 45 dB below the sound around it |
| dripping.mp3 | loop, 23.89 s, -34.4 dB | no | 0.0 | step at the joint 43 dB below the sound around it |
| windSoft.mp3 | loop, 24.00 s, -30.8 dB | no | +0.2 | step at the joint 31 dB below the sound around it |
| windStrong.mp3 | loop, 23.04 s, -22.1 dB | no | +0.1 | step at the joint 94 dB below the sound around it |
| windHowl.mp3 | loop, 22.40 s, -25.8 dB | no | -0.1 | step at the joint 85 dB below the sound around it |
| windTrees.mp3 | loop, 23.89 s, -27.2 dB | no | +0.4 | step at the joint 29 dB below the sound around it |
| windSnow.mp3 | loop, 23.04 s, -29.4 dB | no | 0.0 | step at the joint 84 dB below the sound around it |
| sandStorm.mp3 | loop, 22.40 s, -24.4 dB | no | +0.1 | step at the joint 89 dB below the sound around it |
| birdsDay.mp3 | loop, 24.00 s, -37.7 dB | yes, was an older copy | 0.0 | the old copy was 1.7 dB too quiet and had other birds. step at the joint 27 dB below the sound around it |
| crickets.mp3 | loop, 24.00 s, -37.2 dB | no | +0.1 | step at the joint 24 dB below the sound around it |
| frogs.mp3 | loop, 22.00 s, -38.8 dB | no | 0.0 | step at the joint 32 dB below the sound around it |
| river.mp3 | loop, 20.00 s, -26.3 dB | no | +0.1 | step at the joint 29 dB below the sound around it |
| shore.mp3 | loop, 24.00 s, -28.7 dB | no | +0.1 | step at the joint 25 dB below the sound around it |
| openSea.mp3 | loop, 24.00 s, -31.9 dB | yes, was missing | +0.1 | step at the joint 28 dB below the sound around it |
| fireSmall.mp3 | loop, 16.00 s, -34.6 dB | no | 0.0 | step at the joint 78 dB below the sound around it |
| fireBig.mp3 | loop, 16.00 s, -26.5 dB | no | 0.0 | step at the joint 92 dB below the sound around it |
| fireTrees.mp3 | loop, 16.00 s, -25.6 dB | yes, was missing | +0.1 | step at the joint 88 dB below the sound around it |
| tracksEarth.mp3 | loop, 8.96 s, -22.3 dB | no | +0.1 | step at the joint 103 dB below the sound around it |
| tracksPaved.mp3 | loop, 8.96 s, -22.8 dB | no | 0.0 | step at the joint 104 dB below the sound around it |
| tracksSnow.mp3 | loop, 8.96 s, -23.8 dB | no | 0.0 | step at the joint 101 dB below the sound around it |
| tracksMud.mp3 | loop, 8.96 s, -24.1 dB | no | +0.1 | step at the joint 102 dB below the sound around it |
| tracksWater.mp3 | loop, 8.96 s, -23.9 dB | no | +0.1 | step at the joint 99 dB below the sound around it |
| wheelsEarth.mp3 | loop, 8.53 s, -24.8 dB | yes, was missing | 0.0 | step at the joint 46 dB below the sound around it |
| wheelsPaved.mp3 | loop, 8.53 s, -25.7 dB | yes, was missing | 0.0 | step at the joint 72 dB below the sound around it |
| wheelsWet.mp3 | loop, 8.53 s, -24.3 dB | yes, was missing | +0.1 | step at the joint 17 dB below the sound around it |
| wheelsSnow.mp3 | loop, 8.53 s, -24.7 dB | yes, was missing | +0.1 | step at the joint 30 dB below the sound around it |
| wheelsMud.mp3 | loop, 8.53 s, -24.8 dB | yes, was missing | 0.0 | step at the joint 23 dB below the sound around it |
| wheelsWater.mp3 | loop, 8.53 s, -24.7 dB | yes, was missing | +0.1 | step at the joint 28 dB below the sound around it |
| hoverWater.mp3 | loop, 9.47 s, -24.5 dB | yes, was missing | +0.1 | step at the joint 25 dB below the sound around it |
| hoverGround.mp3 | loop, 9.47 s, -25.8 dB | yes, was missing | +0.1 | step at the joint 28 dB below the sound around it |
| hullWater.mp3 | loop, 9.98 s, -26.6 dB | yes, was missing | 0.0 | step at the joint 25 dB below the sound around it |
| thunderNear_0.mp3 | 1 take, 10.52 s, -10.7 dB | no | +0.1 | |
| thunderNear_1.mp3 | 1 take, 12.03 s, -10.8 dB | no | +0.1 | |
| thunderNear_2.mp3 | 1 take, 9.79 s, -10.5 dB | no | 0.0 | |
| thunderNear_3.mp3 | 1 take, 12.46 s, -10.2 dB | no | +0.1 | |
| thunderNear_4.mp3 | 1 take, 11.01 s, -10.2 dB | no | +0.1 | |
| thunderNear_5.mp3 | 1 take, 10.70 s, -9.8 dB | no | +0.1 | |
| thunderMid_0.mp3 | 1 take, 10.46 s, -12.1 dB | no | 0.0 | |
| thunderMid_1.mp3 | 1 take, 12.14 s, -12.6 dB | no | 0.0 | |
| thunderMid_2.mp3 | 1 take, 9.69 s, -12.8 dB | no | 0.0 | |
| thunderMid_3.mp3 | 1 take, 11.86 s, -11.6 dB | no | +0.1 | |
| thunderMid_4.mp3 | 1 take, 11.10 s, -12.4 dB | no | 0.0 | |
| thunderMid_5.mp3 | 1 take, 13.73 s, -12.0 dB | no | 0.0 | |
| thunderFar_0.mp3 | 1 take, 9.76 s, -18.0 dB | yes, was an older copy | +0.1 | the old copy fitted in loudness, but lacked the last change (more of what is above 150 Hz). |
| thunderFar_1.mp3 | 1 take, 8.79 s, -17.5 dB | yes, was an older copy | +0.1 | the old copy fitted in loudness, but lacked the last change (more of what is above 150 Hz). |
| thunderFar_2.mp3 | 1 take, 8.72 s, -18.0 dB | yes, was an older copy | 0.0 | the old copy fitted in loudness, but lacked the last change (more of what is above 150 Hz). |
| thunderFar_3.mp3 | 1 take, 12.43 s, -17.6 dB | yes, was an older copy | 0.0 | the old copy fitted in loudness, but lacked the last change (more of what is above 150 Hz). |
| thunderFar_4.mp3 | 1 take, 10.61 s, -17.9 dB | yes, was an older copy | +0.1 | the old copy fitted in loudness, but lacked the last change (more of what is above 150 Hz). |
| thunderFar_5.mp3 | 1 take, 13.30 s, -17.5 dB | yes, was an older copy | +0.1 | the old copy fitted in loudness, but lacked the last change (more of what is above 150 Hz). |
| gustSoft_0.mp3 | 1 take, 3.61 s, -24.2 dB | no | +0.2 | |
| gustSoft_1.mp3 | 1 take, 4.34 s, -23.6 dB | no | +0.3 | |
| gustSoft_2.mp3 | 1 take, 4.98 s, -23.9 dB | no | +0.2 | |
| gustSoft_3.mp3 | 1 take, 4.04 s, -24.1 dB | no | +0.1 | |
| gustStrong_0.mp3 | 1 take, 4.04 s, -16.6 dB | no | +0.3 | |
| gustStrong_1.mp3 | 1 take, 5.16 s, -17.0 dB | no | +0.3 | |
| gustStrong_2.mp3 | 1 take, 5.51 s, -16.9 dB | no | +0.2 | |
| gustStrong_3.mp3 | 1 take, 4.69 s, -16.7 dB | no | +0.2 | |
| splashBig.mp3 | 6 takes, 17.16 s, -17.6 to -16.9 dB | no | +0.2 | pauses 50 dB below the peaks |
| splashHuge.mp3 | 4 takes, 22.56 s, -13.8 to -13.2 dB | no | +0.1 | pauses 58 dB below the peaks |
| gravelSpill.mp3 | 5 takes, 12.20 s, -22.7 to -21.5 dB | no | +0.1 | pauses 76 dB below the peaks |
| rumble.mp3 | 4 takes, 15.52 s, -18.3 to -17.7 dB | no | -0.2 | pauses 59 dB below the peaks |
| rumbleHuge.mp3 | 3 takes, 22.76 s, -14.7 to -14.6 dB | yes, was missing | +0.1 | pauses 77 dB below the peaks |
| stepEarth.mp3 | 8 takes, 4.65 s, -21.5 to -21.0 dB | no | +0.1 | pauses 73 dB below the peaks |
| stepGrass.mp3 | 8 takes, 6.00 s, -23.3 to -22.9 dB | no | +0.1 | pauses 68 dB below the peaks |
| stepSand.mp3 | 8 takes, 6.00 s, -23.3 to -22.3 dB | no | +0.1 | pauses 70 dB below the peaks |
| stepPaved.mp3 | 8 takes, 3.88 s, -23.1 to -23.0 dB | no | +0.2 | pauses 84 dB below the peaks |
| stepRock.mp3 | 8 takes, 3.94 s, -23.5 to -23.0 dB | no | -0.1 | pauses 83 dB below the peaks |
| stepMud.mp3 | 8 takes, 5.90 s, -22.6 to -21.9 dB | no | -0.2 | pauses 71 dB below the peaks |
| stepPuddle.mp3 | 8 takes, 7.97 s, -22.1 to -21.4 dB | no | +0.2 | pauses 70 dB below the peaks |
| stepWater.mp3 | 8 takes, 10.36 s, -23.1 to -21.6 dB | no | +0.1 | pauses 75 dB below the peaks |
| stepSnow.mp3 | 8 takes, 6.71 s, -21.8 to -21.1 dB | no | +0.1 | pauses 70 dB below the peaks |
| stepSlush.mp3 | 8 takes, 7.11 s, -21.9 to -21.3 dB | no | +0.1 | pauses 79 dB below the peaks |
| stepBlood.mp3 | 8 takes, 3.55 s, -24.4 to -24.0 dB | no | +0.1 | pauses 84 dB below the peaks |
| stepWood.mp3 | 8 takes, 3.94 s, -24.0 dB | yes, was missing | 0.0 | pauses 95 dB below the peaks |
| stepMetal.mp3 | 8 takes, 4.30 s, -23.0 dB | yes, was missing | +0.1 | pauses 74 dB below the peaks |
| pawSoft.mp3 | 6 takes, 2.19 s, -26.0 dB | no | +0.1 | pauses 73 dB below the peaks |
| pawHard.mp3 | 6 takes, 1.42 s, -28.0 dB | no | +0.1 | pauses 68 dB below the peaks |
| pawWater.mp3 | 6 takes, 4.11 s, -25.3 to -25.1 dB | no | +0.2 | pauses 84 dB below the peaks |
| pawSnow.mp3 | 6 takes, 3.00 s, -26.1 dB | no | +0.2 | pauses 64 dB below the peaks |
| pawMud.mp3 | 6 takes, 2.59 s, -25.0 dB | no | -0.1 | pauses 75 dB below the peaks |
| mechHard.mp3 | 5 takes, 3.60 s, -20.0 dB | yes, was missing | +0.2 | pauses 76 dB below the peaks |
| mechSoft.mp3 | 5 takes, 4.08 s, -19.1 dB | yes, was missing | +0.1 | pauses 91 dB below the peaks |
| mechWater.mp3 | 5 takes, 6.96 s, -20.8 to -19.9 dB | yes, was missing | +0.1 | pauses 82 dB below the peaks |
| mechSnow.mp3 | 5 takes, 4.67 s, -19.4 to -19.2 dB | yes, was missing | +0.1 | pauses 68 dB below the peaks |
| splashWheel.mp3 | 6 takes, 11.93 s, -19.7 to -18.3 dB | yes, was missing | -0.1 | pauses 81 dB below the peaks |
| splashTrack.mp3 | 6 takes, 14.92 s, -18.6 to -17.9 dB | no | +0.1 | pauses 120 dB below the peaks |
| squelch.mp3 | 6 takes, 6.26 s, -20.7 to -20.3 dB | no | +0.1 | pauses 70 dB below the peaks |
| trackSqueal.mp3 | 5 takes, 5.15 s, -25.7 to -23.8 dB | no | +0.1 | pauses 79 dB below the peaks |
| stoneSmall.mp3 | 6 takes, 3.98 s, -28.4 to -25.5 dB | no | +0.2 | pauses 58 dB below the peaks |
| stoneBig.mp3 | 6 takes, 5.86 s, -20.0 to -17.4 dB | no | +0.1 | pauses 58 dB below the peaks |
| metalPlate.mp3 | 6 takes, 3.91 s, -18.2 to -17.0 dB | no | +0.2 | pauses 50 dB below the peaks |
| metalPipe.mp3 | 6 takes, 5.81 s, -19.1 to -18.7 dB | no | 0.0 | pauses 56 dB below the peaks |
| metalHeavy.mp3 | 6 takes, 4.75 s, -17.1 to -16.7 dB | no | +0.1 | pauses 51 dB below the peaks |
| metalSoft.mp3 | 6 takes, 3.18 s, -20.1 to -20.0 dB | no | -0.1 | pauses 54 dB below the peaks |
| woodPlank.mp3 | 6 takes, 2.71 s, -20.0 to -19.7 dB | no | +0.1 | pauses 50 dB below the peaks |
| woodBreak.mp3 | 6 takes, 5.39 s, -19.7 to -19.1 dB | no | +0.1 | pauses 62 dB below the peaks |
| glassShards.mp3 | 6 takes, 5.64 s, -24.9 to -22.5 dB | yes, was missing | +0.1 | pauses 49 dB below the peaks |
| glassWindow.mp3 | 5 takes, 8.74 s, -18.8 to -17.8 dB | no | +0.2 | pauses 60 dB below the peaks |
| flesh.mp3 | 6 takes, 1.89 s, -21.9 to -20.6 dB | no | -0.1 | pauses 63 dB below the peaks |
| kickStone.mp3 | 6 takes, 5.72 s, -27.8 to -25.0 dB | no | -0.1 | pauses 48 dB below the peaks |
| kickMetal.mp3 | 6 takes, 3.76 s, -23.9 to -23.0 dB | no | +0.1 | pauses 42 dB below the peaks |
| kickWood.mp3 | 6 takes, 3.55 s, -23.8 to -23.0 dB | no | +0.1 | pauses 60 dB below the peaks |
| scrapeStone.mp3 | 5 takes, 8.87 s, -22.5 to -21.3 dB | no | +0.1 | pauses 82 dB below the peaks |
| scrapeMetal.mp3 | 5 takes, 8.77 s, -22.0 to -21.3 dB | no | +0.1 | pauses 74 dB below the peaks |
| brassOnStone.mp3 | 8 takes, 6.46 s, -31.4 to -29.1 dB | no | -0.2 | pauses 38 dB below the peaks |
| brassOnSoil.mp3 | 6 takes, 1.93 s, -33.1 to -32.0 dB | no | +0.1 | pauses 45 dB below the peaks |
| magazineClick.mp3 | 6 takes, 2.27 s, -27.0 to -26.1 dB | no | -0.1 | pauses 58 dB below the peaks |
| breechClack.mp3 | 6 takes, 3.37 s, -18.6 to -18.4 dB | no | +0.1 | pauses 52 dB below the peaks |
| drip.mp3 | 8 takes, 1.95 s, -33.4 to -32.4 dB | no | 0.0 | pauses 48 dB below the peaks |
| plop.mp3 | 6 takes, 4.94 s, -24.2 to -23.2 dB | no | -0.1 | pauses 51 dB below the peaks |
| splashSmall.mp3 | 6 takes, 8.81 s, -23.3 to -22.3 dB | no | +0.3 | pauses 54 dB below the peaks |
| bubbles.mp3 | 5 takes, 14.31 s, -23.4 to -22.1 dB | no | -0.1 | pauses 70 dB below the peaks |
| ignite.mp3 | 5 takes, 9.09 s, -17.5 to -17.2 dB | no | +0.1 | pauses 83 dB below the peaks |
| hiss.mp3 | 6 takes, 10.36 s, -23.8 to -22.3 dB | no | +0.4 | pauses 59 dB below the peaks |
| ember.mp3 | 8 takes, 1.91 s, -37.2 to -33.7 dB | no | +0.1 | pauses 51 dB below the peaks |
| treeCrack.mp3 | 5 takes, 5.43 s, -18.7 to -17.2 dB | no | +0.1 | pauses 66 dB below the peaks |
| treeFall.mp3 | 5 takes, 19.85 s, -17.3 to -16.7 dB | no | +0.2 | pauses 78 dB below the peaks |
| branch.mp3 | 6 takes, 6.58 s, -22.5 to -22.1 dB | yes, was missing | +0.1 | pauses 68 dB below the peaks |
| leaves.mp3 | 6 takes, 5.23 s, -28.5 to -26.6 dB | no | +0.4 | pauses 68 dB below the peaks |
| snowSlide.mp3 | 5 takes, 6.27 s, -23.4 to -22.3 dB | no | +0.1 | pauses 80 dB below the peaks |
| sandPuff.mp3 | 5 takes, 5.68 s, -28.8 to -27.8 dB | no | +0.5 | pauses 52 dB below the peaks |
| snowPuff.mp3 | 6 takes, 1.99 s, -28.6 to -27.0 dB | no | -0.2 | pauses 55 dB below the peaks |

### storms, 43 files
| file | in the list | made again | difference in dB | remarks |
|---|---|---|---|---|
| weather/hailThin.mp3 | loop, 24.00 s, -26.0 dB | yes, was missing | -0.4 | step at the joint 31 dB below the sound around it |
| weather/hailDense.mp3 | loop, 23.04 s, -17.6 dB | yes, was missing | -0.4 | step at the joint 41 dB below the sound around it |
| weather/hailRoad.mp3 | loop, 21.33 s, -20.8 dB | yes, was missing | -0.3 | step at the joint 33 dB below the sound around it |
| weather/hailRoof.mp3 | loop, 20.48 s, -19.7 dB | yes, was missing | -0.4 | step at the joint 49 dB below the sound around it |
| weather/hailWater.mp3 | loop, 22.19 s, -23.9 dB | yes, was missing | -0.3 | step at the joint 32 dB below the sound around it |
| weather/iceRain.mp3 | loop, 24.00 s, -28.1 dB | no | -0.2 | step at the joint 28 dB below the sound around it |
| weather/windGale.mp3 | loop, 24.00 s, -20.7 dB | no | 0.0 | step at the joint 21 dB below the sound around it |
| weather/windWires.mp3 | loop, 23.04 s, -28.6 dB | no | 0.0 | step at the joint 85 dB below the sound around it |
| weather/snowDrift.mp3 | loop, 24.00 s, -25.5 dB | yes, was missing | +0.3 | step at the joint 27 dB below the sound around it |
| weather/coldNight.mp3 | loop, 24.00 s, -39.5 dB | yes, was missing | 0.0 | step at the joint 24 dB below the sound around it |
| weather/heatAir.mp3 | loop, 24.00 s, -37.8 dB | yes, was missing | +0.2 | step at the joint 33 dB below the sound around it |
| weather/birdsRain.mp3 | loop, 24.00 s, -37.1 dB | yes, was missing | +0.1 | step at the joint 28 dB below the sound around it |
| weather/deepWaves.mp3 | loop, 23.04 s, -26.2 dB | no | 0.0 | step at the joint 75 dB below the sound around it |
| weather/whirlFar.mp3 | loop, 21.33 s, -25.4 dB | yes, was missing | 0.0 | step at the joint 42 dB below the sound around it |
| weather/whirlRoar.mp3 | loop, 22.40 s, -20.0 dB | yes, was missing | 0.0 | step at the joint 108 dB below the sound around it |
| weather/whirlDebris.mp3 | loop, 16.00 s, -29.6 dB | yes, was missing | +0.1 | step at the joint 84 dB below the sound around it |
| weather/rollIce.mp3 | loop, 9.60 s, -27.0 dB | no | +0.1 | step at the joint 89 dB below the sound around it |
| weather/gustGale_0.mp3 | 1 take, 5.19 s, -13.9 dB | yes, was missing | 0.0 | |
| weather/gustGale_1.mp3 | 1 take, 5.93 s, -14.2 dB | no | -0.1 | |
| weather/gustGale_2.mp3 | 1 take, 4.54 s, -13.9 dB | no | 0.0 | |
| weather/gustGale_3.mp3 | 1 take, 6.58 s, -14.6 dB | yes, was missing | +0.2 | |
| weather/gustGale_4.mp3 | 1 take, 5.47 s, -13.9 dB | no | +0.1 | |
| weather/clothFlap.mp3 | 6 takes, 15.42 s, -23.4 to -22.4 dB | no | +0.3 | pauses 78 dB below the peaks |
| weather/sheetRattle.mp3 | 6 takes, 12.16 s, -21.9 to -19.4 dB | no | -0.1 | pauses 77 dB below the peaks |
| weather/shutterBang.mp3 | 6 takes, 10.03 s, -20.3 to -18.3 dB | no | +0.1 | pauses 60 dB below the peaks |
| weather/treeCreak.mp3 | 6 takes, 15.22 s, -25.4 to -24.6 dB | yes, was missing | +0.1 | pauses 70 dB below the peaks |
| weather/boughBreak.mp3 | 5 takes, 16.92 s, -19.5 to -17.6 dB | no | +0.2 | pauses 61 dB below the peaks |
| weather/leafSwirl.mp3 | 5 takes, 15.06 s, -27.4 to -26.7 dB | yes, was missing | +0.2 | pauses 78 dB below the peaks |
| weather/hailOnArmour.mp3 | 8 takes, 6.52 s, -21.7 to -19.0 dB | yes, was missing | +0.1 | pauses 57 dB below the peaks |
| weather/hailOnSheet.mp3 | 6 takes, 6.90 s, -20.2 to -18.0 dB | yes, was missing | -0.1 | pauses 58 dB below the peaks |
| weather/hailOnGlass.mp3 | 6 takes, 4.38 s, -24.8 to -22.0 dB | yes, was missing | +0.2 | pauses 49 dB below the peaks |
| weather/hailOnStone.mp3 | 6 takes, 4.53 s, -28.4 to -23.5 dB | yes, was missing | +0.2 | pauses 42 dB below the peaks |
| weather/hailOnGrass.mp3 | 5 takes, 1.79 s, -29.5 to -26.0 dB | yes, was missing | 0.0 | pauses 59 dB below the peaks |
| weather/hailOnWater.mp3 | 6 takes, 2.03 s, -24.2 to -22.7 dB | yes, was missing | +0.1 | pauses 42 dB below the peaks |
| weather/iceStep.mp3 | 8 takes, 3.06 s, -23.7 to -23.0 dB | no | +0.3 | pauses 57 dB below the peaks |
| weather/iceCrack.mp3 | 6 takes, 8.32 s, -19.3 to -17.5 dB | no | +0.1 | pauses 68 dB below the peaks |
| weather/iceGroan.mp3 | 5 takes, 13.64 s, -28.1 to -27.0 dB | no | +0.1 | pauses 78 dB below the peaks |
| weather/icicleSnap.mp3 | 6 takes, 1.46 s, -26.7 to -25.0 dB | no | +0.4 | pauses 62 dB below the peaks |
| weather/icicleShatter.mp3 | 6 takes, 4.33 s, -23.0 to -21.8 dB | no | +0.1 | pauses 48 dB below the peaks |
| weather/stepFrost.mp3 | 8 takes, 3.01 s, -22.2 to -21.0 dB | yes, was missing | +0.2 | pauses 66 dB below the peaks |
| weather/frostCrack.mp3 | 5 takes, 5.48 s, -27.9 to -27.4 dB | yes, was missing | -0.1 | pauses 59 dB below the peaks |
| weather/tinTick.mp3 | 6 takes, 2.12 s, -32.0 to -30.5 dB | yes, was missing | +0.1 | pauses 44 dB below the peaks |
| weather/hotDrop.mp3 | 8 takes, 8.78 s, -26.5 to -24.1 dB | no | +0.5 | pauses 48 dB below the peaks |

### menu, 93 files
| file | in the list | made again | difference in dB | remarks |
|---|---|---|---|---|
| menu/tankDrives.mp3 | loop, 8.96 s, -21.3 dB | no | 0.0 | step at the joint 97 dB below the sound around it |
| menu/tankDrivesToo.mp3 | loop, 8.96 s, -22.0 dB | no | +0.1 | step at the joint 98 dB below the sound around it |
| menu/tankIdles.mp3 | loop, 9.00 s, -25.5 dB | no | 0.0 | step at the joint 44 dB below the sound around it |
| menu/truckDrives.mp3 | loop, 8.53 s, -23.1 dB | no | 0.0 | step at the joint 46 dB below the sound around it |
| menu/gunship.mp3 | loop, 9.00 s, -20.1 dB | no | 0.0 | step at the joint 30 dB below the sound around it |
| menu/propellers.mp3 | loop, 12.00 s, -23.2 dB | no | +0.1 | step at the joint 22 dB below the sound around it |
| menu/airship.mp3 | loop, 14.00 s, -28.3 dB | no | 0.0 | step at the joint 19 dB below the sound around it |
| menu/front.mp3 | loop, 24.00 s, -34.6 dB | no | 0.0 | step at the joint 14 dB below the sound around it |
| menu/searchlight.mp3 | loop, 10.00 s, -34.2 dB | no | +0.1 | step at the joint 28 dB below the sound around it |
| menu/howitzerNear_0.mp3 | 1 take, 3.31 s, -10.3 dB | no | +0.1 | |
| menu/howitzerNear_1.mp3 | 1 take, 3.30 s, -10.0 dB | no | +0.1 | |
| menu/howitzerNear_2.mp3 | 1 take, 3.28 s, -9.7 dB | no | 0.0 | |
| menu/howitzerNear_3.mp3 | 1 take, 3.37 s, -10.0 dB | no | 0.0 | |
| menu/tankGunNear_0.mp3 | 1 take, 2.27 s, -10.5 dB | no | 0.0 | |
| menu/tankGunNear_1.mp3 | 1 take, 2.24 s, -10.7 dB | no | 0.0 | |
| menu/tankGunNear_2.mp3 | 1 take, 2.23 s, -10.3 dB | no | 0.0 | |
| menu/tankGunNear_3.mp3 | 1 take, 2.24 s, -10.8 dB | no | 0.0 | |
| menu/tankGunNear_4.mp3 | 1 take, 2.24 s, -11.1 dB | no | 0.0 | |
| menu/gunFar_0.mp3 | 1 take, 3.17 s, -20.6 dB | no | -0.1 | |
| menu/gunFar_1.mp3 | 1 take, 2.99 s, -20.8 dB | no | -0.1 | |
| menu/gunFar_2.mp3 | 1 take, 2.98 s, -20.9 dB | no | 0.0 | |
| menu/gunFar_3.mp3 | 1 take, 2.99 s, -21.4 dB | no | 0.0 | |
| menu/gunFar_4.mp3 | 1 take, 2.90 s, -21.0 dB | no | 0.0 | |
| menu/gunFar_5.mp3 | 1 take, 3.00 s, -20.5 dB | no | -0.1 | |
| menu/flakGun_0.mp3 | 1 take, 2.00 s, -24.2 dB | no | +0.2 | |
| menu/flakGun_1.mp3 | 1 take, 2.13 s, -24.6 dB | no | -0.1 | |
| menu/flakGun_2.mp3 | 1 take, 2.45 s, -24.7 dB | no | -0.1 | |
| menu/flakGun_3.mp3 | 1 take, 2.73 s, -24.6 dB | no | 0.0 | |
| menu/flakBurst_0.mp3 | 1 take, 2.24 s, -22.6 dB | no | +0.1 | |
| menu/flakBurst_1.mp3 | 1 take, 2.31 s, -22.6 dB | no | +0.1 | |
| menu/flakBurst_2.mp3 | 1 take, 2.19 s, -22.4 dB | no | -0.1 | |
| menu/flakBurst_3.mp3 | 1 take, 2.13 s, -22.4 dB | no | +0.1 | |
| menu/flakBurst_4.mp3 | 1 take, 2.27 s, -22.1 dB | no | 0.0 | |
| menu/rocketSalvo_0.mp3 | 1 take, 3.63 s, -11.6 dB | no | 0.0 | |
| menu/rocketSalvo_1.mp3 | 1 take, 3.61 s, -11.9 dB | no | +0.1 | |
| menu/rocketSalvo_2.mp3 | 1 take, 3.64 s, -11.4 dB | no | 0.0 | |
| menu/rocketSalvo_3.mp3 | 1 take, 3.66 s, -12.0 dB | yes, was missing | 0.0 | |
| menu/blastNear_0.mp3 | 1 take, 4.66 s, -9.5 dB | no | 0.0 | |
| menu/blastNear_1.mp3 | 1 take, 4.79 s, -9.5 dB | no | +0.1 | |
| menu/blastNear_2.mp3 | 1 take, 4.79 s, -9.9 dB | no | +0.1 | |
| menu/blastNear_3.mp3 | 1 take, 4.76 s, -9.4 dB | no | +0.1 | |
| menu/blastNear_4.mp3 | 1 take, 4.74 s, -9.6 dB | no | +0.1 | |
| menu/blastMid_0.mp3 | 1 take, 3.62 s, -15.0 dB | no | 0.0 | |
| menu/blastMid_1.mp3 | 1 take, 3.37 s, -14.8 dB | no | 0.0 | |
| menu/blastMid_2.mp3 | 1 take, 3.50 s, -14.3 dB | no | 0.0 | |
| menu/blastMid_3.mp3 | 1 take, 3.42 s, -14.8 dB | no | 0.0 | |
| menu/blastMid_4.mp3 | 1 take, 3.29 s, -14.7 dB | no | 0.0 | |
| menu/blastFar_0.mp3 | 1 take, 3.49 s, -21.3 dB | no | +0.1 | |
| menu/blastFar_1.mp3 | 1 take, 3.32 s, -20.7 dB | no | +0.1 | |
| menu/blastFar_2.mp3 | 1 take, 3.29 s, -21.0 dB | no | +0.1 | |
| menu/blastFar_3.mp3 | 1 take, 3.64 s, -20.9 dB | no | 0.0 | |
| menu/blastFar_4.mp3 | 1 take, 3.34 s, -21.0 dB | no | 0.0 | |
| menu/blastFar_5.mp3 | 1 take, 3.55 s, -21.7 dB | no | +0.1 | |
| menu/burstNear_0.mp3 | 1 take, 2.36 s, -11.3 dB | no | -0.1 | |
| menu/burstNear_1.mp3 | 1 take, 2.33 s, -11.4 dB | no | 0.0 | |
| menu/burstNear_2.mp3 | 1 take, 2.47 s, -12.2 dB | no | 0.0 | |
| menu/burstNear_3.mp3 | 1 take, 2.32 s, -11.3 dB | no | -0.1 | |
| menu/burstNear_4.mp3 | 1 take, 2.40 s, -10.9 dB | no | 0.0 | |
| menu/burstNear_5.mp3 | 1 take, 2.37 s, -12.1 dB | no | 0.0 | |
| menu/wreckNear_0.mp3 | 1 take, 5.81 s, -10.4 dB | no | 0.0 | |
| menu/wreckNear_1.mp3 | 1 take, 5.81 s, -10.1 dB | no | +0.1 | |
| menu/wreckNear_2.mp3 | 1 take, 5.77 s, -9.9 dB | no | 0.0 | |
| menu/wreckNear_3.mp3 | 1 take, 5.78 s, -10.0 dB | no | +0.1 | |
| menu/rubble_0.mp3 | 1 take, 4.33 s, -18.2 dB | no | 0.0 | |
| menu/rubble_1.mp3 | 1 take, 3.51 s, -18.4 dB | no | 0.0 | |
| menu/rubble_2.mp3 | 1 take, 3.79 s, -18.3 dB | no | +0.1 | |
| menu/rubble_3.mp3 | 1 take, 4.20 s, -18.6 dB | no | +0.1 | |
| menu/rubble_4.mp3 | 1 take, 4.03 s, -18.1 dB | no | 0.0 | |
| menu/coilStrike_0.mp3 | 1 take, 1.83 s, -21.1 dB | no | -0.1 | |
| menu/coilStrike_1.mp3 | 1 take, 1.83 s, -18.7 dB | no | 0.0 | |
| menu/coilStrike_2.mp3 | 1 take, 1.90 s, -18.7 dB | no | -0.1 | |
| menu/coilStrike_3.mp3 | 1 take, 1.90 s, -17.1 dB | no | 0.0 | |
| menu/coilStrike_4.mp3 | 1 take, 1.87 s, -18.5 dB | no | 0.0 | |
| menu/jet_0.mp3 | 1 take, 7.13 s, -14.9 dB | no | 0.0 | |
| menu/jet_1.mp3 | 1 take, 7.14 s, -14.8 dB | no | +0.1 | |
| menu/jet_2.mp3 | 1 take, 7.20 s, -14.7 dB | no | -0.1 | |
| menu/jet_3.mp3 | 1 take, 7.14 s, -14.6 dB | no | 0.0 | |
| menu/crowsFlee_0.mp3 | 1 take, 3.51 s, -23.8 dB | yes, was missing | +0.1 | |
| menu/crowsFlee_1.mp3 | 1 take, 3.63 s, -23.2 dB | no | +0.1 | |
| menu/crowsFlee_2.mp3 | 1 take, 3.24 s, -24.4 dB | yes, was missing | +0.1 | |
| menu/tankGunMid.mp3 | 4 takes, 8.04 s, -15.9 to -15.2 dB | no | 0.0 | pauses 77 dB below the peaks |
| menu/machineGun.mp3 | 10 takes, 16.21 s, -15.9 to -13.9 dB | no | -0.3 | pauses 54 dB below the peaks; decoded peak +0.3 dB, no flat tops: the encoder moved one peak, the app calculates with floating point numbers |
| menu/rifle.mp3 | 6 takes, 7.28 s, -17.5 to -15.7 dB | no | +0.2 | pauses 60 dB below the peaks |
| menu/rifleFar.mp3 | 5 takes, 9.33 s, -23.5 to -23.0 dB | no | -0.1 | pauses 168 dB below the peaks |
| menu/rocket.mp3 | 4 takes, 9.22 s, -14.2 to -14.1 dB | no | +0.1 | pauses 55 dB below the peaks |
| menu/incoming.mp3 | 5 takes, 6.00 s, -18.9 to -18.1 dB | no | +0.2 | pauses 44 dB below the peaks |
| menu/ricochet.mp3 | 6 takes, 4.18 s, -23.1 to -22.5 dB | no | +0.2 | pauses 51 dB below the peaks |
| menu/burstMid.mp3 | 5 takes, 9.84 s, -17.9 to -17.4 dB | no | +0.1 | pauses 76 dB below the peaks |
| menu/coilCharge.mp3 | 3 takes, 4.50 s, -22.5 to -21.6 dB | no | +0.1 | pauses 70 dB below the peaks |
| menu/beamCharge.mp3 | 3 takes, 4.50 s, -24.5 to -24.2 dB | no | +0.3 | pauses 60 dB below the peaks |
| menu/beamStrike.mp3 | 4 takes, 6.92 s, -15.6 to -15.2 dB | no | +0.2 | pauses 56 dB below the peaks |
| menu/gunshipFalls.mp3 | 3 takes, 8.10 s, -16.7 to -16.3 dB | no | 0.0 | pauses 78 dB below the peaks |
| menu/crow.mp3 | 8 takes, 10.86 s, -25.3 to -24.4 dB | yes, was missing | +0.1 | pauses 76 dB below the peaks |

### interface, 1 files
| file | in the list | made again | difference in dB | remarks |
|---|---|---|---|---|
| ui/interface.mp3 | 37 takes, 14.12 s, -32.5 to -21.0 dB | no | -0.1 | pauses 49 dB below the peaks |
