import { PACE } from "@/engine/view3d/things/proportions";
import type { BodyType } from "../../../core/BodyPool";
import type { VfxRandom } from "../../../core/VfxRandom";
import type { PieceModel } from "../../../core/pieces/LoosePiece";
import type { BlastKind, Thrown } from "../../../core/VfxSignals";
import type { MachineArt, OwnWheel } from "../../art/machineArt";
import type { Member, Piece } from "../../solid/Piece";
import { scar, type Part, type Place, type Solid } from "../../solid/Solid";
import { cutSolid, kindle, openHole, separate, shatterSolid, type Cut } from "../../solid/carve";
import { fromDirection, fromTurn, multiply, rotateBy, tilt, turnVector, yaw, type Rotation } from "../../solid/rotation";
import { createPartTest, findTrack } from "../../skin/machineSkin";
import type { SkinnedSolid } from "../../skin/SkinModel";
import { WheelKind } from "../../pieces/RollingWheels";
import { VOXEL } from "../../units";
import type { WreckTools } from "../../WreckTools";
import type { Blow } from "../blow";
import type { VehicleDeath } from "../VehicleWreck";
const TAU = Math.PI * 2;
/** Voxels between the side of the hull and the inner edge of its track. */
const TRACK_WIDTH = 0.2;
/** Share of the height of a hull that its tracks take. */
const TRACK_HEIGHT = 0.62;
const JETS_PER_SECOND = 30;
/** Stronger explosions are drawn in coarse pixels, so large things burst in several places instead. */
const MAX_BOOM = 1.5;
/** Seconds that what is left of a machine lies there. As a model it gathers snow and rust, and vehicles can push it aside. */
const HULL_SECONDS = 26;
const SKIN_HULL_SECONDS = 135;
/** The burnt hull of a model brings its own black, more soot would hide what is left of it. What sits on it still wears its paint. */
const WRECK_SOOT = 105;
const SEARED = 0.45;
/** Whoever waits for a hull to come to rest looks again after this time, and not for ever. */
const LOOK_SECONDS = 0.12;
const MOST_LOOKS = 45;
/** Chance of each wheel to come off when they do. */
const LOOSE_WHEEL = 0.75;
/** A gun without power sinks down in this time, and it swings up and down a little when it is there. */
const DROOP_SECONDS = 0.7;
/** Time in which ore runs out of a harvester. */
const ORE_SECONDS = 2.4;
const GEM_COLORS = ["electric", "toxic"];
/** Little heaps of them in the 3D view. */
const ORE: readonly PieceModel[] = [{ model: "TIB01", size: 0.4, rust: 0 }, { model: "TIB02", size: 0.35, rust: 0 }];
const GEMS: readonly PieceModel[] = [{ model: "GEM01", size: 0.35, rust: 0 }, { model: "GEM02", size: 0.35, rust: 0 }];
export interface MachineEnd extends VehicleDeath {
    blow: Blow;
}
/** Speed and turning of something that is thrown, in world units and radians per second. */
export interface Throw {
    /** Along the ground, away from the place. */
    out?: number;
    up?: number;
    turn?: number;
}
/** A dying vehicle, still in one piece at first, and everything that can happen to it. */
export class MachineScene {
    /** The hull with everything that is still attached to it. After it broke, the largest part of it. */
    hull: Piece;
    /** What turns on the hull and can come off as a whole: its turret with its gun, or its rotors. */
    protected attached: Member[];
    protected body: Member;
    private turret?: Member;
    private gun?: Member;
    /** The turret after it has come off, for those who sat in it. */
    thrown?: Thrown;
    /** How far the turret is turned on the hull and the gun has sunk, in degrees. */
    private turned: number;
    private sag = 0;
    /** Where the centre of the hull is, in the space of the art. */
    protected origin: Place;
    /** Parts of its model that it has lost. */
    private readonly lost = new Set<number>();
    /** Is it still in one piece, and was it not swapped for its burnt remains? */
    private isWhole = true;
    /** Soot that a fire can still add, 0 to 255. */
    private mostSoot = 255;
    /** Its place on the ground. */
    readonly ground: Place;
    constructor(readonly tools: WreckTools, readonly art: MachineArt, readonly row: number, readonly end: MachineEnd, hull: Piece) {
        this.hull = hull;
        [this.body, ...this.attached] = hull.members;
        this.turret = art.turret && this.attached[0];
        this.gun = this.turret && art.gun && this.attached[1];
        this.turned = getTurretTurn(end);
        this.origin = art.hull.center;
        this.ground = { x: end.x, y: end.y, z: end.z };
    }
    /** Builds the vehicle out of its solids exactly where the match showed it. Undefined if there is no room for it. */
    static create(tools: WreckTools, art: MachineArt, row: number, end: MachineEnd): MachineScene | undefined {
        const hull = buildHull(tools, art, row, end), scene = hull && new MachineScene(tools, art, row, end, hull), { lost = [] } = end.look?.wounds ?? {};
        if (lost.length) {
            // What was shot off before does not come back.
            scene?.strip(lost);
        }
        return scene;
    }
    /** 1 = a tank. */
    get size(): number {
        return this.end.size;
    }
    /** Whether a track can come off. The skirts of hovering things look the same from below. */
    get hasTracks(): boolean {
        return this.art.hasTracks && this.end.undercarriage === "tracks";
    }
    /** False when the hull sank or had to make room, then nothing more may happen to it. */
    get isThere(): boolean {
        return !this.hull.isGone;
    }
    after(seconds: number, run: () => void): void {
        this.tools.schedule.after(seconds, () => this.isThere && run());
    }
    during(seconds: number, perSecond: number, run: (progress: number) => void): void {
        this.tools.schedule.during(seconds, this.tools.ctx.amount(100) ? perSecond : perSecond / 2, (progress) => {
            if (this.isThere) {
                run(progress);
            }
        });
    }
    /** Whatever moves does so in every frame. */
    along(seconds: number, run: (progress: number, dt: number) => void): void {
        this.tools.schedule.along(seconds, (progress, dt) => {
            if (this.isThere) {
                run(progress, dt);
            }
        });
    }
    /** Place on the hull: shares of its half length, half width and height, 0 0 1 is the middle of the roof. */
    locate(front: number, left: number, up: number): Place {
        const { min, max, hull } = this.art;
        return this.hull.locate((min[0] + max[0]) / 2 + (front * (max[0] - min[0])) / 2 - hull.center.x,
            (min[1] + max[1]) / 2 + (left * (max[1] - min[1])) / 2 - hull.center.y, min[2] + up * (max[2] - min[2]) - hull.center.z);
    }
    boom(power: number, { x, y, z }: Place, kind: BlastKind = "shell"): void {
        // The first explosion of a thing full of explosives comes from its own weapon.
        if (!this.end.hasBlast && !this.hull.age) {
            return;
        }
        const { schedule, ctx: { random, signals } } = this.tools;
        this.hull.cover?.shake(Math.min(0.95, power));
        const count = Math.ceil(power / MAX_BOOM);
        const front = this.turnIntoWorld(1, 0, 0);
        signals.blast.emit({ x, y, z, power: power / count, kind });
        for (let n = 1; n < count; n++) {
            const away = random.spread(0.6) * this.hull.body.radius;
            schedule.after(n * random.range(0.05, 0.11), () => signals.blast.emit({ x: x + front.x * away, y: y + front.y * away, z: z + front.z * away, power: power / count, kind }));
        }
    }
    /** Fire that shoots out of an opening. */
    jet(front: number, left: number, up: number, seconds: number, strength: number): void {
        const { ctx, debris } = this.tools;
        const { particles, kit, random } = ctx;
        this.during(seconds, JETS_PER_SECOND * strength, (progress) => {
            const { x, y, z } = this.locate(front, left, up);
            const power = strength * (0.55 + 0.45 * Math.sin(progress * Math.PI));
            const spread = 60;
            particles.spawn(random.chance(0.7) ? kit.flame : debris.fireTrail, x, y, z, random.spread(spread), random.range(380, 820) * power, random.spread(spread), 1, -1,
                random.range(0.22, 0.5));
            if (random.chance(0.25)) {
                particles.spawn(kit.spark, x, y, z, random.spread(260), random.range(500, 900) * power, random.spread(260));
            }
            if (random.chance(0.16)) {
                particles.spawn(kit.blackSmoke, x, y + 90 * power, z, random.spread(40), 260, random.spread(40));
            }
            if (random.chance(0.12)) {
                kit.flash(x, y, z, 220 * strength, "fire", 0.12, 0.75);
            }
        });
    }
    /** Shakes the hull a little without moving it. */
    shiver(seconds: number, pixels = 1): void {
        const { random } = this.tools.ctx;
        this.during(seconds, 24, () => {
            this.hull.shiftX = random.int(-1, 1) * pixels * VOXEL;
            this.hull.shiftY = random.int(0, 1) * pixels * VOXEL;
        });
        this.after(seconds + 0.05, () => this.hull.shiftX = this.hull.shiftY = 0);
    }
    /** Lets the paint burn off within some seconds. */
    char(seconds: number, limit = 235): void {
        const most = Math.min(limit, this.mostSoot);
        this.hull.sootLimit = most;
        this.hull.sooting = Math.max(0, most - this.hull.wear.soot) / seconds;
    }
    /** Lets it glow from inside, 1 = red to white. */
    heatUp(share: number, level: number, cooling = 0.8): void {
        kindle(this.body.solid, share);
        this.hull.wear.heat = level * 255;
        this.hull.cooling = cooling;
        this.hull.isStale = true;
    }
    /** Flames all over the hull that move with it. `from` and `to` are shares of its half length. */
    burnAlong(seconds: number, strength: number, from = -1, to = 1): void {
        const { ctx: { particles, kit, random } } = this.tools;
        this.during(seconds, 22 * strength * this.size, () => {
            const { x, y, z } = this.locate(random.range(from, to), random.spread(0.8), random.range(0.5, 1));
            particles.spawn(random.chance(0.72) ? kit.flame : kit.blackSmoke, x, y + 6, z, random.spread(20), 70, random.spread(20), 1, -1, random.range(0.35, 0.8));
        });
    }
    /** What is left burns down where it comes to rest. */
    settle(seconds: number, size = 1): void {
        const { hull } = this;
        if (hull.isHeld) {
            hull.release();
        }
        hull.burn = Math.max(hull.burn, LOOK_SECONDS * MOST_LOOKS);
        let looks = 0;
        const light = () => {
            if (!this.hull.body.isAsleep && looks++ < MOST_LOOKS) {
                this.after(LOOK_SECONDS, light);
                return;
            }
            const { x, z } = this.hull.body;
            this.hull.burn = 0;
            this.tools.fires.add({ x, y: this.locate(0, 0, 0.5).y, z, size: (0.35 + 0.5 * this.size) * size, seconds, isOily: true });
        };
        light();
    }
    /**
     * Puts the burnt hull of its model in the place of what still looks new. Best done in the flash of an explosion.
     * Those that have none only turn black.
     */
    burnOut(): void {
        const { art: { wreck }, body, hull, origin, lost } = this;
        if (!wreck || !this.isWhole || !this.isThere) {
            return;
        }
        const solid = wreck.solid as SkinnedSolid, isLost = createPartTest(solid, lost);
        const rest = lost.size ? separate(solid, (voxel) => !isLost(voxel))[0] : { solid: solid.clone(), center: { x: 0, y: 0, z: 0 } };
        if (rest) {
            if (rest.solid.skin) {
                rest.solid.skin.scars = body.solid.skin?.scars;
            }
            this.isWhole = false;
            const { center } = wreck;
            Object.assign(body, {
                solid: rest.solid, x: center.x + rest.center.x - origin.x, y: center.y + rest.center.y - origin.y, z: center.z + rest.center.z - origin.z,
            });
            hull.rearrange();
            this.mostSoot = WRECK_SOOT;
            hull.wear.soot = Math.min(WRECK_SOOT, hull.wear.soot);
            hull.sootLimit = Math.min(WRECK_SOOT, hull.sootLimit);
            this.attached.forEach((member) => member.soot = SEARED);
        }
    }
    /** Blows the turret off if there is one. The hull keeps a glowing hole. */
    tossTurret({ out = 120, up = 900, turn = 9 }: Throw): Piece | undefined {
        const { turret, body, tools: { solids, ctx: { random } } } = this;
        if (!turret || !this.isThere) {
            return undefined;
        }
        const radius = Math.min(turret.solid.half[1] * 0.75, this.art.hull.solid.half[1] * 0.6);
        openHole(body.solid, turret.x - body.x, turret.y - body.y, radius, 0);
        this.hull.wear.heat = 255;
        this.hull.cooling = 0.72;
        const options = this.takeOff(turret);
        const angle = random.next() * TAU;
        const axis = random.next() * TAU;
        solids.palette.share(this.row);
        solids.makeRoom(1);
        const piece = solids.add({
            ...options, row: this.row, y: options.y + 8, vx: (options.vx ?? 0) + Math.cos(angle) * out * PACE, vy: up * PACE,
            vz: (options.vz ?? 0) + Math.sin(angle) * out * PACE,
            wx: Math.cos(axis) * turn * PACE, wy: random.spread(4) * PACE, wz: Math.sin(axis) * turn * PACE, burn: random.range(4, 9), soot: 0.55, bounce: 0.3,
            keep: getKeep(options.members[0], random),
        });
        this.thrown = piece && watch(piece);
        return piece;
    }
    /** What is needed to make a piece of its own from something that is attached to the hull, together with others. The gun goes with its turret. */
    protected takeOff(member: Member, others: readonly Member[] = []): ReturnType<Piece["detach"]> {
        const { gun } = this;
        const followers = member === this.turret && gun ? [gun, ...others] : others;
        this.attached = this.attached.filter((other) => other !== member && !followers.includes(other));
        if (member === this.turret) {
            this.turret = this.gun = undefined;
        }
        return this.hull.detach(member, followers);
    }
    /** Lets the barrel sink. */
    droop(degrees: number): void {
        const from = this.sag;
        this.along(DROOP_SECONDS, (progress) => {
            this.sag = from + degrees * progress * progress;
            this.aim();
        });
        this.after(DROOP_SECONDS, () => {
            this.sag = from + degrees;
            this.aim();
        });
    }
    /** Turns the turret on the hull. */
    turnTurret(degrees: number): void {
        this.turned += degrees;
        this.aim();
    }
    /** Puts the turret and its gun where they belong on the hull. */
    private aim(): void {
        const { turret, gun, art, turned, sag, origin, hull } = this;
        if (turret) {
            placeTurret(art, getPivot(art, this.end), turned, sag, origin, turret, gun);
            hull.isStale = true;
        }
    }
    /**
     * Breaks the hull along a plane. The turret stays with the part it stands on.
     * @param push Speed at which the two parts leave each other
     */
    split(cut: Cut, push: Throw): Piece[] {
        return this.replaceHull(cutSolid(this.body.solid, cut, this.tools.ctx.random).filter((part) => !!part), (part) => {
            const side = part.center.x * cut.x + part.center.y * cut.y + part.center.z * cut.z > cut.distance ? 1 : -1;
            return { x: cut.x * side, y: cut.y * side, z: cut.z * side };
        }, push);
    }
    /** Breaks the hull into chunks that fly apart. */
    shatter(pieces: number, push: Throw, glow = 120): Piece[] {
        return this.replaceHull(shatterSolid(this.body.solid, pieces, this.tools.ctx.random, glow), ({ center: { x, y, z } }) => {
            const length = Math.hypot(x, y, z) || 1;
            return { x: x / length, y: y / length, z: Math.max(0.1, z / length) };
        }, push);
    }
    /** Takes a track off one side, 1 = left, -1 = right. It unrolls beside the vehicle. */
    loseTrack(side: number): void {
        if (this.body.solid.skin) {
            this.throwTrack(side);
            return;
        }
        const { tools: { ribbons, wheels, ctx: { random } }, art: { min, max, hull }, body } = this;
        const inner = (max[1] - min[1]) * (0.5 - TRACK_WIDTH);
        const middle = (min[1] + max[1]) / 2 - hull.center.y;
        const top = min[2] + (max[2] - min[2]) * TRACK_HEIGHT - hull.center.z;
        const outward = this.turnIntoWorld(0, side, 0);
        const path = [[0.95, 0.55], [0.4, 0.62], [-0.4, 0.62], [-0.95, 0.5], [-1, 0.2], [-0.5, 0.02], [0.4, 0.02], [0.95, 0.12]]
            .map(([front, up]) => this.locate(front, side * 1.08, up));
        const speed = PACE * random.range(230, 380);
        const { vx = 0, vz = 0 } = this.end;
        ribbons.throwOff({ path, vx: vx * 0.6 + outward.x * speed, vy: PACE * random.range(120, 300), vz: vz * 0.6 + outward.z * speed });
        // The lower part moves inwards and becomes the row of wheels behind the track.
        darkenSide(body.solid, side, middle + side * inner, top, random.next() * 6);
        this.hull.isStale = true;
        for (let n = random.int(1, 3); n > 0; n--) {
            const { x, y, z } = this.locate(random.spread(0.9), side * 1.1, 0.3);
            const kick = PACE * random.range(160, 420);
            wheels.add(WheelKind.Road, x, y, z, vx + outward.x * kick + random.spread(120 * PACE), PACE * random.range(160, 420), vz + outward.z * kick + random.spread(120 * PACE), this.worn);
        }
    }
    /** The track of a model breaks in a few places, some of the wheels behind it come off as well. */
    private throwTrack(side: number): void {
        const { body: { solid }, hull, row, art, tools: { solids, ctx: { random } } } = this;
        if (!this.isWhole) {
            return;
        }
        const own = art.wheels?.filter((wheel) => wheel.side === side) ?? [];
        this.throwOwnWheels(own.length ? [random.pick(own)] : [], PACE * random.range(160, 420));
        const track = this.strip(findTrack(solid as SkinnedSolid, side));
        if (!track) {
            return;
        }
        const parts = shatterSolid(track.solid, random.int(2, 4), random, 0);
        const outward = this.turnIntoWorld(0, side, 0), over = this.turnIntoWorld(-side, 0, 0), { vx, vz, rotation } = hull.body;
        solids.makeRoom(parts.length);
        for (const { solid: piece, center: { x, y, z } } of parts) {
            const speed = PACE * random.range(150, 330), turn = random.range(1, 3.4);
            solids.palette.share(row);
            solids.add({
                members: [{ solid: piece, x: 0, y: 0, z: 0 }], row, rotation: rotation.slice(), ...hull.locate(track.center.x + x, track.center.y + y, track.center.z + z),
                vx: vx * 0.6 + outward.x * speed, vy: PACE * random.range(60, 300), vz: vz * 0.6 + outward.z * speed,
                wx: over.x * turn, wy: random.spread(1.2), wz: over.z * turn, soot: 0.1, rust: hull.rust, mud: hull.mud, cover: hull.cover, bounce: 0.1, friction: 0.8,
                keep: getKeep({ solid: piece }, random),
            });
        }
    }
    /** What is on it now: parts that come off take it along. */
    private get worn(): Pick<Piece, "mud" | "cover"> {
        const { mud, cover } = this.hull;
        return { mud, cover };
    }
    /** Takes parts of its model off the hull. Their place is that in the hull, undefined if there is nothing left of either. */
    private strip(numbers: readonly number[]): Part | undefined {
        const { body, body: { solid, x, y, z }, hull, lost } = this;
        const [taken, rest] = separate(solid, createPartTest(solid as SkinnedSolid, new Set(numbers)));
        if (!taken || !rest) {
            return undefined;
        }
        numbers.forEach((number) => lost.add(number));
        Object.assign(body, { solid: rest.solid, x: x + rest.center.x, y: y + rest.center.y, z: z + rest.center.z });
        hull.rearrange();
        return { solid: taken.solid, center: { x: x + taken.center.x, y: y + taken.center.y, z: z + taken.center.z } };
    }
    private throwOwnWheels(wheels: readonly OwnWheel[], speed: number): void {
        const { origin, hull, hull: { body: { vx, vz } }, tools: { wheels: rolling, ctx: { random } } } = this;
        if (!this.isWhole || !wheels.length || !this.strip(wheels.map(({ number }) => number))) {
            return;
        }
        for (const { place, side, model, scale } of wheels) {
            const { x, y, z } = hull.locate(place.x - origin.x, place.y - origin.y, place.z - origin.z);
            const outward = this.turnIntoWorld(random.spread(0.9), side, 0), kick = speed * random.range(0.6, 1.2);
            rolling.add(this.hasTracks ? WheelKind.Road : WheelKind.Tyre, x + outward.x * 12, y, z + outward.z * 12,
                vx + outward.x * kick, PACE * random.range(120, 420), vz + outward.z * kick, { model, size: scale, rust: hull.rust * 2, soot: 0.3, ...this.worn });
        }
    }
    /** All wheels leave to their sides. */
    loseWheels(speed: number): void {
        const { tools: { wheels, ctx: { random } }, art: { axles, min, max, wheels: own } } = this;
        if (own?.length) {
            const loose = own.filter(() => random.chance(LOOSE_WHEEL));
            this.throwOwnWheels(loose.length ? loose : [random.pick(own)], PACE * speed);
            return;
        }
        const places = axles.length ? axles.map((axle) => ((axle - min[0]) / (max[0] - min[0])) * 2 - 1) : [-0.6, 0.6];
        for (const front of places.slice(0, 4)) {
            for (const side of [-1, 1]) {
                const { x, y, z } = this.locate(front, side * 1.1, 0.2);
                const outward = this.turnIntoWorld(random.spread(0.9), side, 0);
                const kick = PACE * speed * random.range(0.6, 1.2);
                wheels.add(WheelKind.Tyre, x, y, z, (this.end.vx ?? 0) + outward.x * kick, PACE * random.range(140, 480), (this.end.vz ?? 0) + outward.z * kick, this.worn);
            }
        }
    }
    /**
     * Loses its load on its way.
     * @param ore Share of what it can carry
     * @param gems Which part of it is gems
     */
    spillOre(ore: number, gems: number): void {
        const { ctx: { amount, kit, random, ground, decals, palette }, effects, machine } = this.tools;
        if (ore < 0.05) {
            return;
        }
        this.during(ORE_SECONDS, (2 + 6 * ore) / ORE_SECONDS, (progress) => {
            const { x, y, z } = this.locate(random.spread(0.9), random.spread(1.3), 0.8);
            const heapX = x + random.spread(60);
            const heapZ = z + random.spread(60);
            const isGem = random.chance(gems);
            const sprite = isGem ? machine.gems : machine.ore;
            kit.burst(effects.ore, amount((4 + 8 * ore) * (1.4 - progress)), x, y, z, 260, 520, 1, isGem ? palette.row(random.pick(GEM_COLORS)) : -1);
            if (!ground.isWater(heapX, heapZ)) {
                decals.add({
                    sprite, image: random.int(0, sprite.variants - 1), palette: palette.row("master"), x: heapX,
                    y: ground.groundY(heapX, heapZ), z: heapZ, seconds: random.range(35, 60), models: isGem ? GEMS : ORE,
                });
            }
        });
    }
    /** Throws small parts out of a place, some of them burning. */
    fling(count: number, place: Place, reach: number, rise: number): void {
        const { ctx: { random, bodies, amount }, debris, art } = this.tools;
        const { links, metal, burningMetal } = debris;
        const paint = art.getPaintRow(this.end.color);
        for (let n = amount(count); n > 0; n--) {
            const type: BodyType = this.hasTracks && random.chance(0.16) ? links : random.pick(random.chance(0.35) ? burningMetal : metal);
            const angle = random.next() * TAU;
            const speed = PACE * reach * random.range(0.35, 1);
            bodies.spawn(type, place.x, place.y, place.z, Math.cos(angle) * speed, PACE * rise * random.range(0.55, 1), Math.sin(angle) * speed, -1, paint);
        }
    }
    /** Sparks that jump off the hull somewhere. */
    sparks(count: number, place: Place, speed = 420, row = -1): void {
        const { kit, amount } = this.tools.ctx;
        kit.burst(kit.spark, amount(count), place.x, place.y, place.z, speed, speed * 1.1, 1, row);
    }
    /** A discharge that crawls over the hull. */
    arc(): void {
        const { ctx: { particles, kit, random, palette }, effects } = this.tools;
        const { x, y, z } = this.locate(random.spread(1), random.spread(1), random.range(0.2, 1.1));
        particles.spawn(effects.arc, x, y, z);
        if (random.chance(0.3)) {
            kit.flash(x, y, z, 190, "electric", 0.09, 0.7);
            kit.burst(kit.spark, 2, x, y, z, 260, 300, 1, palette.row("electric"));
        }
    }
    /** Molten metal that runs out of a place on the hull. */
    drip(front: number, left: number, up: number): void {
        const { ctx: { particles, random }, effects } = this.tools;
        const { x, y, z } = this.locate(front, left, up);
        particles.spawn(effects.molten, x, y, z, random.spread(50), random.range(0, 90), random.spread(50));
    }
    /** Shells that the fire reaches one by one. */
    popShells(seconds: number, perSecond: number): void {
        const { ctx: { random, signals, kit } } = this.tools;
        this.during(seconds, perSecond, () => {
            if (random.chance(0.6)) {
                const { x, y, z } = this.locate(random.spread(0.6), random.spread(0.6), 0.9);
                signals.blast.emit({ x, y, z, power: random.range(0.12, 0.2), kind: "shell" });
                kit.burst(kit.spark, 5, x, y, z, 520, 760);
            }
        });
    }
    /** People who get out at the last moment, burning. */
    bailOut(chance: number, isBurning = true): void {
        const { crew, ctx: { random, models } } = this.tools;
        // In the 3D view those who really sat in it get out, see `gore/crew/ends`.
        for (let n = 0; n < 2 && !models.isShown; n++) {
            if (isBurning && random.chance(chance / (n + 1))) {
                this.after(0.25 + n * 0.35 + random.next() * 0.3, () => {
                    const angle = random.next() * TAU;
                    const { x, z } = this.locate(0, 0, 1);
                    crew.bailOut(x + Math.cos(angle) * 90, z + Math.sin(angle) * 90, angle, this.end.color?.asHex());
                });
            }
        }
    }
    /** Direction of the hull in the world, from its own space. */
    turnIntoWorld(front: number, left: number, up: number): Place {
        return turnVector(this.hull.body.rotation, front, left, up);
    }
    /** Turns a direction of the map into the space of the hull. */
    turnIntoHull(x: number, z: number): Place {
        const r = this.hull.body.rotation;
        return { x: r[0] * x + r[6] * z, y: r[1] * x + r[7] * z, z: r[2] * x + r[8] * z };
    }
    /**
     * Puts pieces in the place of the hull. The first of them stands for the hull from now on.
     * @param broken With their places in the solid
     */
    private replaceHull(broken: readonly Part[], getDirection: (part: Part) => Place, { out = 0, up = 0, turn = 0 }: Throw): Piece[] {
        const { hull, body, tools: { solids, ctx: { random } }, attached } = this;
        if (!this.isThere || broken.length < 2) {
            return [];
        }
        const parts = broken.map(({ solid, center: { x, y, z } }): Part => ({ solid, center: { x: x + body.x, y: y + body.y, z: z + body.z } }));
        const { rotation, vx, vy, vz } = hull.body;
        const owners = attached.map((member) => findNearest(parts, member));
        const pieces = solids.divide(hull, parts, (part) => {
            const direction = getDirection(part);
            const world = turnVector(rotation, direction.x, direction.y, direction.z);
            const speed = PACE * out * random.range(0.6, 1.2);
            const members: Member[] = [{ solid: part.solid, x: 0, y: 0, z: 0 }];
            for (const member of attached.filter((_, i) => owners[i] === part)) {
                members.push({ ...member, x: member.x - part.center.x, y: member.y - part.center.y, z: member.z - part.center.z });
            }
            return {
                members, vx: vx + world.x * speed, vy: vy + Math.max(0, world.y) * speed * 0.5 + PACE * up * random.range(0.6, 1.1), vz: vz + world.z * speed,
                wx: random.spread(PACE * turn), wy: random.spread(PACE * turn * 0.5), wz: random.spread(PACE * turn), heat: 1, isHeld: false,
                burn: random.chance(0.5) ? random.range(2, 6) : 0, keep: hull.keep + random.range(-6, 4),
            };
        });
        if (pieces.length) {
            pieces.forEach((piece) => Object.assign(piece, { cooling: 0.55, sooting: 40, sootLimit: this.mostSoot }));
            const largest = pieces.reduce((best, piece) => piece.voxels > best.voxels ? piece : best);
            this.adopt(pieces.find((piece) => piece.members[0].solid === owners[0]?.solid) ?? largest, parts);
        }
        return pieces;
    }
    private adopt(piece: Piece, parts: readonly Part[]): void {
        const { turret, gun, origin } = this;
        this.isWhole = false;
        this.hull = piece;
        [this.body, ...this.attached] = piece.members;
        // They are where they were, but fastened to a smaller piece.
        const find = (member?: Member) => member && this.attached.find(({ solid }) => solid === member.solid);
        this.turret = find(turret);
        this.gun = this.turret && find(gun);
        const { center: { x, y, z } } = parts.find(({ solid }) => solid === this.body.solid)!;
        this.origin = { x: origin.x + x, y: origin.y + y, z: origin.z + z };
    }
}
/** As it was seen last, or upright on the ground, that is along its normal. */
function findTurn({ ctx: { ground } }: WreckTools, { x, z, direction, look }: MachineEnd): Rotation {
    if (look?.figure) {
        return fromTurn(look.figure.turn);
    }
    const rotation = fromDirection(direction);
    const slope = { x: 0, y: 0 };
    ground.slope(x, z, slope);
    const steep = Math.hypot(slope.x, slope.y);
    if (steep > 0.02) {
        const angle = Math.atan(steep);
        rotateBy(rotation, (-slope.y / steep) * angle, 0, (slope.x / steep) * angle);
    }
    return rotation;
}
/** Degrees that the turret is turned on its hull. */
function getTurretTurn({ turretDirection, direction }: MachineEnd): number {
    return (turretDirection ?? direction) - direction;
}
/** Around which it turns. */
function getPivot({ pivot }: MachineArt, { look }: MachineEnd): Readonly<Place> {
    return pivot ?? { x: (look?.turretOffset ?? 0) / VOXEL, y: 0, z: 0 };
}
/**
 * @param degrees How far it is turned on the hull
 * @param sag Degrees that its gun has sunk. Without a gun that can move the whole turret sinks to its front
 * @param origin Centre of the hull in the space of the art
 */
function placeTurret(art: MachineArt, pivot: Readonly<Place>, degrees: number, sag: number, origin: Place, turret: Member, gun?: Member): void {
    const turn = yaw(degrees), nod = tilt(sag, 0);
    const put = (member: Member, { x, y, z }: Place, rotation: Rotation) => {
        const place = turnVector(turn, x - pivot.x, y - pivot.y, z - pivot.z);
        Object.assign(member, { x: place.x + pivot.x - origin.x, y: place.y + pivot.y - origin.y, z: place.z + pivot.z - origin.z, turn: rotation });
    };
    put(turret, art.turret!.center, gun || !sag ? turn : multiply(turn, nod));
    if (gun) {
        const { part: { center }, hinge } = art.gun!;
        const { x, y, z } = turnVector(nod, center.x - hinge.x, center.y - hinge.y, center.z - hinge.z);
        put(gun, { x: x + hinge.x, y: y + hinge.y, z: z + hinge.z }, multiply(turn, nod));
    }
}
/** The whole machine in one piece that nothing moves yet, at the place where the match has it. */
export function buildHull(tools: WreckTools, art: MachineArt, row: number, end: MachineEnd, rotation = findTurn(tools, end)): Piece | undefined {
    const { solids, ctx: { random } } = tools;
    const { hull: { solid, center }, turret, gun, rotors, legs } = art;
    const figure = end.look?.figure;
    const scars = end.look?.wounds?.marks, keep = (part: Solid) => scars?.length ? scar(part, scars) : part;
    const members: Member[] = [{ solid: scar(solid, scars), x: 0, y: 0, z: 0 }];
    if (turret) {
        const own: Member = { solid: keep(turret.solid), x: 0, y: 0, z: 0 }, barrel: Member | undefined = gun && { solid: keep(gun.part.solid), x: 0, y: 0, z: 0 };
        placeTurret(art, getPivot(art, end), getTurretTurn(end), 0, center, own, barrel);
        members.push(own, ...(barrel ? [barrel] : []));
    }
    for (const part of [...rotors.flatMap(({ part, blades }) => blades ? [part, blades.part] : [part]), ...legs.map((leg) => leg.part)]) {
        members.push({ solid: part.solid, x: part.center.x - center.x, y: part.center.y - center.y, z: part.center.z - center.z });
    }
    const place = turnVector(rotation, center.x, center.y, center.z);
    return solids.add({
        members, row, rotation, x: end.x + place.x * VOXEL, y: end.y + place.y * VOXEL, z: end.z + place.z * VOXEL,
        vx: end.vx, vz: end.vz, isHeld: true, soot: figure?.soot ?? 0.12, rust: figure?.rust, mud: figure?.mud, cover: figure, keep: getKeep(members[0], random),
    });
}
function watch(piece: Piece): Thrown {
    return {
        get isGone() {
            return piece.isGone;
        },
        get isResting() {
            return piece.isLanded && piece.body.isAsleep;
        },
        locate: (up) => piece.locate(0, 0, up * piece.members[0].solid.half[2]),
    };
}
function getKeep({ solid }: Pick<Member, "solid">, random: VfxRandom): number {
    return (solid.skin ? SKIN_HULL_SECONDS : HULL_SECONDS) + random.range(-4, 12);
}
function findNearest<T extends { center: Place }>(parts: readonly T[], { x, y, z }: Place): T {
    const measure = ({ center }: T) => Math.hypot(center.x - x, center.y - y, center.z - z);
    return parts.reduce((best, part) => measure(part) < measure(best) ? part : best);
}
/** Without its track the side shows dark wheels. */
function darkenSide(solid: Solid, side: number, inner: number, top: number, phase: number): void {
    const { places, paints, count } = solid;
    for (let i = 0; i < count; i++) {
        const x = places[i * 3];
        const z = places[i * 3 + 2];
        if ((places[i * 3 + 1] - inner) * side > 0 && z < top) {
            const wheel = Math.abs((((x + 200 + phase) % 7) + 7) % 7 - 3.5);
            paints[i] = wheel < 1 ? 10 : wheel < 2.4 ? 9 : 8;
        }
    }
}
