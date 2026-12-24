import type { VfxContext } from "../../core/VfxContext";
import type { Point } from "../../life/Facade";
import { viewFrame } from "../../core/ViewFrame";
import { LeafKind } from "../../life/lifeSprites";
import { WeatherKind } from "../../WeatherInfo";
import type { LocalAir } from "../LocalAir";
import type { Flyers, LooseKind } from "../loose/Flyers";
import type { LooseName } from "../loose/looseKinds";
import type { OutdoorsTypes } from "../OutdoorsTypes";
import { LandmarkKind, placeInCrown, type Landmark } from "./Landmarks";
/** All rates are per second and tree at full strength on a good device. Most leaves go when a gust arrives. */
const LEAVES = { gale: 2.4, front: 30, hail: 1 };
const WHIRLED_LEAVES = 9;
/** Share of the leaves that the 3D view shows: each is a model there, which can be seen until it lies on the ground. */
const MODEL_LEAVES = 0.4;
/** Trees that lose as much as they can. In a forest they share it. */
const CROWD = 14;
const TWIGS = { gale: 0.09, whirl: 0.5, hail: 0.08 };
const BRANCHES = { gale: 0.012, whirl: 0.05, ice: 0.006 };
const DROPS = 1.3;
const SNOW_CLOUDS = 2.2;
const GLITTER = 0.7;
const ICE_CHIPS = 0.3;
/** Leaves leave the last of the room in the air to sheets and boards. */
const LEAF_LOAD = 0.75;
const HEAVY_ICE = 0.45;
const spot: Point = { x: 0, y: 0, z: 0 };
/** Trees lose leaves, twigs and now and then a branch, drip long after the rain, are powdered by the wind and glitter in the sun. */
export class TreeWeather {
    /** How many there were on the screen last time. */
    private count = 0;
    constructor(private readonly ctx: VfxContext, private readonly air: LocalAir, private readonly flyers: Flyers,
        private readonly kinds: Readonly<Record<LooseName, LooseKind>>, private readonly types: OutdoorsTypes) { }
    update(dt: number, landmarks: readonly Landmark[]): void {
        const { air, types, ctx: { weather: { kind, snow, hail, ice, wetness, rain, heat }, random, particles, quality } } = this;
        const density = dt * quality.weatherDensity;
        const share = density * Math.min(1, CROWD / Math.max(1, this.count));
        this.count = 0;
        const isSunny = kind === WeatherKind.SunShower || kind === WeatherKind.Clear || kind === WeatherKind.Heat;
        const drops = ice < 0.2 ? wetness * (1 - 0.6 * rain) * DROPS : 0;
        const glitter = Math.max(isSunny ? wetness : 0, ice * 0.8) * GLITTER;
        for (const tree of landmarks) {
            const { figure: crown, x, z } = tree;
            if (tree.kind !== LandmarkKind.Tree || !crown) {
                continue;
            }
            this.count++;
            const gale = air.galeAt(x, z), force = gale * gale, pull = air.pullAt(x, z) ** 2;
            if (crown.leaf !== undefined) {
                const isSolid = viewFrame.isSolid, torn = (LEAVES.gale * force + LEAVES.front * air.frontAt(x, z) + LEAVES.hail * hail) * share;
                for (let i = random.round(isSolid ? torn * MODEL_LEAVES : torn); i > 0; i--) {
                    if (isSolid) {
                        if (this.flyers.load < LEAF_LOAD) {
                            this.lose(tree, crown.leaf === LeafKind.Dry ? "dryLeaf" : "greenLeaf");
                        }
                    }
                    else if (placeInCrown(tree, crown, random, spot)) {
                        particles.spawn(types.leaves[crown.leaf], spot.x, spot.y, spot.z, random.spread(280), random.range(-40, 260), random.spread(280));
                    }
                }
                for (let i = this.flyers.load < LEAF_LOAD ? random.round(WHIRLED_LEAVES * pull * density) : 0; i > 0; i--) {
                    this.lose(tree, crown.leaf === LeafKind.Dry ? "dryLeaf" : "greenLeaf");
                }
                if (random.chance((TWIGS.gale * force + TWIGS.whirl * pull + TWIGS.hail * hail) * density)) {
                    this.lose(tree, crown.leaf === LeafKind.Dry ? "dryTuft" : "greenTuft");
                }
            }
            if (random.chance((BRANCHES.gale * force * gale + BRANCHES.whirl * pull + BRANCHES.ice * Math.max(0, ice - HEAVY_ICE)) * dt)) {
                this.breakBranch(tree);
            }
            if (drops > 0.06) {
                for (let i = random.round(drops * density); i > 0; i--) {
                    if (placeInCrown(tree, crown, random, spot)) {
                        particles.spawn(types.drip, spot.x, spot.y, spot.z, 0, 0, 0);
                    }
                }
            }
            if (snow > 0.25 && gale > 0.05 && random.chance(SNOW_CLOUDS * snow * gale * density) && placeInCrown(tree, crown, random, spot)) {
                const wind = air.at(x, z);
                particles.spawn(types.spindrift, spot.x, spot.y, spot.z, wind.x * 0.5, 0, wind.z * 0.5);
            }
            if (random.chance(glitter * density) && placeInCrown(tree, crown, random, spot)) {
                particles.spawn(types.twinkle, spot.x, spot.y, spot.z, 0, 0, 0, types.glint);
            }
            if (ice > 0.3 && random.chance(ICE_CHIPS * ice * (0.2 + gale + heat) * density) && placeInCrown(tree, crown, random, spot)) {
                particles.spawn(types.iceShard, spot.x, spot.y, spot.z, random.spread(60), 0, random.spread(60), 1, -1, 2);
            }
        }
    }
    /** A branch gives way: a crack, twigs and leaves come down. */
    breakBranch(tree: Landmark): void {
        const { ctx: { signals, random, ground, kit, particles, weather, amount }, flyers, kinds, types } = this;
        const { figure: crown } = tree;
        if (!crown || !placeInCrown(tree, crown, random, spot)) {
            return;
        }
        const { x, y, z } = spot;
        signals.clatter.emit({ x, y, z, speed: 520, material: "wood", surface: ground.surfaceAt(x, z), thing: "bough" });
        for (let i = 0; i < 3; i++) {
            spot.x = x + random.spread(40);
            spot.z = z + random.spread(40);
            flyers.launch(i ? weather.snow > 0.3 ? kinds.snowyTuft : crown.leaf === LeafKind.Dry ? kinds.dryTuft : kinds.greenTuft : kinds.stick, spot);
        }
        for (let i = amount(5 * weather.ice); i > 0; i--) {
            particles.spawn(types.iceShard, x, y, z, random.spread(150), random.range(0, 120), random.spread(150), 1, -1, 2);
        }
        if (weather.snow > 0.3) {
            kit.burst(types.powder, amount(3), x, y, z, 120, 40);
        }
    }
    private lose(tree: Landmark, name: LooseName): void {
        const { flyers, kinds, ctx: { random } } = this;
        if (placeInCrown(tree, tree.figure!, random, spot)) {
            flyers.launch(kinds[name], spot);
        }
    }
}
