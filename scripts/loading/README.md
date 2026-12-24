# Pictures of the loading screens

Every country has one picture, 1280 x 592 pixels, that fills any window at a whole-number scale. It is made in two steps:

1. **Generator** (this folder, Node, no packages): `scenes/<name>.mjs` builds a stage out of the game's own models and a
   few shapes, sets the light and names the planes. A small ray tracer renders it, `lib/develop.mjs` reduces the light to
   one palette of about 118 colours with hue-shifted ramps, and `lib/sheet.mjs` writes all planes into one indexed PNG:
   `public/res/loading/<name>.png`, with their places in `scenery/sheets.json`.
2. **Player** (`src/gui/screen/game/loadingScreen/scenery`): `scenes/<name>.ts` says how the planes move and which
   effects live on them: smoke, flags, rain, lightning, water, tracers. Effects are functions of time without a state,
   painted on the grid of the picture in a worker.

```sh
node scripts/loading/build.mjs                           # all pictures
node scripts/loading/build.mjs france                    # one of them, 10 to 20 seconds
node scripts/loading/build.mjs france --draft 2 --look a.png   # only a quick look, writes no sheet
node scripts/loading/live.mjs france --at 0,1.6,4 --out a.png  # as the game shows it at these seconds
```

After a change to a scene run the build again: a test compares the picture with the list.

## A new picture

- Add its name to `SCENES` in `build.mjs` and to `scenes` and `byCountry` in `scenery/pictures.ts`.
- Composition: small windows show about 512 columns around `heart` and 250 rows above the texts. Hero and landmark have
  to be in there. The lowest 150 rows lie behind the texts and should be calm.
- One light, one mood: `mood` gives the colours of key light, sky and shadow; `haze` separates near from far.
- Sheets stay below 700 KB. Most of them need less than 240.
