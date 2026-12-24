# volt-rules: electricity runs through water (the rule)

## For the other groups
- Take it with `git fetch ../volt-rules volt-rules && git merge FETCH_HEAD` (weather of `volt-weather` 4bafb28 is in it, the three conflicts of `Game.ts`, `GameFactory.ts`, `GameOpts.ts` are settled: keep both).
- The event comes **before** anybody is hurt: everybody in `hurt` still stands in his place and is alive, then `InflictDamage`, `ObjectAttacked` and, for those who die, `ObjectDestroy` follow in the same tick.
  `path` is ordered from the hit outwards, `from` always points to an earlier entry, -1 for the first. At most 81 cells in open water and 25 on soaked ground (see "Decisions").
- `position` is where the shot arrived, `source` the unit or the building that fired (nothing for a lightning storm), `power` the damage of the shot before armour (50 for a trooper, 135 for a tank, 200 for a coil, 250 for a stroke).
- **volt-show**: `hasPuddle(tile, wetness)` in `src/game/conduction/findLiquid.ts` says for every open cell whether it carries current. Where the display has no water on such a cell draw a film of water or wet mud there, then what one sees and what hurts agree.
  A submarine in `hurt` is still under water when the event comes, and up in the same tick.
- `game.conductionTrait` exists only when the option is on.
