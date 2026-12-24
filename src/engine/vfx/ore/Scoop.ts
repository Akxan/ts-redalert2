import * as THREE from "three";
import type { Figure } from "@/engine/view3d/model/Figure";
import { OreKind } from "@/engine/view3d/ground/ore/OreField";
import type { QualityTier } from "@/performance/quality/VisualQuality";
import type { ModelPlaces } from "../core/ModelPlaces";
import { UP, type LoosePiece } from "../core/pieces/LoosePiece";
import type { VfxContext } from "../core/VfxContext";
import type { Mover } from "../traffic/Mover";
import { Puff, type TrafficKit } from "../traffic/TrafficKit";
import { Work } from "../traffic/TrafficUnit";
import { getGauge } from "../traffic/Treads";
import { getOreKit, TRACES, type OreKit } from "./OreKit";
/** A place on the way of a stone through a miner, in units of its model: +x ahead, y up, z to the right. */
interface Station {
    /** Part of the model that the place belongs to, the hull if left out. */
    readonly part?: string;
    readonly x: number;
    /** What the stone lies on there. */
    readonly y: number;
    readonly z: number;
    /** Share of its distance from the middle that a stone keeps. */
    readonly wide: number;
    /** Seconds until it is there. */
    readonly seconds: number;
}
interface Tool {
    /** Where it meets the ground, and how far it reaches to both sides. */
    readonly edge: Station;
    readonly side: number;
    /** From there into the hold. */
    readonly way: readonly Station[];
    /** Radians that the miner swings to both sides in front of the ore, and seconds for that. */
    readonly swing: number;
    readonly swingSeconds: number;
    /** World units to and fro, and seconds for that. */
    readonly push: number;
    readonly pushSeconds: number;
}
/** By the name of the model: a drum with teeth and a belt behind it, and a shovel that swings. */
const TOOLS: Readonly<Record<string, Tool>> = {
    HARV: {
        edge: { x: 194, y: 0, z: 0, wide: 1, seconds: 0 }, side: 62, swing: 0.17, swingSeconds: 8.4, push: 5, pushSeconds: 3.1,
        way: [
            { x: 168, y: 0, z: 0, wide: 1, seconds: 0.18 },
            { x: 141, y: 14, z: 7, wide: 0.7, seconds: 0.18 },
            { x: 126, y: 48, z: 35, wide: 0.24, seconds: 0.24 },
            { x: -14, y: 161, z: 35, wide: 0.24, seconds: 1.5 },
            { x: -42, y: 138, z: 27, wide: 0.35, seconds: 0.28 },
            { x: -54, y: 92, z: 20, wide: 0.45, seconds: 0.9 },
        ],
    },
    CMIN: {
        edge: { part: "scoop", x: 84, y: -53, z: 0, wide: 1, seconds: 0 }, side: 66, swing: 0.1, swingSeconds: 9.3, push: 9, pushSeconds: 1.4,
        way: [
            { part: "scoop", x: 54, y: -49, z: 0, wide: 1, seconds: 0.22 },
            { part: "scoop", x: 16, y: -42, z: 0, wide: 0.95, seconds: 0.36 },
            { x: 88, y: 70, z: 0, wide: 0.85, seconds: 0.5 },
            { x: 56, y: 34, z: 0, wide: 0.75, seconds: 0.9 },
        ],
    },
};
/** Stones on their way at the same time by quality, for all miners together, and the most of them that one takes per second. */
const RIDES: readonly number[] = [0, 0, 8, 16, 28, 40];
const MOST_PER_SECOND = 6.5;
/** Seconds that a stone needs from the ground into the hold, about. */
const RIDE_SECONDS = 3.2;
/** Seconds in which a stone comes loose. */
const LOOSENING = 0.24;
/** World units per second at which it is dragged along the ground, how far ahead of the tool that begins, and how far around that one is looked for. */
const DRAG = [70, 150] as const;
const AHEAD = 60;
const SEARCH = 34;
/** Radians that a stone shakes to and fro before it is free. */
const SHAKING = 0.05;
/** The edge of a shovel that is higher above the ground than this takes nothing up. */
const LOW = 9;
/** Where a miner begins with a cell and where it ends, in world units from its place in the match, and seconds until then. */
const CREEP = [-54, 8] as const;
const CREEP_SECONDS = 11;
/** World units per second at which the crew goes for another place. */
const CREEP_SPEED = 46;
/** Seconds in which it begins to swing, and stops. */
const SWING_IN = 1.4;
/** World units around the tool, and around the middle of the miner, from which ore goes first, and how much of it goes there. */
const BITE = 58;
const BELOW = 116;
const SHARE_BELOW = 0.2;
/** Another place of the match is another cell. */
const NEXT_CELL = 128;
/** Seconds between two messages, handfuls of grains, stones that jump aside, clouds and grooves. */
const TELL = 0.2;
const GRAINS = 0.09;
const ASIDE = 0.42;
const CLOUDS = 0.24;
const GROOVES = 0.55;
/** Seconds after which a miner that does something else is forgotten. */
const FORGET = 6;
/** Parts of the model that pour the ore out, in units of the model: middle and half the width. */
const HATCH = { x: -178, y: 58, side: 58 } as const;
interface Digger {
    readonly mover: Mover;
    figure?: Figure;
    tool?: Tool;
    /** Its place in the match, and the seconds that it has dug there. */
    x: number;
    z: number;
    here: number;
    /** Seconds since it dug or poured the last time. */
    idle: number;
    /** Where it wants to stand, how much it swings (0 to 1), and where in its swing it is. */
    goal: number;
    swing: number;
    phase: number;
    /** Stones that it could have taken up. */
    due: number;
    /** On the screen in this frame. */
    isSeen: boolean;
    /** Its shovel is in the ground. */
    isDown: boolean;
}
enum Step {
    Loosening = -2,
    Dragged = -1
}
/** A stone on its way. */
interface Ride {
    digger: Digger;
    piece: LoosePiece;
    /** Of the way of its tool, or before it. */
    step: number;
    time: number;
    seconds: number;
    /** Distance from the middle of the miner to the right, in units of the model. */
    across: number;
    /** Where the step began, and how it was turned when it lay in the field. */
    readonly from: THREE.Vector3;
    readonly turn: THREE.Quaternion;
}
const edge = new THREE.Vector3(), goal = new THREE.Vector3(), before = new THREE.Vector3(), spot = new THREE.Vector3(), axis = new THREE.Vector3();
/** Miners at work in the 3D view: the tool really takes the stones up, one after the other, and they go into the hold. */
export class Scoop {
    private readonly ore: OreKit;
    private readonly ctx: VfxContext;
    private readonly diggers = new Map<number, Digger>();
    private rides: Ride[] = [];
    constructor(private readonly kit: TrafficKit) {
        this.ctx = kit.ctx;
        this.ore = getOreKit(kit.ctx);
    }
    /** Call for every vehicle that is seen, once per frame. */
    update(mover: Mover, dt: number): void {
        const { unit } = mover, work = unit.work ?? Work.None;
        let digger = this.diggers.get(unit.id);
        if (digger && digger.mover !== mover) {
            this.forget(digger);
            digger = undefined;
        }
        if (work !== Work.None && !digger) {
            this.diggers.set(unit.id, (digger = {
                mover, x: mover.placeX, z: mover.placeZ, here: 0, idle: 0, goal: mover.traction.slide, swing: 0, phase: this.ctx.random.next(), due: 0, isSeen: true, isDown: false,
            }));
        }
        if (!digger) {
            return;
        }
        const models = (this.ctx as VfxContext & { models: ModelPlaces }).models;
        digger.isSeen = true;
        digger.figure = unit.thing && models.find(unit.thing);
        digger.tool = digger.figure && TOOLS[digger.figure.model.name];
        digger.idle = work === Work.None ? digger.idle + dt : 0;
        this.move(digger, work === Work.Harvesting, dt);
        if (work === Work.Harvesting) {
            this.dig(digger, dt);
        }
        else if (work === Work.Unloading) {
            this.pour(digger);
        }
        else if (digger.idle > FORGET) {
            this.forget(digger);
        }
    }
    /** Call once per frame after all of them. */
    step(dt: number): void {
        for (const digger of this.diggers.values()) {
            if (!digger.isSeen) {
                this.forget(digger);
            }
            digger.isSeen = false;
        }
        for (let i = this.rides.length - 1; i >= 0; i--) {
            if (!this.carry(this.rides[i], dt)) {
                this.drop(i);
            }
        }
    }
    dispose(): void {
        while (this.rides.length) {
            this.drop(this.rides.length - 1);
        }
        this.diggers.clear();
    }
    private forget({ mover }: Digger): void {
        mover.traction.wander(0, 0);
        this.diggers.delete(mover.unit.id);
        for (let i = this.rides.length - 1; i >= 0; i--) {
            if (this.rides[i].digger.mover === mover) {
                this.drop(i);
            }
        }
    }
    private drop(index: number): void {
        const { rides } = this;
        rides[index].piece.remove();
        rides[index] = rides[rides.length - 1];
        rides.pop();
    }
    /** It eats its way forward through the cell and swings from side to side. */
    private move(digger: Digger, isDigging: boolean, dt: number): void {
        const { mover, tool } = digger, { placeX, placeZ, traction, unit: { profile } } = mover;
        if (Math.hypot(placeX - digger.x, placeZ - digger.z) > NEXT_CELL) {
            digger.x = placeX;
            digger.z = placeZ;
            digger.here = 0;
        }
        let wanted = 0;
        if (tool && isDigging) {
            digger.here += dt;
            const share = Math.min(1, digger.here / CREEP_SECONDS);
            wanted = CREEP[0] + (CREEP[1] - CREEP[0]) * share;
        }
        else if (tool && digger.idle < FORGET / 2) {
            // On the way to the next cell it falls back, to begin with its near side.
            wanted = CREEP[0];
        }
        const most = CREEP_SPEED * dt, away = wanted - digger.goal;
        digger.goal += Math.min(most, Math.max(-most, away));
        digger.swing += Math.min(dt / SWING_IN, Math.max(-dt / SWING_IN, (tool && isDigging ? 1 : 0) - digger.swing));
        digger.phase += tool ? dt / tool.swingSeconds : 0;
        const push = tool ? tool.push * Math.sin((digger.here / tool.pushSeconds) * Math.PI * 2) * digger.swing : 0;
        const aim = tool ? tool.swing * digger.swing * Math.sin(digger.phase * Math.PI * 2) : 0;
        traction.wander(digger.goal + push, aim, getGauge(profile.side), dt);
    }
    private dig(digger: Digger, dt: number): void {
        const { kit, ore, ctx: { random, terrain, signals, weather, ground } } = this, { field } = ore;
        const { mover, tool, figure } = digger, { clock, unit } = mover;
        const reach = unit.profile.front * 0.95;
        // As long as there is no model, the end of the picture has to do.
        if (!tool || !figure || !this.locate(figure, tool.edge, 0, edge)) {
            edge.set(mover.x + mover.dirX * reach, mover.y, mover.z + mover.dirZ * reach);
        }
        const aheadX = edge.x - mover.x, aheadZ = edge.z - mover.z, length = Math.hypot(aheadX, aheadZ) || 1;
        const dirX = aheadX / length, dirZ = aheadZ / length, side = tool?.side ?? unit.profile.side * 0.8;
        for (const half of [-0.55, 0.55]) {
            field.dig(edge.x - dirZ * side * half, edge.z + dirX * side * half, BITE, 1);
        }
        field.dig(mover.x, mover.z, BELOW, SHARE_BELOW);
        const lies = field.richnessAt(edge.x, edge.z), rich = Math.max(0.2, lies);
        const kind = lies > TRACES ? ore.kindAt(edge.x, edge.z) : ore.kindAt(mover.x, mover.z);
        if (figure && !unit.load) {
            // What lies in the shovel before the first bail is counted. After that the skin of the miner tells it.
            figure.gems = kind === OreKind.Gems ? 1 : 0;
        }
        const wasDown = digger.isDown, isShovel = !!tool?.edge.part;
        digger.isDown = isShovel && edge.y - ground.groundY(edge.x, edge.z) < LOW;
        if (isShovel ? digger.isDown && !wasDown : clock.first(TELL) <= clock.last(TELL)) {
            signals.ore.emit({ what: isShovel ? "scoop" : "dig", x: edge.x, y: edge.y, z: edge.z, strength: rich, isGem: kind === OreKind.Gems, id: unit.id });
        }
        if (!ore.isShown) {
            return;
        }
        const footing = kit.footing.read(edge.x, mover.y, edge.z);
        this.feed(digger, dt, kind, dirX, dirZ);
        const isWet = footing.muddy || footing.wet > 0.35;
        for (let mark = clock.first(GRAINS); mark <= clock.last(GRAINS); mark++) {
            const aside = random.spread(side);
            ore.spray(kind, isWet ? 0.7 : 1.4, edge.x - dirZ * aside, footing.y, edge.z + dirX * aside, dirX * 45, dirZ * 45, random.range(70, 170), 55);
        }
        for (let mark = clock.first(ASIDE); mark <= clock.last(ASIDE); mark++) {
            // What the ends of the tool do not get hold of rolls away.
            const end = random.sign(), aside = end * side * random.range(0.8, 1.05), out = end * random.range(30, 95), away = random.range(-25, 60);
            const x = edge.x - dirZ * aside, z = edge.z + dirX * aside;
            if (field.richnessAt(x, z) > TRACES) {
                ore.kick(kind, x, z, SEARCH, -dirZ * out + dirX * away, random.range(55, 150), dirX * out + dirZ * away);
            }
            if (isWet && footing.muddy) {
                kit.clods(kit.amount(1.6), footing, x, z, -dirZ * out, dirX * out, 150);
            }
        }
        for (let mark = clock.first(CLOUDS); mark <= clock.last(CLOUDS); mark++) {
            const aside = random.spread(side), x = edge.x - dirZ * aside, z = edge.z + dirX * aside;
            const isWhite = footing.snow && weather.snow > 0.3;
            if (footing.dust && kit.amount(0.4 + 0.7 * footing.dust)) {
                kit.puff(footing, random.chance(0.3) ? Puff.Big : Puff.Usual, x, z, dirX * 24 + random.spread(40), dirZ * 24 + random.spread(40), 50,
                    isWhite ? undefined : ore.dustRow(kind));
            }
        }
        for (let mark = clock.first(GROOVES); mark <= clock.last(GROOVES); mark++) {
            const pressure = footing.pressureAt(edge.x, edge.z, mover.y);
            terrain.press(edge.x, edge.z, dirX, dirZ, 24, side * 0.9, 0.35 * pressure);
        }
    }
    /** Takes up the next stones in front of the tool. */
    private feed(digger: Digger, dt: number, kind: OreKind, dirX: number, dirZ: number): void {
        const { rides, ore, ctx: { quality, random } } = this, { tool, figure } = digger;
        const most = RIDES[quality.tier as QualityTier] ?? 0;
        if (!tool || !figure?.isInView || !most) {
            return;
        }
        let busy = 0;
        for (const { idle } of this.diggers.values()) {
            busy += idle ? 0 : 1;
        }
        digger.due = Math.min(2, digger.due + dt * Math.min(MOST_PER_SECOND, (most * 0.95) / RIDE_SECONDS / Math.max(1, busy)));
        if (digger.due < 1 || rides.length >= most) {
            return;
        }
        digger.due -= random.range(0.7, 1.3);
        const across = random.spread(tool.side), along = random.range(4, AHEAD);
        const x = edge.x + dirX * along - dirZ * across * figure.scale, z = edge.z + dirZ * along + dirX * across * figure.scale;
        const piece = ore.take(kind, x, z, SEARCH);
        if (piece) {
            piece.tumbler.spin.set(0, 0, 0);
            rides.push({ digger, piece, step: Step.Loosening, time: 0, seconds: LOOSENING, across, from: piece.place.clone(), turn: piece.tumbler.turn.clone() });
        }
    }
    /** @returns False if it has arrived, or if its miner is gone */
    private carry(ride: Ride, dt: number): boolean {
        const { ctx: { ground, random } } = this, { digger: { figure, tool, mover }, piece, piece: { tumbler, tumbler: { radius } }, from } = ride;
        if (!figure?.isInView || !tool || mover.unit.silent) {
            return false;
        }
        ride.time += dt;
        const share = Math.min(1, ride.time / ride.seconds), lift = tumbler.reach(UP);
        if (ride.step === Step.Loosening) {
            // It shakes in its place and comes up out of the earth.
            tumbler.turn.copy(ride.turn);
            tumbler.rotate(axis.set(random.spread(1), random.spread(1), random.spread(1)).normalize(), random.spread(SHAKING) * share);
            const free = Math.max(0, ground.groundY(from.x, from.z) + lift - from.y);
            piece.show(from.x + random.spread(0.6) * share, from.y + free * share * share, from.z + random.spread(0.6) * share);
            if (share >= 1 && this.locate(figure, tool.edge, ride.across, goal)) {
                const way = Math.hypot(goal.x - from.x, goal.z - from.z), speed = random.range(...DRAG);
                this.begin(ride, Step.Dragged, Math.max(0.15, way / speed));
                tumbler.spin.set(goal.z - from.z, 0, from.x - goal.x).multiplyScalar(speed / radius / Math.max(1, way) * 0.7);
                from.copy(piece.place);
            }
            return true;
        }
        const next = ride.step === Step.Dragged ? tool.edge : tool.way[ride.step];
        if (!this.locate(figure, next, ride.across, goal)) {
            return false;
        }
        if (ride.step === Step.Dragged) {
            // It lies on the ground until the tool gets hold of it.
            const floor = ground.groundY(goal.x, goal.z), isLow = goal.y - floor < LOW, eased = share * share;
            spot.set(from.x + (goal.x - from.x) * eased, 0, from.z + (goal.z - from.z) * eased);
            tumbler.fall(share < 1 ? dt : 0);
            piece.show(spot.x, ground.groundY(spot.x, spot.z) + lift + Math.abs(Math.sin(share * 9)) * radius * 0.35 * (1 - share), spot.z);
            if (share >= 1 && isLow) {
                from.copy(piece.place);
                this.begin(ride, 0, tool.way[0].seconds);
                tumbler.spin.set(random.spread(4), random.spread(4), random.spread(4));
            }
            return true;
        }
        goal.y += lift;
        if (ride.step) {
            this.locate(figure, tool.way[ride.step - 1], ride.across, before);
            before.y += lift;
        }
        else {
            before.copy(from);
        }
        spot.lerpVectors(before, goal, share);
        // On a belt or in a shovel it lies still, in between it tumbles.
        if (next.seconds < 0.4) {
            tumbler.fall(dt);
        }
        piece.show(spot.x, spot.y, spot.z);
        if (share < 1) {
            return true;
        }
        const last = ride.step + 1 >= tool.way.length;
        if (!last) {
            this.begin(ride, ride.step + 1, tool.way[ride.step + 1].seconds);
        }
        return !last;
    }
    private begin(ride: Ride, step: number, seconds: number): void {
        ride.step = step;
        ride.time = 0;
        ride.seconds = seconds;
    }
    /** Where a station is in the world. @param across Distance from the middle to the right, in units of the model */
    private locate(figure: Figure, { part, x, y, z, wide }: Station, across: number, target: THREE.Vector3): boolean {
        const { pose, place, turn, scale } = figure, number = part ? pose.part(part) : 0;
        if (number < 0) {
            return false;
        }
        pose.locate(number, [x, y, z + across * wide], target);
        target.multiplyScalar(scale).applyQuaternion(turn).add(place);
        return true;
    }
    /** Small stones and dust where it is tipped out. */
    private pour({ mover, figure }: Digger): void {
        const { kit, ore, ctx: { random, signals } } = this, { clock, unit } = mover, { profile } = unit;
        if (figure) {
            this.locate(figure, { x: HATCH.x, y: HATCH.y, z: 0, wide: 1, seconds: 0 }, 0, edge);
        }
        else {
            edge.set(mover.x - mover.dirX * profile.rear * 0.95, mover.y + profile.top * 0.7, mover.z - mover.dirZ * profile.rear * 0.95);
        }
        const kind = unit.gems ? OreKind.Gems : OreKind.Gold, { dirX, dirZ } = mover, floor = kit.footing.read(edge.x, mover.y, edge.z);
        if (clock.first(TELL) <= clock.last(TELL)) {
            signals.ore.emit({ what: "pour", x: edge.x, y: edge.y, z: edge.z, strength: 1, isGem: kind === OreKind.Gems, id: unit.id });
        }
        if (!ore.isShown) {
            return;
        }
        for (let mark = clock.first(GRAINS); mark <= clock.last(GRAINS); mark++) {
            const aside = random.spread(HATCH.side), x = edge.x - dirZ * aside, z = edge.z + dirX * aside;
            ore.spray(kind, 2.4, x, edge.y, z, -dirX * 70, -dirZ * 70, random.range(10, 60), 40);
            if (random.chance(0.4)) {
                ore.toss(kind, x, edge.y, z, -dirX * random.range(30, 100) + random.spread(30), random.range(0, 40), -dirZ * random.range(30, 100) + random.spread(30),
                    ore.pickRadius(3.5, 6.5));
            }
        }
        for (let mark = clock.first(CLOUDS); mark <= clock.last(CLOUDS); mark++) {
            if (kit.amount(0.8 * (1 - floor.wet))) {
                const aside = random.spread(HATCH.side);
                kit.puff(floor, Puff.Usual, edge.x - dirZ * aside, edge.z + dirX * aside, -dirX * 40 + random.spread(40), -dirZ * 40 + random.spread(40), 60, ore.dustRow(kind));
            }
        }
    }
}
