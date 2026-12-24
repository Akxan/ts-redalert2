import { Vector3 } from "three";
import { TiberiumTreeTrait } from "@/game/gameobject/trait/TiberiumTreeTrait";
import { Surface, type GroundTile } from "../core/GroundModel";
import { Animation, GroundRule, ParticleType } from "../core/ParticlePool";
import type { VfxContext, VfxWorld } from "../core/VfxContext";
import type { GroundDust } from "./GroundDust";
import type { LifeTypes } from "./LifeTypes";
/** Pixels around the screen in which a rig is looked after. */
const MARGIN = 160;
/** Per second: wisps of dust over the shaft, puffs at its foot, smoke of the engine, crumbs that fall from the chute. */
const DUST = 15, PUFFS = 1.6, SMOKE = 4, CRUMBS = 5;
/** Share of the dust that rises in larger clouds. */
const CLOUDS = 0.16;
/** Wet ore makes less dust. */
const WET_DUST = 0.12;
/** Ticks before the next ore comes up in which the rig remembers what lies around it. */
const SOON = 4;
/** Cells around a rig in which its ore lands, as the match has it. */
const REACH = 2, SIDE = 2 * REACH + 1;
/** Seconds for which it spits after ore has come up, and seconds that a lump is in the air. */
const SPIT_SECONDS = 1.1, FLIGHT = [0.7, 1.05] as const;
const GRAVITY = 1150;
/** Where dust, smoke and ore leave the rig if only its picture is shown. */
const PICTURE_PLACES: Record<string, readonly [number, number, number]> = { shaft: [0, 60, 0], exhaust: [-90, 105, -40], spout: [84, 62, 8] };
interface Terrain {
    readonly tile: GroundTile;
    isTerrain(): boolean;
    readonly isDestroyed?: boolean;
    readonly traits: { find(type: unknown): unknown };
}
/** What the rig counts for itself in the match: read only. */
interface Counter {
    readonly ticksSinceLastSpawn: number;
    readonly cooldownTicks: number;
}
interface Ore {
    isOverlay(): boolean;
    isTiberium?(): boolean;
    value: number;
}
interface Drill {
    readonly thing: Terrain;
    readonly counter: Counter;
    readonly x: number;
    readonly z: number;
    ticks: number;
    /** Bails on the cells around it, just before it brings up more. */
    readonly bails: Int8Array;
    /** Seconds for which it still spits, and where to. */
    spits: number;
    aimX: number;
    aimZ: number;
}
const place = new Vector3();
/** The rigs that bring up ore: dust, smoke, and the lumps that fly to the place where the match lets new ore appear. */
export class OreDrills {
    private readonly drills: Drill[] = [];
    private readonly cloud: ParticleType;
    private readonly wisp: ParticleType;
    private readonly lump: ParticleType;
    private readonly crumb: ParticleType;
    private world?: VfxWorld;
    constructor(private readonly ctx: VfxContext, private readonly types: LifeTypes, private readonly dust: GroundDust) {
        const { kit, palette } = ctx, thrown = { sprite: kit.sprites.chip, palettes: [palette.row("gold")], animation: Animation.Still, spin: 11, turned: true, nearer: 2 };
        const dusty = { palettes: [palette.row("dust")], drag: 1.1, wind: 0.85, gravity: -9, jitter: 40, priority: 0 as const };
        this.cloud = new ParticleType({ ...dusty, sprite: kit.sprites.puff, life: [1.4, 2.8], nearer: 4, coverage: [0.12, 0.36, 0.24, 0.06] });
        this.wisp = new ParticleType({ ...dusty, sprite: kit.sprites.wisp, life: [0.9, 2.3], nearer: 2, coverage: [0.45, 0.62, 0.42, 0.12] });
        this.lump = new ParticleType({ ...thrown, life: [1.3, 1.9], gravity: GRAVITY, ground: GroundRule.Bounce, bounce: 0.25, coverage: [1, 1, 1, 0.5] });
        this.crumb = new ParticleType({ ...thrown, life: [0.45, 0.7], gravity: 700, ground: GroundRule.Bounce, bounce: 0.2, priority: 0 });
    }
    connect(world: VfxWorld): void {
        this.world = world;
        const objects = world.game.getWorld();
        for (const thing of objects.getAllObjects()) {
            this.add(thing);
        }
        const handleSpawn = world.guard((thing: Terrain) => this.add(thing));
        objects.onObjectSpawned.subscribe(handleSpawn);
        world.onDispose(() => objects.onObjectSpawned.unsubscribe(handleSpawn));
    }
    update(dt: number): void {
        const { ctx, drills } = this;
        for (let i = drills.length - 1; i >= 0; i--) {
            const drill = drills[i];
            if (drill.thing.isDestroyed) {
                drills.splice(i, 1);
                continue;
            }
            this.follow(drill);
            if (dt > 0 && ctx.view.contains(drill.x, ctx.ground.groundY(drill.x, drill.z), drill.z, MARGIN) && this.world!.isRevealed(drill.x, drill.z)) {
                this.work(drill, dt);
            }
            drill.spits -= dt;
        }
    }
    private add(thing: Terrain): void {
        const counter = thing.isTerrain() ? thing.traits.find(TiberiumTreeTrait) as Counter | undefined : undefined;
        if (counter) {
            const { rx, ry } = thing.tile;
            this.drills.push({
                thing, counter, x: (rx + 0.5) * 256, z: (ry + 0.5) * 256, ticks: counter.ticksSinceLastSpawn, bails: new Int8Array(SIDE * SIDE).fill(-1),
                spits: 0, aimX: 0, aimZ: 0,
            });
        }
    }
    /** Finds out when the match has let new ore appear, and where. */
    private follow(drill: Drill): void {
        const { counter } = drill, ticks = counter.ticksSinceLastSpawn;
        if (ticks < drill.ticks) {
            const cell = this.findNew(drill);
            drill.spits = SPIT_SECONDS;
            drill.aimX = cell < 0 ? NaN : drill.x + (cell % SIDE - REACH) * 256;
            drill.aimZ = drill.z + (Math.floor(cell / SIDE) - REACH) * 256;
        }
        else if (ticks > counter.cooldownTicks - SOON) {
            for (let i = 0; i < drill.bails.length; i++) {
                drill.bails[i] = this.countBails(drill, i);
            }
        }
        drill.ticks = ticks;
    }
    private findNew(drill: Drill): number {
        for (let i = 0; i < drill.bails.length; i++) {
            if (this.countBails(drill, i) > drill.bails[i]) {
                return i;
            }
        }
        return -1;
    }
    private countBails({ thing: { tile } }: Drill, cell: number): number {
        const map = this.world!.game.map, other = map.tiles.getByMapCoords(tile.rx + cell % SIDE - REACH, tile.ry + Math.floor(cell / SIDE) - REACH);
        const ore = other && (map.getObjectsOnTile(other) as Ore[]).find((object) => object.isOverlay() && object.isTiberium?.());
        return ore ? ore.value : -1;
    }
    private work(drill: Drill, dt: number): void {
        const { ctx, types, dust } = this, { random, particles, weather, wind, terrain } = ctx, isSpitting = drill.spits > 0;
        const dry = Math.max(WET_DUST, 1 - weather.wetness * 1.4 - terrain.snowAt(drill.x, drill.z) * 0.85) * (isSpitting ? 2.6 : 1);
        for (let i = this.count(DUST * dry * dt); i > 0; i--) {
            // It wells up at the foot and drifts away as a low trail, so that the derrick is seen above it.
            const { x, y, z } = this.locate(drill, "shaft"), angle = random.next() * Math.PI * 2, outX = Math.cos(angle), outZ = Math.sin(angle), way = random.range(10, 110);
            particles.spawn(random.chance(CLOUDS) ? this.cloud : this.wisp, x + outX * way, y - 30 + random.range(0, 26), z + outZ * way,
                outX * 30 + wind.x * 0.4, random.range(8, isSpitting ? 60 : 30), outZ * 30 + wind.z * 0.4, isSpitting && random.chance(0.3) ? 2 : 1);
        }
        for (let i = this.count(PUFFS * dt); i > 0; i--) {
            const angle = random.next() * Math.PI * 2, x = Math.cos(angle), z = Math.sin(angle);
            dust.puff(drill.x + x * 70, drill.z + z * 70, x * 45, 22, z * 45, Surface.Soil);
        }
        for (let i = this.count(SMOKE * (isSpitting ? 2 : 1) * dt); i > 0; i--) {
            const { x, y, z } = this.locate(drill, "exhaust");
            particles.spawn(types.thinSmoke, x, y, z, random.spread(14), random.range(70, 110), random.spread(14));
        }
        for (let i = this.count(CRUMBS * (isSpitting ? 3 : 1) * dt); i > 0; i--) {
            const { x, y, z } = this.locate(drill, "spout"), outX = (x - drill.x) * 0.6, outZ = (z - drill.z) * 0.6;
            particles.spawn(this.crumb, x + random.spread(12), y + 6, z + random.spread(12), outX + random.spread(20), random.range(-20, 30), outZ + random.spread(20));
        }
        // New ore is not simply there: the screw throws it over to its cell.
        for (let i = isSpitting ? this.count(16 * dt) : 0; i > 0; i--) {
            const { x, y, z } = this.locate(drill, "shaft"), angle = random.next() * Math.PI * 2, far = random.range(200, 420);
            const toX = (Number.isNaN(drill.aimX) ? drill.x + Math.cos(angle) * far : drill.aimX) + random.spread(80);
            const toZ = (Number.isNaN(drill.aimX) ? drill.z + Math.sin(angle) * far : drill.aimZ) + random.spread(80);
            const seconds = random.range(FLIGHT[0], FLIGHT[1]);
            particles.spawn(this.lump, x, y + 20, z, (toX - x) / seconds, (ctx.ground.groundY(toX, toZ) - y - 20) / seconds + GRAVITY * seconds / 2, (toZ - z) / seconds);
        }
    }
    /** As many as this device can afford, of a number that is mostly below 1. */
    private count(mean: number): number {
        return this.ctx.amount(mean);
    }
    private locate(drill: Drill, name: "shaft" | "exhaust" | "spout"): Vector3 {
        const figure = this.ctx.models.find(drill.thing);
        if (figure?.locate(name, place)) {
            return place;
        }
        const [x, y, z] = PICTURE_PLACES[name];
        return place.set(drill.x + x, this.ctx.ground.groundY(drill.x, drill.z) + y, drill.z + z);
    }
}
