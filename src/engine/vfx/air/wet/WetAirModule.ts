import { EffectsQuality, type QualityProfile } from "@/performance/quality/VisualQuality";
import type { VfxContext, VfxFrame, VfxModule, VfxWorld } from "../../core/VfxContext";
import { viewFrame } from "../../core/ViewFrame";
import { STORM, type Flow } from "../../terrain/paint/LandAir";
import { spatter, spatterWall } from "../../traffic/Dirt";
import { toPlace, type Place } from "../../weather/places";
import { AirKind, WHIRL_RISE, WHIRL_SPEED, WHIRL_TOP, WHIRL_WALL, type AirSource } from "../AirField";
import { FRONT_GROWTH, FRONT_LENGTH } from "../front";
import { blowWash } from "../rotor";
import { blowJet, blowTrail, blowWhirl } from "../streams";
import { blownWater } from "./BlownWater";
import { rainAir } from "./RainAir";
import { squall } from "./Squall";
import { tremors } from "./Tremors";
import { WetSpray } from "./WetSpray";
/** Air is asked for this far above the ground, in world units. */
const LOW = 10;
/** Share of a storm below which no water feels a rotor, and share of its reach in which any does. */
const FAINT = 0.05;
const WOKEN = 0.72;
/** Share of the force of an explosion that is left when the air is drawn back, and where that is behind the front, in lengths of its push. */
const PULL = -0.3;
const PULLED = 0.45;
const findPull = (front: number, pull: number) => front - (1 + PULLED * pull) * (FRONT_LENGTH + FRONT_GROWTH * front);
/** Radii of the fireball within which the ground is dry at once, and where a front begins. */
const BOILED = 1.2;
const BORN = 0.41;
/** Wetness and level of the puddles below which there is no water that anybody would see move. */
const DRY = 0.05;
/** World units per second of water in a pool below a rotor, and seconds between two pushes. */
const PRESSED = 1.4;
const PUSH_SECONDS = 0.14;
/** Seconds between two looks for what stands in flying mud, how much of it sticks each time, and at once from an explosion within so many radii of its fireball. */
const SPATTER_SECONDS = 0.4;
const SPATTERED = 0.06;
const BURST = 0.4;
const BURST_REACH = 4;
/** World units between two looks for the wall of a house. */
const WALL_STEP = 64;
/** Mud from which on it flies. */
const LOOSE = 0.35;
/** What moving air does to rain and wet ground: rotors, explosions, a tornado, gales. */
export class WetAirModule implements VfxModule {
    readonly name = "wetAir";
    private ctx!: VfxContext;
    private spray!: WetSpray;
    private readonly center: Place = { x: 0, z: 0 };
    private dt = 0;
    private clock = 0;
    private spatterClock = 0;
    private world?: VfxWorld;
    /** The place whose air is asked for. */
    private readonly probe = { x: 0, y: 0, z: 0, flow: { x: 0, y: 0, z: 0 } as Flow };
    init(ctx: VfxContext): void {
        this.ctx = ctx;
        this.spray = new WetSpray(ctx);
        tremors.listen(ctx);
        this.onQualityChange(ctx.quality);
        ctx.signals.blast.on(({ x, y, z, power, kind }) => {
            if (viewFrame.isSolid && kind !== "electric") {
                this.spray.heat(x, y, z, power);
            }
        });
    }
    connect(world: VfxWorld): void {
        this.world = world;
    }
    onQualityChange({ tier }: QualityProfile): void {
        blownWater.isSparing = tier <= EffectsQuality.Low;
    }
    update({ dt }: VfxFrame): void {
        const { ctx, spray, center } = this, { weather, view, air } = ctx, { moisture } = blownWater;
        if (dt <= 0) {
            return;
        }
        this.dt = dt;
        squall.update(dt, ctx);
        tremors.update(dt);
        rainAir.update(dt, ctx, Math.max(weather.rain, weather.hail, weather.ice > 0 ? 0.01 : 0));
        if (!viewFrame.isSolid) {
            return;
        }
        spray.begin(dt);
        toPlace(view.centerX, view.centerY, center);
        blownWater.look(center.x, center.z);
        moisture.rain = weather.rain;
        moisture.wetness = weather.wetness;
        const isWet = weather.wetness > DRY || moisture.puddles > 0;
        if (isWet) {
            const { whirl } = weather, { z: gale } = squall.uniforms.uSquall.value;
            this.clock += dt;
            this.spatterClock += dt;
            air.forEachWash(this.addRotor);
            air.forEachOf(AirKind.Jet, this.addStream);
            air.forEachOf(AirKind.Wake, this.addStream);
            air.forEachOf(AirKind.Heat, this.addFire);
            air.forEachBlast(this.sweep);
            if (whirl) {
                blownWater.wake(whirl.x, whirl.z, whirl.radius * 0.7);
                spray.whirl(dt, whirl.x, whirl.z, whirl.radius, whirl.strength);
            }
            if (gale > 0.1) {
                spray.gale(dt, gale);
            }
            this.clock %= PUSH_SECONDS;
            this.spatterClock %= SPATTER_SECONDS;
        }
        if (blownWater.stirred) {
            blownWater.update(dt, this.airAt);
        }
    }
    dispose(): void {
        this.spray.clear();
        blownWater.clear();
        rainAir.clear();
        tremors.clear();
    }
    /** Air on the ground from everything that goes on blowing. The front of an explosion sweeps the land by itself, see `sweep`. */
    private readonly airAt = (x: number, z: number, flow: Flow): void => {
        const { ctx: { air, ground, weather: { whirl } }, probe } = this, y = ground.groundY(x, z) + LOW;
        if (air.isShaken) {
            probe.x = x;
            probe.y = y;
            probe.z = z;
            probe.flow = flow;
            air.forEachWash(this.addAir);
            air.forEachOf(AirKind.Jet, this.addAir);
            air.forEachOf(AirKind.Wake, this.addAir);
        }
        else {
            air.sourcesAt(x, y, z, flow);
        }
        if (whirl) {
            const { radius, strength } = whirl;
            blowWhirl(x - whirl.x, z - whirl.z, LOW, radius * WHIRL_WALL, radius, WHIRL_SPEED * strength, WHIRL_RISE * strength, WHIRL_TOP, flow);
        }
    };
    private readonly addAir = (source: Readonly<AirSource>): void => {
        const { x, y, z, flow } = this.probe;
        if (source.kind === AirKind.Wash) {
            blowWash(source, x, y, z, this.ctx.air.time, flow);
        }
        else if (source.kind === AirKind.Jet) {
            blowJet(source, x, y, z, flow);
        }
        else {
            blowTrail(source, x, y, z, flow);
        }
    };
    /** Whatever holds itself up on air: rotors, jump jets, hovercraft, a rocket that starts. */
    private readonly addRotor = (wash: Readonly<AirSource>): void => {
        const { ctx: { terrain }, spray, dt } = this, { x, y, z, floor, radius, lagX, lagZ, reach, rush } = wash, force = Math.min(1, rush / STORM);
        spray.rotor(dt, wash);
        if (force < FAINT) {
            return;
        }
        blownWater.wake(x + lagX, z + lagZ, reach * WOKEN);
        if (this.clock >= PUSH_SECONDS && force > 0.2 && y - floor < radius * 3) {
            // The water of a crater gives way below it and swings.
            terrain.wade(x + lagX, z + lagZ, radius * 0.6, PRESSED * force);
        }
        if (this.spatterClock >= SPATTER_SECONDS) {
            this.soil(x + lagX, z + lagZ, reach * WOKEN, force, SPATTERED);
        }
    };
    private readonly addStream = (source: Readonly<AirSource>): void => {
        this.spray.stream(this.dt, source);
    };
    private readonly addFire = (fire: Readonly<AirSource>): void => {
        this.spray.fire(this.dt, fire);
    };
    /** Mud that the air throws about sticks to whoever stands there, and to the foot of walls. @param most What sticks right where it comes from */
    private soil(x: number, z: number, reach: number, force: number, most: number): void {
        const { world, ctx: { terrain, ground } } = this;
        if (!world || force < 0.2) {
            return;
        }
        for (const units of [world.scan.vehicles, world.scan.infantry]) {
            for (const unit of units) {
                const { x: atX, z: atZ } = unit.position.worldPosition, share = Math.hypot(atX - x, atZ - z) / reach;
                if (unit.isSpawned && share < 0.8 && terrain.mudAt(atX, atZ) > LOOSE) {
                    spatter(unit, most * force * (1 - share));
                }
            }
        }
        for (const house of world.scan.buildings) {
            const { x: atX, z: atZ } = house.position.worldPosition, far = Math.hypot(atX - x, atZ - z);
            for (let way = 0, mud = 0; house.isSpawned && way < Math.min(far, reach * 0.8); way += WALL_STEP) {
                const placeX = x + ((atX - x) * way) / far, placeZ = z + ((atZ - z) * way) / far;
                if (ground.hasRoof(placeX, placeZ)) {
                    if (mud > LOOSE) {
                        spatterWall(house, most * force * (1 - way / reach));
                    }
                    break;
                }
                mud = terrain.mudAt(placeX, placeZ);
            }
        }
    }
    private readonly sweep = (blast: Readonly<AirSource>): void => {
        const { spray } = this, { x, y, z, radius, front, before, strength, pull } = blast, force = strength * Math.min(1, 0.5 + radius / 180);
        if (before <= radius * BORN && y - this.ctx.ground.groundY(x, z) < radius) {
            blownWater.boil(x, z, radius * BOILED);
            this.soil(x, z, radius * BURST_REACH, force, BURST);
        }
        if (front > before) {
            // First the drops, they come from what is still there.
            spray.front(blast);
            blownWater.sweep(x, z, before, front, force, 1);
            const backTo = findPull(front, pull);
            if (backTo > 0) {
                blownWater.sweep(x, z, Math.max(0, findPull(before, pull)), backTo, force * 0.5, PULL);
            }
        }
    };
}
