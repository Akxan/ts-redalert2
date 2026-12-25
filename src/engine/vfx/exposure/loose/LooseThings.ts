import * as THREE from "three";
import { EffectsQuality, type QualityTier } from "@/performance/quality/VisualQuality";
import { PACE } from "@/engine/view3d/things/proportions";
import type { Flow } from "../../air/AirField";
import { feelAir, feelPressure } from "../../air/feelAir";
import type { BodyImpact, BodyType, Heavy, SolidPlace, SolidSize } from "../../core/BodyPool";
import type { Launch } from "../../core/DecalPool";
import { Surface } from "../../core/GroundModel";
import { Footing } from "../../core/pieces/Footing";
import type { LoosePiece } from "../../core/pieces/LoosePiece";
import { Fluid } from "../../core/Terrain";
import type { VfxContext, VfxWorld } from "../../core/VfxContext";
import { landAir } from "../../terrain/paint/LandAir";
import { Drifter, Plane } from "./Drifter";
import { Obstacles } from "./Obstacles";
/** Things that move at once. */
const MOST: Record<QualityTier, number> = {
    [EffectsQuality.Minimal]: 6, [EffectsQuality.Low]: 12, [EffectsQuality.Medium]: 24, [EffectsQuality.High]: 40, [EffectsQuality.Ultra]: 64,
};
/** Frames in which everything that lies is asked once whether the wind can move it. What the front of an explosion passes is asked at once. */
const ROUNDS = 16;
/** Speed of the eddies that go up and down, compared with the wind. */
const EDDY = [0.17, 0.1] as const;
/** A gust is stronger than the wind by this share, and slower air than this does not even move paper. World units per second. */
const GUST = 1.22;
const FAINT = 150;
/** It lies still when it has not moved for so many seconds, and nothing moves on for longer than this. */
const CALM = 0.45;
const LONGEST = 45;
/** Whatever only trembles comes to rest as well: seconds in which it has not got away from its place, how far in shares of its radius, and speed. */
const TIRED = 1.3;
const NEAR = 0.3;
const TREMBLING = 60;
/** Only so much stronger a wind moves something again that has come to rest against an obstacle. */
const STRONGER = 1.12;
/** World units around the view in which things still move. */
const MARGIN = 220;
/** Hits slower than this, in the measure of `BodyImpact`, make no noise, and the seconds between two of them. */
const QUIET = 50;
const NOISE_SECONDS = 0.14;
/** Seconds without a hit after which the next one counts as the first again. */
const FORGOTTEN = 1.4;
/** World units of way between two traces in snow, mud and grass, and snow and mud from which on there are any. */
const TRACE = 17;
const SOFT = 0.22;
/** How much blood a piece of flesh can still leave behind, and how much of it on each part of the way. 1 = what a dead soldier loses. */
const BLOOD = 0.1;
const SMEAR = 0.012;
/** Speed of something that wakes what lies in its way, seconds between two looks, and world units around it. */
const WAKING = 55;
const LOOK_SECONDS = 0.09;
const LOOK = 24;
/** What would get less speed than this from a hit stays where it is: a scrap of cloth does not move a block of concrete. */
const STIRRED = 22;
/** Two things that meet more slowly than this lie against each other, and that keeps neither of them awake. */
const TOUCHING = 32;
/** Water that carries nothing yet, and share of its speed that a thing loses in it per second. */
const SHALLOW = 3;
const WATER_DRAG = 3.4;
/** Seconds between two rings on a puddle. */
const RING_SECONDS = 0.13;
/** Seconds after which snow, rain and dust are added to what moves. */
const WEATHER_SECONDS = 0.25;
const IN_WATER = { isInWater: true };
/** Slower units go around things. A soldier has the mass 1, what he kicks weighs so many kilograms per unit of it. */
const CREEP = 40;
const KILOGRAMS = 85;
/** A wall is what rises by more than this in front of a thing. */
const WALL = 18;
const TILE = 256;
const PLANES = 7;
/** How it goes on for something that moves. */
interface Journey {
    readonly thing: Drifter;
    /** Where and how it was before the last step. */
    readonly was: { readonly place: THREE.Vector3; readonly turn: THREE.Quaternion };
    image: number;
    palette: number;
    rotation: number;
    /** Seconds that it may still lie around. */
    left: number;
    age: number;
    /** Speed of the air around it. */
    wind: number;
    /** Its own place in the gusts. */
    phase: number;
    contacts: number;
    quiet: number;
    /** World units since its last trace, and blood that is left on it. */
    way: number;
    blood: number;
    look: number;
    ring: number;
    /** Where it was when it last got away from its place, and seconds since then. */
    fromX: number;
    fromZ: number;
    stays: number;
    /** The air around it when it was asked for the last time, and whether that was in the frame before. */
    airX: number;
    airY: number;
    airZ: number;
    isAsked: boolean;
    /** Below the roof of a house or in a yard. */
    isInside: boolean;
}
/**
 * Loose things that lie around, in the moving air: limbs, helmets, weapons, sheets of metal, drums, tyres, papers. As long as
 * nothing moves them they belong to `decals` and cost nothing. When the air gets hold of one it moves as its weight and its size
 * demand, hits others, walls and vehicles, and goes back as soon as it lies still. Only for models, so only in the 3D view.
 */
export class LooseThings implements Heavy {
    private readonly journeys: Journey[] = [];
    /** Weight and size of everything that the wind has touched before. */
    private readonly known = new WeakMap<LoosePiece, Journey>();
    private readonly obstacles: Obstacles;
    private readonly footing: Footing;
    private readonly planes = Array.from({ length: PLANES }, () => new Plane());
    private readonly air: Flow = { x: 0, y: 0, z: 0 };
    private readonly impact: BodyImpact = { x: 0, y: 0, z: 0, speed: 0, surface: Surface.Soil, contact: 0 };
    private frame = 0;
    private time = 0;
    private weathered = 0;
    private sources = 0;
    private version: number;
    /** Whose way is asked for right now. */
    private mover?: Drifter;
    constructor(private readonly ctx: VfxContext) {
        this.obstacles = new Obstacles(ctx);
        this.footing = new Footing(ctx.ground, ctx.terrain);
        this.version = ctx.pieces.version;
        ctx.bodies.heavies.add(this);
    }
    get count(): number {
        return this.journeys.length;
    }
    /** Is there any wind that could move something? */
    private get isWindy(): boolean {
        const { weather, wind } = this.ctx;
        return landAir.isBlowing || this.sources > 0 || !!weather.whirl || Math.hypot(wind.x, wind.z) > FAINT * 2;
    }
    connect(world: VfxWorld): void {
        this.obstacles.connect(world);
    }
    update(dt: number): void {
        const { ctx: { models, pieces, decals, air }, journeys } = this;
        if (this.version !== pieces.version) {
            // The models are gone, what stands for them now knows only the ground.
            this.version = pieces.version;
            journeys.splice(0).forEach((journey) => this.settle(journey));
        }
        if (dt <= 0 || !models.isShown) {
            return;
        }
        this.time += dt;
        this.frame++;
        this.sources = 0;
        air.forEachSource(this.countSource);
        if (this.isWindy && journeys.length < MOST[this.ctx.quality.tier]) {
            // A front stays over a thing for more than two frames.
            decals.browse(this.isWanted, this.take, this.frame & 1, 2);
        }
        if (!journeys.length) {
            return;
        }
        this.weathered += dt;
        this.obstacles.update(dt);
        for (let i = journeys.length - 1; i >= 0; i--) {
            if (!this.advance(journeys[i], dt)) {
                journeys[i] = journeys[journeys.length - 1];
                journeys.pop();
            }
        }
        this.collide();
        if (this.weathered > WEATHER_SECONDS) {
            for (const { thing: { piece, exposure } } of journeys) {
                piece.expose(this.weathered, exposure < 0.9 ? IN_WATER : undefined);
            }
            this.weathered = 0;
        }
    }
    /** @param share Of the way of the last step that they have come */
    show(share: number): void {
        for (const { was, thing: { piece, place } } of this.journeys) {
            if (share < 1) {
                spot.lerpVectors(was.place, place, share);
                piece.show(spot.x, spot.y, spot.z, turned.slerpQuaternions(was.turn, piece.tumbler.turn, share));
            }
            else {
                piece.show(place.x, place.y, place.z);
            }
        }
    }
    /** A unit comes along: boots kick things, hulls are among the obstacles. */
    meet({ x, y, z, dirX, dirZ, vx, vz }: SolidPlace, { front, rear, side, top }: SolidSize, mass: number): void {
        const speed = Math.hypot(vx, vz);
        if (speed < CREEP || side > 20) {
            return;
        }
        for (const { thing } of this.journeys) {
            const { place, velocity, radius, matter } = thing, dx = place.x - x, dz = place.z - z, along = dx * dirX + dz * dirZ, across = dz * dirX - dx * dirZ;
            if (Math.abs(place.y - y) > top || along > front + radius || along < -rear || Math.abs(across) > side + radius * 0.6) {
                continue;
            }
            const share = (mass * KILOGRAMS) / (mass * KILOGRAMS + matter.mass * 3), slack = speed * share - (velocity.x * dirX + velocity.z * dirZ);
            if (slack > 0) {
                const aside = (across < 0 ? -0.35 : 0.35) * slack;
                velocity.x += dirX * slack - dirZ * aside;
                velocity.z += dirZ * slack + dirX * aside;
                velocity.y += slack * 0.2;
                thing.calm = 0;
            }
        }
    }
    clear(): void {
        this.journeys.splice(0).forEach((journey) => this.settle(journey));
        this.obstacles.clear();
    }
    dispose(): void {
        this.ctx.bodies.heavies.delete(this);
        this.journeys.splice(0).forEach(({ thing }) => thing.piece.remove());
        this.obstacles.clear();
    }
    private readonly countSource = (): void => {
        this.sources++;
    };
    /** Would the wind move this if it lay loose? Asked for everything that lies on the ground, so the cheap questions come first. */
    private readonly isWanted = (type: BodyType, piece: LoosePiece, x: number, y: number, z: number, index: number): boolean => {
        const { ctx: { air, ground, quality, view }, air: flow } = this;
        const isTurn = (index + this.frame) % ROUNDS === 0, pressure = !air.isShaken || air.isCalm(x, z) ? 1 : feelPressure(this.ctx, x, y, z);
        if (!isTurn && pressure < 1.16) {
            return false;
        }
        if (this.journeys.length >= MOST[quality.tier] || !view.contains(x, y, z, MARGIN) || piece.buried > 0.4) {
            return false;
        }
        feelAir(this.ctx, x, y + 6, z, flow);
        const speed = Math.hypot(flow.x, flow.y, flow.z) * GUST;
        if (speed < FAINT || speed < piece.held * STRONGER || ground.roofY(x, z) > y + WALL) {
            return false;
        }
        const { normal, friction, drag } = this.footing.read(x, z, y);
        // On a slope the wind has it easier or harder, but the flat measure is close enough to wake it.
        return this.know(type, piece).thing.feel(flow, friction * this.getSlip(x, z) * normal.y, drag) * GUST * GUST * pressure > 1;
    };
    private readonly take: Launch = (type, image, palette, _x, _y, _z, rotation, piece, left = LONGEST) => {
        if (!piece) {
            return;
        }
        const journey = this.know(type, piece), { thing } = journey, { ctx: { ground, random } } = this;
        journey.image = image;
        journey.palette = palette;
        journey.rotation = rotation;
        journey.left = left;
        journey.age = journey.contacts = journey.quiet = journey.ring = 0;
        journey.look = random.next() * LOOK_SECONDS;
        journey.fromX = piece.place.x;
        journey.fromZ = piece.place.z;
        journey.stays = 0;
        journey.isAsked = false;
        journey.phase = random.next() * 40;
        journey.isInside = ground.roofY(piece.place.x, piece.place.z) > piece.place.y + WALL;
        // It rises out of the mud or the snow by itself.
        thing.place.copy(piece.place);
        journey.was.place.copy(piece.place);
        journey.was.turn.copy(piece.tumbler.turn);
        thing.velocity.set(0, 0, 0);
        thing.spin.set(0, 0, 0);
        thing.calm = thing.hit = 0;
        thing.isGrounded = true;
        this.journeys.push(journey);
    };
    /** Lies in the way of something that moves. */
    private readonly isInWay = (type: BodyType, piece?: LoosePiece): boolean => {
        const { mover } = this;
        if (this.journeys.length >= MOST[this.ctx.quality.tier] || !mover || !piece) {
            return false;
        }
        const { matter: { mass }, velocity } = mover;
        return velocity.length() * mass > STIRRED * (mass + this.know(type, piece).thing.matter.mass);
    };
    private know(type: BodyType, piece: LoosePiece): Journey {
        let journey = this.known.get(piece);
        if (!journey) {
            const thing = new Drifter(type, piece);
            this.known.set(piece, (journey = {
                thing, was: { place: new THREE.Vector3(), turn: new THREE.Quaternion() }, image: 0, palette: 0, rotation: 0, left: 0, age: 0, wind: 0, phase: 0, contacts: 0, quiet: 0, way: 0, look: 0, ring: 0, fromX: 0, fromZ: 0, stays: 0, airX: 0, airY: 0, airZ: 0, isAsked: false, isInside: false,
                blood: type.isFlesh ? BLOOD : 0,
            }));
        }
        return journey;
    }
    /** Ice and water below it make it slide. */
    private getSlip(x: number, z: number): number {
        const { terrain, weather } = this.ctx;
        return (1 - 0.82 * terrain.iceAt(x, z)) * (1 - 0.5 * weather.ice) * (1 - 0.12 * weather.wetness);
    }
    /** @returns False when it does not move any more, or somebody else has it now */
    private advance(journey: Journey, dt: number): boolean {
        const { ctx: { ground, view }, air, planes, footing } = this, { thing } = journey, { place, velocity, piece, radius } = thing;
        journey.was.place.copy(place);
        journey.was.turn.copy(piece.tumbler.turn);
        journey.age += dt;
        journey.left -= dt;
        journey.quiet += dt;
        // The air is asked for in every second frame, which nobody sees in something that lies or rolls.
        if (journey.isAsked && thing.isGrounded) {
            air.x = journey.airX;
            air.y = journey.airY;
            air.z = journey.airZ;
            journey.isAsked = false;
        }
        else {
            feelAir(this.ctx, place.x, place.y, place.z, air);
            journey.airX = air.x;
            journey.airY = air.y;
            journey.airZ = air.z;
            journey.isAsked = true;
        }
        this.addGusts(journey, air, place.y - ground.groundY(place.x, place.z));
        journey.wind = Math.hypot(air.x, air.y, air.z);
        const roof = ground.roofY(place.x, place.z);
        if (roof <= place.y + WALL) {
            journey.isInside = false;
        }
        const onRoof = !journey.isInside && roof > ground.groundY(place.x, place.z) && place.y > roof - WALL, floor = onRoof ? roof : ground.floorY(place.x, place.z, place.y);
        const { normal, surface, friction, bounce, drag } = footing.read(place.x, place.z, place.y, onRoof), high = place.y - floor;
        if (high < radius + 4 && !onRoof && ground.isAwash(place.x, place.z, floor)) {
            this.handOver(journey, floor);
            return false;
        }
        const depth = onRoof || high > radius * 2 ? 0 : ground.poolDepth(place.x, place.z, floor), lift = thing.extent(0, 1, 0);
        const covered = depth > SHALLOW ? Math.min(1, Math.max(0, (depth - high + lift) / (2 * lift))) : 0;
        if (covered > 0.5 && thing.type.floats) {
            this.handOver(journey, floor + depth);
            return false;
        }
        thing.exposure = 1 - 0.95 * covered;
        thing.pressure = this.ctx.air.isShaken ? feelPressure(this.ctx, place.x, place.y, place.z) : 1;
        if (covered) {
            this.wade(journey, dt, covered, depth);
        }
        let count = 1;
        planes[0].set(normal.x, normal.y, normal.z, place.x, floor, place.z, friction * this.getSlip(place.x, place.z), bounce, drag);
        if (!journey.isInside) {
            count = this.findWall(thing, planes, count, dt, air, onRoof);
        }
        count = this.obstacles.collect(thing, planes, count);
        const fromX = place.x, fromZ = place.z;
        thing.move(dt, air, planes, count);
        const way = Math.hypot(place.x - fromX, place.z - fromZ), hit = thing.hit / PACE;
        if (hit > QUIET && journey.quiet > NOISE_SECONDS) {
            this.report(journey, hit, surface);
        }
        if (thing.isGrounded) {
            journey.way += way;
            if (journey.way > TRACE) {
                this.leaveTrace(journey, place.x - fromX, place.z - fromZ, way, surface);
            }
        }
        journey.look -= dt;
        if (journey.look < 0 && velocity.lengthSq() > WAKING * WAKING && high < radius + LOOK) {
            journey.look = LOOK_SECONDS;
            this.mover = thing;
            this.ctx.decals.lift(place.x, place.y, place.z, radius + LOOK, this.take, this.isInWay);
        }
        const isSeen = view.contains(place.x, place.y, place.z, MARGIN * 1.5);
        if (thing.calm > CALM || (thing.isGrounded && this.trembles(journey, dt)) || (thing.isGrounded && (!isSeen || journey.age > LONGEST)) || (!isSeen && journey.age > LONGEST)) {
            // It has found something that holds it, or the wind has died down.
            piece.held = journey.wind;
            this.settle(journey);
            return false;
        }
        return true;
    }
    /** It moves without getting anywhere, as the stones of a heap do that lean on each other. */
    private trembles(journey: Journey, dt: number): boolean {
        const { thing: { place: { x, z }, velocity, radius } } = journey, near = Math.max(3, radius * NEAR);
        if ((x - journey.fromX) ** 2 + (z - journey.fromZ) ** 2 > near * near || velocity.lengthSq() > TREMBLING * TREMBLING) {
            journey.fromX = x;
            journey.fromZ = z;
            journey.stays = 0;
        }
        else {
            journey.stays += dt;
        }
        return journey.stays > TIRED;
    }
    /** Air that streams around something small never blows evenly, and over the ground it is full of eddies that go up and down. */
    private addGusts({ phase, thing: { radius } }: Journey, air: Flow, high: number): void {
        const speed = Math.hypot(air.x, air.z), pace = Math.min(16, 3 + speed / (radius * 4)), { time } = this;
        const force = 1 + 0.17 * Math.sin(time * pace + phase) + 0.12 * Math.sin(time * pace * 2.3 + phase * 3.1), turn = 0.2 * Math.sin(time * pace * 0.61 + phase * 1.7);
        const x = air.x, z = air.z;
        air.x = (x - z * turn) * force;
        air.z = (z + x * turn) * force;
        air.y = air.y * force + speed * Math.min(1, 0.35 + high / 60) * (EDDY[0] * Math.sin(time * pace * 0.43 + phase * 2.3) + EDDY[1] * Math.sin(time * pace * 1.3 + phase * 0.7));
    }
    /** Houses and cliffs in front of it. */
    private findWall(thing: Drifter, planes: readonly Plane[], count: number, dt: number, air: Flow, onRoof: boolean): number {
        const { ground } = this.ctx, { place: { x, y, z }, velocity } = thing;
        for (let axis = 0; axis < 2; axis++) {
            const isX = !axis, speed = isX ? velocity.x : velocity.z, side = (speed || (isX ? air.x : air.z)) < 0 ? -1 : 1;
            const from = isX ? x : z, to = from + side * (thing.extent(isX ? side : 0, 0, isX ? 0 : side) + Math.abs(speed) * dt + 3);
            const atX = isX ? to : x, atZ = isX ? z : to, roof = ground.roofY(atX, atZ);
            const rise = Math.max(roof, onRoof ? -Infinity : ground.floorY(atX, atZ, y)) - y;
            if (rise < WALL || (roof < y + WALL && Math.floor(from / TILE) === Math.floor(to / TILE))) {
                continue;
            }
            const edge = Math.floor(from / TILE) === Math.floor(to / TILE) ? to : (side > 0 ? Math.floor(to / TILE) : Math.floor(to / TILE) + 1) * TILE;
            planes[count++].set(isX ? -side : 0, 0, isX ? 0 : -side, isX ? edge : x, y, isX ? z : edge, 0.8, 0.8, 0);
        }
        return count;
    }
    /** What moves hits each other. */
    private collide(): void {
        const { journeys } = this;
        for (let i = 1; i < journeys.length; i++) {
            const one = journeys[i].thing, { x, y, z } = one.place;
            for (let j = 0; j < i; j++) {
                const other = journeys[j].thing, dx = other.place.x - x, dy = other.place.y - y, dz = other.place.z - z, reach = one.radius + other.radius;
                if (dx > reach || dx < -reach || dz > reach || dz < -reach || dy > reach || dy < -reach) {
                    continue;
                }
                push(one, other, dx, dy, dz);
            }
        }
    }
    private report(journey: Journey, speed: number, surface: Surface): void {
        const { impact } = this, { thing: { type, place, piece } } = journey;
        journey.contacts = journey.quiet > FORGOTTEN ? 1 : Math.min(250, journey.contacts + 1);
        journey.quiet = 0;
        piece.shake(Math.min(0.9, speed / 480));
        if (type.onImpact) {
            impact.x = place.x;
            impact.y = place.y;
            impact.z = place.z;
            impact.speed = speed;
            impact.surface = surface;
            impact.contact = journey.contacts;
            type.onImpact(impact);
        }
    }
    /** A furrow in snow and mud, and blood. */
    private leaveTrace(journey: Journey, dx: number, dz: number, way: number, surface: Surface): void {
        const { ctx: { terrain, source: { settings } } } = this, { thing, thing: { place: { x, z }, matter: { mass }, piece } } = journey;
        journey.way = 0;
        if (way < 0.01) {
            return;
        }
        const dirX = dx / way, dirZ = dz / way, mud = surface === Surface.Hard ? 0 : terrain.mudAt(x, z), soft = Math.max(mud, terrain.snowAt(x, z));
        if (soft > SOFT) {
            terrain.press(x, z, dirX, dirZ, TRACE * 0.7, Math.min(40, Math.max(2.5, thing.extent(-dirZ, 0, dirX) * 0.8)), Math.min(0.5, 0.1 + mass / 90) * soft);
        }
        if (mud > SOFT) {
            piece.mud = Math.min(0.75, piece.mud + mud * 0.03);
        }
        if (journey.blood > 0 && settings.gore.value) {
            const amount = Math.min(journey.blood, SMEAR);
            journey.blood -= amount;
            terrain.spill(Fluid.Blood, x, z, amount);
        }
    }
    /** Water holds it back, and it sends out rings. */
    private wade(journey: Journey, dt: number, covered: number, depth: number): void {
        const { thing: { velocity, spin, place, radius } } = journey, keep = Math.exp(-WATER_DRAG * covered * dt), speed = velocity.length();
        velocity.multiplyScalar(keep);
        spin.multiplyScalar(keep);
        journey.ring -= dt;
        if (journey.ring < 0 && speed > 25) {
            journey.ring = RING_SECONDS;
            this.ctx.terrain.wade(place.x, place.z, Math.min(40, radius), Math.min(depth, 0.4 + speed * 0.012));
        }
    }
    /** In deeper water it is up to the pool of bodies whether it swims or goes under. */
    private handOver({ thing: { type, piece, place, velocity }, image, palette }: Journey, level: number): void {
        const { bodies } = this.ctx;
        if (!bodies.spawn(type, place.x, Math.max(level + 1, place.y), place.z, velocity.x, Math.min(0, velocity.y), velocity.z, Math.floor(image / type.sprite.frames), palette, piece)) {
            piece.remove();
        }
    }
    private settle({ thing: { type, piece, place }, image, palette, rotation, left }: Journey): void {
        const isModel = this.version === this.ctx.pieces.version && this.ctx.models.isShown;
        if (!isModel) {
            piece.remove();
        }
        this.ctx.decals.add({
            sprite: type.sprite, image, palette, x: place.x, y: place.y, z: place.z, size: type.size, rotation, loose: type, piece: isModel ? piece : undefined,
            seconds: Math.max(9, left),
        });
    }
}
const normal = new THREE.Vector3(), spot = new THREE.Vector3(), turned = new THREE.Quaternion();
/** Two things that touch push each other away, the lighter one more. */
function push(one: Drifter, other: Drifter, dx: number, dy: number, dz: number): void {
    const far = Math.hypot(dx, dy, dz);
    if (far < 0.5) {
        return;
    }
    const nx = dx / far, ny = dy / far, nz = dz / far, reach = one.extent(nx, ny, nz), otherReach = other.extent(-nx, -ny, -nz), deep = reach + otherReach - far;
    // What is flat lets others roll over it.
    const flat = Math.min(one.extent(0, 1, 0), other.extent(0, 1, 0));
    if (deep <= 0 || (Math.abs(ny) < 0.6 && flat < 0.22 * Math.max(one.radius, other.radius))) {
        return;
    }
    const total = one.matter.mass + other.matter.mass, share = other.matter.mass / total, rest = 1 - share;
    const out = Math.min(4, deep * 0.35);
    one.place.x -= nx * out * share;
    one.place.z -= nz * out * share;
    other.place.x += nx * out * rest;
    other.place.z += nz * out * rest;
    const a = one.velocity, b = other.velocity, u = one.spin, v = other.spin;
    const ax = nx * reach, ay = ny * reach, az = nz * reach, bx = -nx * otherReach, by = -ny * otherReach, bz = -nz * otherReach;
    const towards = (a.x + u.y * az - u.z * ay - b.x - v.y * bz + v.z * by) * nx + (a.y + u.z * ax - u.x * az - b.y - v.z * bx + v.x * bz) * ny + (a.z + u.x * ay - u.y * ax - b.z - v.x * by + v.y * bx) * nz;
    if (towards <= 0) {
        return;
    }
    const bounce = 1 + (towards > 60 ? Math.min(one.matter.bounce, other.matter.bounce) : 0);
    // Masses are those of the real things. A push through the middle does not turn anything.
    const force = (bounce * towards) / (1 / one.matter.mass + 1 / other.matter.mass);
    a.addScaledVector(normal.set(nx, ny, nz), -force / one.matter.mass);
    b.addScaledVector(normal, force / other.matter.mass);
    if (towards > TOUCHING) {
        one.calm = other.calm = 0;
    }
    one.hit = Math.max(one.hit, towards * share);
    other.hit = Math.max(other.hit, towards * rest);
}
