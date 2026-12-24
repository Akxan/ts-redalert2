# Electricity runs through water and other liquids: contract for everybody

The player's words (24 December 14:27): **"而且电机攻击 如果有水 和液体 要有 导电效果和导电攻击 更符合真实物理效果"**
(Electric attacks have to conduct when there is water or another liquid: one must SEE it, and it must HURT, as in real physics.)
Like the breakable cliffs this is an ordered change of the rules: here, and only for this, `src/game` is to be changed. It stays a deterministic lockstep
(whole numbers or + - x / only, no `Math.sin/exp/pow`, own generator, the same order on every computer, nothing read from the display).

## 1. Who does what (all start at once, nobody waits)
| Group | Workspace | Owns |
|---|---|---|
| **volt-rules** | `lab/w/volt-rules` | the rule itself: `src/game/conduction/*`, `src/game/trait/ConductionTrait.ts`, `src/game/event/ConductionEvent.ts`, the call in `Warhead.detonate`, the switch in lobby, options, network, recordings, tests |
| **volt-weather** | `lab/w/volt-weather` | one weather for the whole match: `src/game/weather/WeatherPlan.ts` and what follows it in `vfx/weather/WeatherDirector.ts`, `WeatherModule.ts`, option pages, recordings, tests |
| **volt-show** | `lab/w/volt-show` | what one sees: `src/engine/vfx/energy/conduction/*` |
| **volt-sound** | `lab/w/volt-sound` | what one hears: recordings and their places |
Join: `lab/w/volt`. Base of all: the next version (`cp -Rc $WORK/next lab/w/<key>; git checkout -q -b <key>`).
Until the others are ready use small stand-ins behind the names below; do not commit stand-ins into files of others, say so in the notes.

## 2. The rule (numbers are decided, tune them only with a measured reason and write it down)
**Electric** is: every weapon with `IsElectricBolt=yes` (Tesla coil, Tesla trooper, Tesla tank, IFV with a Tesla trooper, their stronger versions), every stroke of the lightning storm
(`SpecialWarheadType.LightningStrike`, also the one from triggers of a map). Not electric: prism, laser, sonic, magnetic, fire, radiation.
**When**: where such a shot arrives (`Warhead.detonate`), after its ordinary damage, which does not change by one point. The current is a pass of its own.
**Where it runs**
- *Water*: cells of `LandType.Water`. From the cell that was hit to its 8 neighbours, step by step, as long as they are water, at most **4 steps**.
- *Wet ground*: cells of beach beside water always; every other open ground when `wetness` of the match (section 3) is 40 or more: a cell carries a puddle when its own hash (0 to 99, from rx, ry only)
  is below `wetness * 0.75`. At most **2 steps** from puddle to puddle; from a puddle into water and back it goes on with what is left. Not on rock, roofs, bridges, under buildings.
- A shot at something that flies or stands on a bridge does not reach what is below. A target that swims or floats, or stands in a puddle, brings the current into the liquid it stands in.
**How strong** (share of the damage of the shot, then armour (`computeDamage`) as always, rounded down)
| steps | 0 (others in the same cell) | 1 | 2 | 3 | 4 |
|---|---|---|---|---|---|
| water | 60 % | 45 % | 25 % | 12 % | 6 % |
| wet ground | 40 % | 22 % | 10 % | – | – |
**Who** feels it: people and animals who swim or stand in it 100 %; hovering and amphibious vehicles 50 %; ships 35 % (the steel hull leads it around the crew); wheels and tracks on wet ground 25 %;
nothing for buildings, walls, aircraft, things on a bridge, things that are electric themselves (Tesla troopers are insulated, Tesla tanks, coils), whoever is under the Iron Curtain, and the target of the shot itself
(it has had its damage). Friend and foe alike, as with every other splash (`AffectsAllies=no` counts as always), the shooter too when it stands in the same water and is not insulated.
Nobody is hurt twice by one shot: the strongest share counts. Kills count for the shooter, `infDeathType` is Electro.
**The event for the display**, dispatched once per shot that reached a liquid, also when nobody was hurt:
```ts
/** src/game/event/ConductionEvent.ts */
export enum Liquid { Water, Wet }
export interface ConductionStep { tile: Tile; /** index of the step it came from, -1 for the first */ from: number; steps: number; /** 0 to 1 */ share: number; liquid: Liquid }
export class ConductionEvent {
    readonly type = EventType.Conduction;
    constructor(readonly source: GameObject | undefined, readonly position: Vector3, readonly power: number,
        readonly path: readonly ConductionStep[], readonly hurt: readonly { obj: GameObject; damage: number; step: number }[]) {}
}
```
**Switch**: `GameOpts.conduction` ("水会导电" / "Water conducts electricity"), in the lobby of skirmish, LAN and online, on by default, stored in the preferred options, sent with the options of the match, stored in recordings.
Old recordings and options without it: off, the match goes exactly as before (bit by bit). Follow the way of the option for burning trees (`treeFireTrait`) and of the breakable ground (`lab/results/breach-design.md`, section 7).
**Cost**: at most 41 + 9 cells per shot, no work at all for shots on dry land; no lasting objects.

## 3. One weather for everybody
Today every player sees another weather (`WeatherDirector` is fed with the display's own random numbers), and the rules know nothing about it. From now on:
```ts
/** src/game/weather/WeatherPlan.ts: the weather of a match. The same for every player and in every recording. */
export interface WeatherPhase { kind: WeatherKind; /** percent */ strength: number; startTick: number; /** ticks until it is there completely */ changeTicks: number; endTick: number }
export class WeatherPlan {
    constructor(seed: number, theater: TheaterType, mode: WeatherMode) {}
    phaseAt(tick: number): WeatherPhase;
    /** Somebody picked another weather in a match alone. */
    pick(mode: WeatherMode, tick: number): void;
    /** 0 dry to 100 soaked: rises in rain (strong rain: soaked in about three minutes), falls slowly in the sun (about six minutes), rises when snow melts. Whole numbers, advanced by the match once per second of the match. */
    readonly wetness: number;
}
```
- Own generator with a seed made from the id and the time stamp of the match; the game's random numbers are not touched. Same kinds, weights, durations and strengths as `climate.ts` has today (move the pure part so that both sides share it; `src/game` must not import from `src/engine/vfx`).
- `WeatherDirector` follows the plan (kind, strength, start) and keeps doing the smooth changes. What the player likes must stay: pace of covers, slow drying, all kinds, sun breaks. Puddles, mud and wet looks of the display must agree with `wetness`
  (a player who sees puddles gets conduction, one who sees dust does not): compare both curves and bring the rule to the picture, not the other way round.
- Setting "天气": in a match alone it is the weather of the match, changing it goes through an ordinary recorded command of the player, so that recordings play the same. In a match with others the host chooses it in the lobby, the setting of the single player then only switches falling
  drops and flakes off for slow computers; wetness stays visible.
- Recordings and matches without a plan (older ones): the display chooses as today, `wetness` is 0.

## 4. What one sees and hears
Everything comes from the event. **volt-show**: the bolt goes into the water with a flash and a burst of steam; from there arcs run ALONG THE SURFACE, branching like roots, step by step outwards in the order of `path` (about 40 ms a step), flicker three to six times in 0.4 to 0.7 s, thinner and dimmer outwards;
they follow the waves, bend around the bank, end in small sparks on stones, reeds, metal. Light from below: the water glows blue-white for a moment, faces and hulls are lit. On land the arcs jump from puddle to puddle, over wet mud, blood, filled craters, wet tracks; steam rises, drops jump, the puddle ripples.
People in it cramp: stiff limbs, trembling, arcs that climb up the legs, a shower of drops, they fall over when it kills them, smoke afterwards; ships and tanks: arcs run around the hull, along rails, aerials and tracks; fish float up belly first now and then (deep water only), birds fly up.
Coils and Tesla tanks crackle in rain even at rest (small discharges, rare). The lightning storm over water or in rain is the biggest version. Never a flat stroke: thick bright core, glow, branches with depth, different every time.
**volt-sound**: a dull crack and hiss when the bolt enters water, crackling that runs outwards, sizzling steam, a deep hum of the charged water, small ticks when it ends; on puddles lighter. Realistic, no 8-bit beeps; volume by `power` and distance.
Quality levels, budgets (10 coils firing at a lake at once must stay smooth), nothing slides with the camera, the classic 2D view gets a simple version of the same.

## 5. Facts
Electric shots: `src/game/rules/WeaponRules.ts` (`isElectricBolt`), `src/game/Weapon.ts:210`, `src/game/Warhead.ts` (`detonate`, `computeDamage`, `inflictDamage`), `src/game/superweapon/LightningStormEffect.ts`, `src/game/trigger/executor/LightningStrikeExecutor.ts`, `InfDeathType.Electro`.
Display: `src/engine/vfx/energy/{electricity,BoltShape,EnergyModule,weaponEnergy,beams,shots,StormCell,charging}.ts`, `vfx/weather/{Lightning,PuddleMap,climate,WeatherDirector,WeatherModule}.ts`, `vfx/terrain` (puddles, craters with water, mud), `view3d/ground/waterShader.ts`.
Colleagues who touch the same at this moment: super weapons (`lab/w/chrono`: lightning storm), reactions of people who are hit (`lab/w/people-hit`), wind (`lab/w/air*`), soldiers inside buildings, crews and hits (`lab/w/{garrison,crews,ground-hits,hull-hits,hit-sounds}`). Read theirs, do not write there; keep your work in new files with one-line calls.
