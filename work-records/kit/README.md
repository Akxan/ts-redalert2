# Kit: scenes that cost little

Drawing is done by the processor and is slow (about 1 to 5 s per picture), everything else is fast. So the page gets a clock of its own (`clock-init.js`):
time only passes when you say so, and nothing is drawn but the pictures you ask for. Never write your own waiting loops.

    cd $L; node harness/run.mjs --ws w/<track> --scenario skirmish --init kit/clock-init.js --script w/<track>-tmp/x.mjs --size 1280x720 --dpr 1 --fit --effects high --weather off

    // w/<track>-tmp/x.mjs
    import { begin, ev, film, kit, run, shot, report } from '$WORK/lab/kit/kit.mjs';
    export default async ({ page, ctx }) => {
        await begin({ page, ctx }, { map: 'temperate' });            // temperate | snow | urban ..., an empty map with two far yards
        const [spot] = await kit(page, 'meadow', 8);                 // open grass; or your own { rx, ry }
        await ev(page, (k, t, s) => { t.clear(s, 16, true); k.centre(s.rx, s.ry); k.zoom(1.5); window.heli = t.spawn('SHAD', 'me', s.rx, s.ry); }, spot);
        await kit(page, 'weather', 'gale', 1);                       // clear cloudy rain storm fog snow sand gale hail blizzard ice heat shower
        await run(page, 3);                                          // three seconds of the match, not drawn
        await shot(page, '/abs/path/a.png', [340, 160, 600, 400]);   // one picture (crop in pixels of the view)
        await film(page, '/abs/path/film.png', [0, 0.1, 0.2, 0.4, 0.8, 1.6], { crop: [340, 160, 600, 400], cols: 3 });
        console.log(await report(page));                             // errors of the page and milliseconds per frame (script only)
    };

- `k` = `window.__kit` (weather, dry, zoom, look(yaw, pitch), centre, options({ quality: 1..5, view: 0 | 1 }), pass(seconds) = minutes for the effects while the match stands still, meadow),
  `t` = `window.__tools` (spawn, order, clear, tile, get, player, damage ...: harness/scenarios/game.mjs, line 12 and below), `window.__ra2debug.worldView.vfx.find('weather')` = a module by name.
- One script = one load of the page (30 to 60 s) and as many pictures as you like: put a whole series into one run, at most 90 s, and look at the strips with the Read tool.
- Small pictures are quick: crop with a small `--size` (960x600) for tries, the full size only for the final proof.
- The weather can be compared with itself: `Math.random` gives the same numbers in every run (`window.__clock.reseed(n)`).
