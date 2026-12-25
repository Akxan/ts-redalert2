import { GRAVITY } from "@/engine/view3d/things/proportions";
import { weathering } from "@/engine/gfx/weathering/weathering";
import { CloudKind } from "../../core/cloudShader";
import { GroundRule, ParticleType } from "../../core/ParticlePool";
import { PIXEL_RISE } from "../../core/SpriteBatch";
import { createBlankSprite } from "../../core/SpriteBank";
import { Fluid } from "../../core/Terrain";
import type { VfxContext } from "../../core/VfxContext";
import { VfxRandom } from "../../core/VfxRandom";
import { viewFrame } from "../../core/ViewFrame";
import type { Point } from "../../life/Facade";
import type { Flow } from "../../terrain/paint/LandAir";
import type { OutdoorsStage } from "../OutdoorsStage";
import type { OutdoorsTypes } from "../OutdoorsTypes";
import { FOAM_FRAMES, JET_LEAN, JET_LENGTH, JET_STAGES } from "../sprites/waterSprites";
import type { EdgePlace, House } from "./House";
import type { HouseShape } from "./HouseShape";
/** Columns of an edge that feed one jet, and the most jets of one house by quality level from Minimal to Ultra. */
const COLUMNS = 30;
const MOST_JETS = [0, 0, 1, 2, 4, 5];
/** Water on the roofs, from 0 to 1, at which the first gutters run over, and the last ones. */
const FIRST_JET = 0.14;
const LAST_JET = 0.85;
/** Pixels after which the air has torn a strong jet to pieces, and after which nothing is left of it. */
const TORN = 46;
const LONGEST = 104;
/** World units per second with which the water leaves the edge, and how much of the wind bends it. */
const LEAP = 60;
const BENDING = 0.055;
/** Seconds between two times water is poured on the ground, and how much a jet brings in a second. */
const SPILL_SECONDS = 0.5;
const SPILL = 0.55;
const FOAM_FPS = 13;
/** The 3D view: pieces of water that leave a gutter in a second, share of the speed of the air that they have at once, and of them that make a puddle. */
const GUSH = 21;
const BLOWN = 0.13;
const POURING = 0.12;
/** Drops per second and house while it is wet. */
const DRIPS = 5;
/** The same from a warm roof with snow on it. */
const MELTING = 7;
/** Wetness of the ground from which roofs no longer drip. */
const DRY = 0.08;
interface Jet {
    readonly edge: EdgePlace;
    /** Water on the roof that it begins with. */
    readonly starts: number;
    readonly phase: number;
}
/** A model has edges on all sides, and half of them are out of sight. */
const SIDES = 2;
/** Pixels above the ground from which on a place is no yard but a roof. */
const CAUGHT = 3;
const start: Point = { x: 0, y: 0, z: 0 };
const spot: Point = { x: 0, y: 0, z: 0 };
/** The way out from the wall. */
const out: Point = { x: 0, y: 0, z: 0 };
/** Gutters run over: jets from the edges of the roofs, foam and puddles at their feet, and drops for a long time afterwards. */
export class RoofRain {
    private readonly jets = new WeakMap<HouseShape, readonly Jet[]>();
    private time = 0;
    private clock = 0;
    private readonly gush: ParticleType;
    private readonly flow: Flow = { x: 0, y: 0, z: 0 };
    constructor(private readonly ctx: VfxContext, private readonly stage: OutdoorsStage, private readonly types: OutdoorsTypes) {
        const { palette, particles, random, terrain, kit } = ctx;
        this.gush = new ParticleType({
            sprite: createBlankSprite("outdoors:gush", 13, 4), palettes: [palette.row("water")], life: [3, 3], gravity: GRAVITY, drag: 0.25, wind: 0.3, streak: true,
            cloud: CloudKind.Liquid, coverage: [0.85, 0.75, 0.6], ground: GroundRule.Die, nearer: 6, priority: 0,
            onGround: (x, y, z) => {
                if (random.chance(POURING)) {
                    terrain.spill(Fluid.Water, x, z, SPILL / GUSH / POURING);
                }
                if (random.chance(0.35)) {
                    particles.spawn(kit.ripple, x, y + ctx.ground.poolDepth(x, z, y) + 1, z, 0, 0, 0, 0.7);
                }
            },
        });
    }
    update(dt: number, houses: readonly House[]): void {
        const { ctx: { weather, random, quality } } = this;
        const water = weathering.flow.value.x * (1 - weather.ice);
        this.time += dt;
        this.clock -= dt;
        const spill = this.clock <= 0 ? SPILL * SPILL_SECONDS : 0;
        if (spill) {
            this.clock = SPILL_SECONDS;
        }
        const drips = weather.wetness > DRY ? weather.wetness * (1 - weather.ice) * (1 - 0.7 * water) * DRIPS * dt : 0;
        const melting = Math.min(1, weather.snow * 1.5) * MELTING * dt;
        for (const house of houses) {
            const { shape, chance } = house;
            if (!shape) {
                continue;
            }
            if (water > FIRST_JET) {
                const jets = this.getJets(shape);
                // Houses with the same picture begin at different places.
                const first = Math.floor(chance * jets.length);
                for (let i = Math.min(jets.length, MOST_JETS[quality.tier] * (house.isSolid ? SIDES : 1)) - 1; i >= 0; i--) {
                    const jet = jets[(first + i) % jets.length];
                    const strength = Math.min(1, (water - jet.starts) * 4);
                    if (strength > 0 && viewFrame.isSolid) {
                        this.fall(house, jet, strength, dt);
                    }
                    else if (strength > 0) {
                        this.pour(house, jet, strength, spill);
                    }
                }
            }
            for (let i = random.round((drips + house.warmth * melting) * (house.isSolid ? SIDES : 1)); i > 0; i--) {
                this.drip(house);
            }
        }
    }
    private getJets(shape: HouseShape): readonly Jet[] {
        let jets = this.jets.get(shape);
        if (!jets) {
            const random = new VfxRandom(shape.eaves.length * 7 + shape.roof.length);
            jets = shape.eaves.flatMap((eave) => {
                const count = Math.max(1, Math.round(eave.rows.length / COLUMNS));
                return Array.from({ length: count }, (_, i) => ({
                    edge: { eave, index: Math.floor(((i + random.range(0.15, 0.85)) / count) * eave.rows.length) },
                    starts: random.range(FIRST_JET, LAST_JET), phase: random.next(),
                }));
            }).map((jet) => ({ jet, order: random.next() + jet.edge.eave.falls[jet.edge.index] / TORN })).sort((a, b) => a.order - b.order).map(({ jet }) => jet);
            this.jets.set(shape, jets);
        }
        return jets;
    }
    private pour(house: House, { edge, phase }: Jet, strength: number, spill: number): void {
        const { stage, types: { water: { jet, foam } }, time, ctx: { ground, view, terrain, random, particles, kit } } = this;
        house.placeAtEdge(edge, 0, start);
        house.faceOf(edge, out);
        const { isSolid } = house, height = (start.y - ground.groundY(start.x, start.z)) / PIXEL_RISE;
        // A model tells what is below: the ground, the yard, or a roof that catches it.
        const rows = isSolid ? Math.min(height, edge.eave.falls[edge.index]) : height, isCaught = height - rows > CAUGHT;
        const variants = jet.variants / JET_STAGES;
        // Seen from the side the way down is longer than from above, and the pieces have to meet.
        const rise = isSolid ? viewFrame.uniforms.uRise.value : 1, step = JET_LENGTH / Math.max(1, rise), squash = Math.min(1, rise);
        // The pieces move down with the water.
        const first = ((time * 11 + phase) % 1) * step;
        this.follow(first);
        for (let row = first; row < Math.min(rows, LONGEST) - step / 2; row += step) {
            const before = view.toScreenX(spot.x, spot.z);
            this.follow(row + step);
            const lean = Math.max(-JET_LEAN, Math.min(JET_LEAN, Math.round(view.toScreenX(spot.x, spot.z) - before)));
            const torn = Math.min(JET_STAGES - 1, Math.floor((row / TORN) * (JET_STAGES - 1) * (1.5 - strength * 0.6) + (1 - strength)));
            const pattern = Math.floor(time * 11 + phase + row / step + 64) % variants, image = (torn * variants + pattern) * jet.frames + lean + JET_LEAN;
            this.follow(row + step / 2);
            if (isSolid) {
                stage.put(jet, image, spot, 1, { coverage: 0.5 + 0.35 * strength, squash });
            }
            else {
                stage.stick(jet, image, spot, 6);
            }
            this.follow(row + step);
        }
        if (rows > LONGEST) {
            return;
        }
        this.follow(rows);
        spot.y = isSolid ? spot.y : ground.groundY(spot.x, spot.z);
        const frame = Math.floor(time * FOAM_FPS + phase * FOAM_FRAMES) % FOAM_FRAMES;
        const image = (Math.floor((time * FOAM_FPS) / FOAM_FRAMES + phase * 5) % foam.variants) * foam.frames + frame, coverage = (0.4 + 0.6 * strength) * (1 - (0.6 * rows) / LONGEST);
        if (isSolid) {
            stage.put(foam, image, spot, 3, { coverage: coverage * 0.8 });
        }
        else {
            stage.stick(foam, image, spot, 5, { coverage });
        }
        if (spill && !isCaught) {
            terrain.spill(Fluid.Water, spot.x, spot.z, spill * strength);
            if (random.chance(0.3)) {
                particles.spawn(kit.ripple, spot.x, spot.y + ground.poolDepth(spot.x, spot.z, spot.y), spot.z, 0, 0, 0);
            }
        }
    }
    /** In the 3D view the water really falls, and whatever blows there takes it along. */
    private fall(house: House, { edge }: Jet, strength: number, dt: number): void {
        const { ctx: { amount, random, particles, air }, flow } = this;
        for (let i = amount(GUSH * strength * dt); i > 0; i--) {
            const { x, y, z } = house.placeAtEdge(edge, 0, start), isLeft = house.facade.isLeft(edge.eave.left + edge.index);
            air.at(x, y, z, flow);
            particles.spawn(this.gush, x + random.spread(6), y - random.next() * 12, z + random.spread(6),
                (isLeft ? 0 : LEAP) + flow.x * BLOWN + random.spread(14), random.range(-70, 0), (isLeft ? LEAP : 0) + flow.z * BLOWN + random.spread(14), 0.6 + 0.6 * strength);
        }
    }
    /** Where the water of a jet is after so many pixels of its way down. */
    private follow(row: number): void {
        const { wind } = this.ctx;
        const seconds = Math.sqrt((2 * row * PIXEL_RISE) / GRAVITY);
        spot.x = start.x + (out.x * LEAP + wind.x * BENDING * seconds) * seconds;
        spot.y = start.y - row * PIXEL_RISE;
        spot.z = start.z + (out.z * LEAP + wind.z * BENDING * seconds) * seconds;
    }
    private drip(house: House): void {
        const { random, particles } = this.ctx;
        const edge = house.pickEdge(random);
        if (edge) {
            const { x, y, z } = house.placeAtEdge(edge, 1, spot);
            particles.spawn(this.types.drip, x, y, z, 0, 0, 0);
        }
    }
}
