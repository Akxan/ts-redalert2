import { EventType } from "@/game/event/EventType";
import type { VfxContext, VfxWorld } from "../../core/VfxContext";
import type { Blast, Place, Ruin } from "../../core/VfxSignals";
import type { Push } from "../Fragments";
import type { Attacker, CasualtyReader } from "../readCasualty";
import type { Look } from "../SoldierArt";
import { CrewPieces, type CrewTools, type Shove } from "./CrewPieces";
import { CrewReader, type Loss, type MatchVehicle } from "./CrewReader";
import { Ending, planByFate, planByLanding } from "./ending";
import { HouseCrews } from "./HouseCrews";
import { CrewEnds, type Party } from "./ends/CrewEnds";
import { Cause } from "./ends/endOptions";
type Locate = NonNullable<Ruin["locate"]>;
/** A dead vehicle whose crew is not accounted for yet. */
interface Scene {
    loss: Loss;
    look: Look;
    time: number;
    /** People who are still in it. */
    inside: number;
    /** Strongest explosion of the wreck that nobody has felt yet. */
    blast: number;
    /** What happens without an explosion has happened. */
    isDone: boolean;
    startsIn: number;
    /** 1, or less when many die at once. */
    detail: number;
    /** Finds a place on the wreck, wherever that is by now. */
    locate?: Locate;
    /** An aircraft that comes down before the eyes of the player. */
    fall?: Ruin;
    /** Not at rest yet when it was hit: it draws a trail of blood. */
    isRolling: boolean;
    /** Where it was at the last look, or where the last drops of the trail are, and seconds until the next look at it. */
    trailX: number;
    trailZ: number;
    wait: number;
    /** Those who are seen when they get out, or are thrown out, in the 3D view. */
    party?: Party;
    /** Seconds until somebody jumps out of a vehicle that is about to go off, if anybody still can do that. */
    fleesIn: number;
}
interface Boom {
    x: number;
    z: number;
    power: number;
    time: number;
}
interface RecentRuin extends Ruin {
    time: number;
}
const MAX_SCENES = 24;
const MAX_PER_FRAME = 4;
/** Pixels around the screen in which it is worth the effort. */
const VIEW_MARGIN = 90;
/** An explosion within this distance is the vehicle itself. */
const NEAR = 110;
/** Share of the size of a vehicle that an explosion needs to tear people apart, and to tear apart the whole vehicle at once. */
const TEARING = 0.55;
const SHATTERING = 0.9;
/** Seconds that explosions and ways to fall apart are remembered. */
const MEMORY = 0.3;
const REMEMBERED = 12;
/** Height of the hatch of a tank and of a door, for vehicles that do not tell where these are. */
const HATCH = 86;
const DOOR = 52;
/** The same as a place on the wreck: beside the turret or in the side, a bit in front of the middle. */
const HATCH_FRONT = 0.25;
const DOOR_FRONT = 0.45;
const DOOR_UP = 0.72;
/** What sticks to a wreck within this distance goes with its explosion. */
const TEAR_OFF = 150;
/** From the middle of a tank to its sides. */
const SIDE = 62;
/** Front, rear, left and right of a hull. */
const SIDES = [{ front: 1, left: 0 }, { front: -1, left: 0 }, { front: 0, left: 1 }, { front: 0, left: -1 }];
/** A wreck does not hide what is this far in front of it. */
const FRONT = 95;
/** World units per second of a wreck that rolls on for a while. */
const ROLLING = 40;
/** From one drop of its trail to the next. */
const TRAIL_STEP = 34;
const TRAIL_SECONDS = 0.1;
/** By then friction has stopped every wreck. */
const COASTING_SECONDS = 0.7;
/** Nothing takes longer than this to come down. */
const FALLING_SECONDS = 6;
/** Seconds that a vehicle burns at least before it goes off, or nobody has time to get out of it. */
const TIME_TO_FLEE = 1;
/** Something went off below it when it ends like this. */
const FROM_BELOW = ["loseTrack", "loseWheels"];
/** World units above the ground from which on somebody jumps out of a falling aircraft. */
const JUMPING_HEIGHT = 330;
/** Chance that a turret flies off with a man in it. */
const RIDING = 0.14;
/**
 * The people in vehicles. How they end follows from the way in which the vehicle dies, and when follows from its explosions:
 * one that burns first throws them out when its ammunition goes off.
 */
export class VehicleCrews {
    private pieces: CrewPieces;
    private reader?: CrewReader;
    private scenes: Scene[] = [];
    private waiting: Loss[] = [];
    private booms: Boom[] = [];
    private ruins: RecentRuin[] = [];
    /** Aircraft of the match that the player sees fall. */
    private falls = new WeakMap<object, Ruin>();
    /** How many of its people have jumped out of an aircraft on its way down. */
    private jumped = new WeakMap<object, number>();
    readonly ends: CrewEnds;
    /** Those who are in a building instead. */
    private readonly houses: HouseCrews;
    private time = 0;
    /** Vehicles that were lost in the last moments. */
    private crowd = 0;
    constructor(private ctx: VfxContext, private tools: CrewTools) {
        this.pieces = new CrewPieces(ctx, tools);
        this.ends = new CrewEnds(ctx, tools);
        this.houses = new HouseCrews(ctx, tools, this.pieces);
        ctx.signals.blast.on((blast) => {
            this.feel(blast);
            this.ends.feel(blast);
        });
        ctx.signals.ruin.on((ruin) => {
            if (ruin.unit) {
                this.falls.set(ruin.unit, ruin);
                this.jumpOut(ruin);
                return;
            }
            if (this.ruins.length >= REMEMBERED) {
                this.ruins.shift();
            }
            this.ruins.push({ ...ruin, time: this.time });
        });
    }
    get count(): number {
        return this.scenes.length + this.waiting.length;
    }
    /** Bodies that hang out of wrecks, and blood that runs down on them. */
    get hanging(): number {
        return this.pieces.hanging.count;
    }
    connect(world: VfxWorld, reader: CasualtyReader): void {
        this.reader = new CrewReader(this.ctx, world, reader);
        this.houses.connect(world);
        world.on(EventType.ObjectDestroy, ({ target, attackerInfo }: { target: MatchVehicle; attackerInfo?: Attacker }) => {
            if (this.ctx.source.settings.gore.value && (target.isVehicle?.() || target.isAircraft?.()) && this.waiting.length < MAX_SCENES) {
                const loss = this.reader!.read(target, attackerInfo);
                if (loss) {
                    this.waiting.push(loss);
                }
            }
        });
    }
    update(dt: number): void {
        this.time += dt;
        this.crowd *= Math.exp(-dt * 0.6);
        this.reader?.update(dt);
        for (let i = Math.min(MAX_PER_FRAME, this.waiting.length); i > 0; i--) {
            this.begin(this.waiting.shift()!);
        }
        for (let i = this.scenes.length - 1; i >= 0; i--) {
            const scene = this.scenes[i];
            scene.time += dt;
            if (!this.play(scene, dt)) {
                this.scenes.splice(i, 1);
            }
        }
        this.houses.update(dt);
        this.pieces.update(dt);
        this.ends.update(dt);
        this.booms = forget(this.booms, this.time);
        this.ruins = forget(this.ruins, this.time);
    }
    applyQuality(): void {
        this.pieces.applyQuality();
    }
    /** The option was switched off. */
    clear(): void {
        this.scenes.length = this.waiting.length = 0;
        this.houses.clear();
        this.pieces.clear();
        this.ends.clear();
    }
    dispose(): void {
        this.pieces.hanging.dispose();
    }
    private begin(loss: Loss): void {
        const { ctx, tools } = this;
        if (loss.isAfloat && "water" in ctx) {
            // The part for the open sea has crews of its own.
            return;
        }
        const fall = this.falls.get(loss.unit);
        if (fall?.isFalling?.()) {
            this.follow(loss, fall.locate);
        }
        const { x, y, z, size } = loss;
        if (!ctx.view.contains(x, y, z, VIEW_MARGIN) || this.scenes.length >= MAX_SCENES) {
            // Nobody sees how it happens, but there is something to find.
            tools.bleeding.open(x + 40, y, z + 40, 0.5, 0);
            this.pieces.splash(loss, 2, 200);
            return;
        }
        const ruin = this.ruins.find((recent) => isNear(recent, loss, NEAR));
        const known = ruin && loss.plan.ending < Ending.Crushed ? planByFate(ruin.fate) : undefined;
        loss.plan = known ?? loss.plan;
        this.crowd++;
        loss.isFromBelow = !!ruin && FROM_BELOW.includes(ruin.fate);
        const { ending, stays, patience } = loss.plan, look = this.pieces.getLook(loss.suit, loss.owner), detail = this.crowd < 4 ? 1 : this.crowd < 9 ? 0.55 : 0.28;
        const scene: Scene = {
            loss, look, time: 0, inside: loss.people - (this.jumped.get(loss.unit) ?? 0), blast: 0, isDone: false,
            startsIn: ending === Ending.Burnt ? ctx.random.range(0.7, 1.7) : stays ? ctx.random.range(0.25, 0.9) : ctx.random.range(0.7, 1),
            detail, locate: (fall ?? ruin)?.locate, fall,
            isRolling: !!ruin?.locate && Math.hypot(loss.vx, loss.vz) > ROLLING, trailX: x, trailZ: z, wait: 0,
            party: this.ends.open(loss, fall ?? ruin, look, detail),
            fleesIn: ending === Ending.Torn && known && patience > TIME_TO_FLEE ? ctx.random.range(0.1, 0.35) : Infinity,
        };
        if (scene.party) {
            // The hatches are open in time, not when half of the fire is over.
            scene.startsIn *= 0.7;
        }
        // What went off just now belongs to it, unless this is a vehicle that goes off later.
        if (!known || known.patience < 1) {
            const blast = this.booms.reduce((most, boom) => isNear(boom, loss, NEAR * size) ? Math.max(most, boom.power) : most, 0);
            const isCertain = ending === Ending.Torn || ending === Ending.Sunk;
            scene.blast = isCertain || blast >= SHATTERING * size ? blast : 0;
        }
        this.scenes.push(scene);
    }
    /** Somebody does not wait for the end. */
    private jumpOut(ruin: Ruin): void {
        const { ctx: { ground, source, view }, reader } = this, { x, y, z, unit } = ruin;
        if (!reader || !source.settings.gore.value || y - ground.groundY(x, z) < JUMPING_HEIGHT || !view.contains(x, y, z, VIEW_MARGIN)) {
            return;
        }
        const loss = reader.readFall(unit as MatchVehicle), party = loss && this.ends.open(loss, ruin, this.pieces.getLook(loss.suit, loss.owner), 1);
        if (party) {
            this.jumped.set(unit!, this.ends.leave(party, Cause.Fall, loss.people));
        }
    }
    private feel({ x, z, power, kind }: Blast): void {
        if (kind === "toxic") {
            return;
        }
        for (const scene of this.scenes) {
            this.follow(scene.loss, scene.locate);
            if (isNear({ x, z }, scene.loss, NEAR * scene.loss.size)) {
                scene.blast = Math.max(scene.blast, power);
            }
        }
        if (this.booms.length >= REMEMBERED) {
            this.booms.shift();
        }
        this.booms.push({ x, z, power, time: this.time });
    }
    /** Returns false when there is nobody left. */
    private play(scene: Scene, dt: number): boolean {
        const { loss, time } = scene;
        const { ending, patience } = loss.plan;
        switch (ending) {
            case Ending.Crushed:
                this.pressOut(scene);
                return false;
            case Ending.Crashed: {
                if (this.isInTheAir(scene, dt)) {
                    return true;
                }
                const next = scene.fall && planByLanding(scene.fall.fate);
                if (next) {
                    loss.plan = next;
                    scene.time = scene.blast = 0;
                    return true;
                }
                this.strew(scene);
                return false;
            }
            case Ending.Sunk:
                if (scene.blast || time > patience) {
                    this.throwOverboard(scene);
                }
                return !scene.blast && time <= patience;
        }
        if (scene.blast >= TEARING * loss.size) {
            this.tearApart(scene);
            return false;
        }
        if (scene.party && time > scene.fleesIn) {
            scene.fleesIn = Infinity;
            scene.inside -= this.ends.leave(scene.party, Cause.Fuse, scene.inside);
        }
        if (ending !== Ending.Torn && !scene.isDone && time > scene.startsIn) {
            scene.isDone = true;
            this.die(scene);
        }
        if (time < patience) {
            if (scene.isRolling && scene.isDone && ending === Ending.Riddled) {
                this.leaveTrail(scene, dt);
            }
            return true;
        }
        if (!scene.isDone) {
            this.die(scene);
        }
        else if (scene.isRolling) {
            this.bleedOut(scene);
        }
        return false;
    }
    /** Helicopters fall longer for the player than in the match. Their crews come out where and when he sees them hit the ground. */
    private isInTheAir(scene: Scene, dt: number): boolean {
        const { loss, fall, locate, time } = scene;
        if (!fall?.isFalling?.() || time > FALLING_SECONDS) {
            return false;
        }
        this.follow(loss, locate);
        loss.vx = (loss.x - scene.trailX) / dt;
        loss.vz = (loss.z - scene.trailZ) / dt;
        scene.trailX = loss.x;
        scene.trailZ = loss.z;
        return true;
    }
    /** Wrecks roll on, and what happens to them happens where they are by then. */
    private follow(loss: Loss, locate: Locate | undefined): void {
        const place = locate?.(0, 0, 0.5);
        if (place) {
            loss.x = place.x;
            loss.z = place.z;
            loss.y = this.ctx.ground.floorY(place.x, place.z, loss.y + 20);
        }
    }
    /** Blood runs out while it still rolls. */
    private leaveTrail(scene: Scene, dt: number): void {
        const { loss, inside } = scene;
        scene.wait -= dt;
        if (scene.wait > 0) {
            return;
        }
        scene.wait = TRAIL_SECONDS;
        this.follow(loss, scene.locate);
        if (Math.hypot(loss.x - scene.trailX, loss.z - scene.trailZ) > TRAIL_STEP) {
            scene.trailX = loss.x;
            scene.trailZ = loss.z;
            const { random } = this.ctx;
            this.tools.bleeding.open(loss.x + random.spread(35), loss.y, loss.z + random.spread(35), 0.06 + 0.02 * inside, 0);
        }
    }
    /** Ammunition or fuel goes off: the crew comes out of the hatches and of the torn side in pieces. */
    private tearApart(scene: Scene): void {
        const { ctx: { amount, random }, pieces, tools } = this;
        const { loss, look, detail, blast } = scene;
        const { size, suit, owner, force: hit, plan: { ending, stays } } = loss;
        if (scene.time > COASTING_SECONDS) {
            loss.vx = loss.vz = 0;
        }
        const height = getHeight(loss);
        const might = Math.min(1.6, 0.45 + 0.45 * (blast / size) + 0.35 * hit) * random.range(0.85, 1.15);
        const heat = ending === Ending.Torn ? random.range(0.15, 0.5) : 0.85;
        const wet = ending === Ending.Burnt || ending === Ending.Shocked ? 0.35 : 1;
        const force = 330 + 190 * might;
        const hung = pieces.hanging.tearOff(loss.x, loss.z, TEAR_OFF);
        const people = Math.max(1, scene.inside + hung);
        const { party } = scene, turret = party?.wreck.turret, isRiding = !!turret && scene.inside > 0 && random.chance(RIDING) && this.ends.riders.add(turret, look);
        const thrown = party ? this.ends.leave(party, Cause.Blast, scene.inside - (isRiding ? 1 : 0)) : 0;
        let torn = people - thrown;
        if (!party && torn > 1 && random.chance(0.9 - 0.35 * might) && pieces.throwBody(look, loss, height, force * 0.8, 0.5, random.chance(heat))) {
            torn--;
        }
        pieces.tearLimbs(suit, owner, loss, height, amount(torn * random.range(1.6, 2.7) * might * might * detail), force, heat);
        pieces.dropClothes(loss, height, suit, owner, amount(people * random.range(0.3, 0.7) * detail), amount(people * random.range(0.25, 0.6) * detail),
            amount(people * random.range(0.8, 1.6) * detail), force);
        tools.fragments.scatter(loss, height, (2 + people) * wet * detail, force * 0.62);
        pieces.puff(loss, height, (3 + people) * wet * detail, (8 + 6 * people) * wet * detail, force);
        pieces.splash(loss, Math.round((1 + people * 0.6) * might * wet * detail), 170 + 120 * might);
        pieces.splashWalls(loss, height, Math.round(3 * wet * detail));
        this.bleedBelow(loss, 0.35 + 0.14 * people * wet, 1.6);
        if (stays && wet === 1) {
            this.smearHull(scene, 1 + random.round(detail));
        }
        scene.inside = 0;
    }
    /** Nothing goes off: they die inside, and one of them only gets halfway out. */
    private die(scene: Scene): void {
        const { ctx: { random }, pieces } = this;
        const { loss, look, detail, inside } = scene;
        this.follow(loss, scene.locate);
        const { suit, owner, hasDoors, plan: { ending, stays } } = loss;
        const isBurnt = ending === Ending.Burnt || ending === Ending.Shocked;
        const { party } = scene;
        const side = getVisibleSide(loss);
        const exit = this.findExit(scene, side);
        const { x, y, z } = exit() ?? loss;
        if (party) {
            scene.inside -= this.ends.leave(party, this.ends.findCause(party), inside);
        }
        else if (!stays) {
            this.fallOut(scene, isBurnt);
        }
        else if (inside > 0 && random.chance(isBurnt ? 0.6 : 0.85)) {
            scene.inside--;
            const middle = scene.locate?.(0, 0, 0.5) ?? loss;
            const shift = x - z - middle.x + middle.z;
            pieces.hang({ x, y, z }, {
                suit, owner, isDoor: hasDoors, isBurnt, isLeft: Math.abs(shift) < 6 ? random.chance(0.5) : shift < 0, seconds: random.range(6, 12),
                follow: scene.locate && exit,
                onEnd: (place) => {
                    const push: Push = { x: place.x + side.x * 40, y: place.y - 30, z: place.z + side.z * 40, dirX: side.x, dirZ: side.z };
                    pieces.throwBody(look, push, 0, 60, 0.35, isBurnt);
                },
            });
        }
        if (!isBurnt) {
            pieces.puff({ ...loss, x, z }, y - loss.y, 1, 5 * detail, 170);
            if (stays) {
                this.smearHull(scene, Math.round((1 + inside * 0.5) * detail));
            }
        }
        if (!scene.isRolling) {
            this.bleedOut(scene);
        }
    }
    /** It runs out below the doors and through the holes in the floor, for quite a while. */
    private bleedOut({ loss, locate, inside }: Scene): void {
        this.follow(loss, locate);
        if (loss.plan.ending !== Ending.Riddled) {
            this.bleedBelow(loss, 0.12, 3);
            return;
        }
        this.bleedBelow(loss, 0.25 + 0.16 * inside, 5);
        this.bleedBelow(loss, 0.2 + 0.1 * inside, 4);
    }
    /** It melts or comes apart, and those who were in it lie between the pieces. */
    private fallOut({ loss: { x, y, z }, look, inside, detail }: Scene, isBurnt: boolean): void {
        const { ctx: { random }, pieces } = this;
        for (let n = Math.min(2, inside); n > 0; n--) {
            if (random.chance(0.85 * detail)) {
                const angle = random.next() * Math.PI * 2;
                const dirX = Math.cos(angle);
                const dirZ = Math.sin(angle);
                pieces.throwBody(look, { x: x + dirX * 60, y, z: z + dirZ * 60, dirX, dirZ }, 40, random.range(110, 190), 0.4, isBurnt);
            }
        }
    }
    /** Pressed flat: it comes out at the seams on all sides. */
    private pressOut({ loss, detail, party, inside }: Scene): void {
        const { ctx: { amount }, pieces, tools } = this;
        const { x, y, z, people } = loss;
        const allSides: Push = { x, y, z, dirX: 0, dirZ: 0 };
        pieces.splash(allSides, amount(4 * detail), 120);
        pieces.puff(allSides, 14, 2 * detail, 12 * detail, 230);
        pieces.dropClothes(allSides, 25, loss.suit, loss.owner, amount(0.6 * detail), amount(0.8 * detail), 0, 190);
        tools.bleeding.open(x, y, z, 0.4 + 0.2 * people, 1.5);
        party && this.ends.leave(party, Cause.Weight, inside);
    }
    /** An aircraft hits the ground and strews its crew along the way on which it came. */
    private strew(scene: Scene): void {
        const { ctx: { amount, random }, pieces, tools } = this;
        const { loss, look, detail } = scene;
        const speed = Math.hypot(loss.vx, loss.vz);
        // Its speed is in the force already.
        const push: Shove = { ...loss, vx: 0, vz: 0, dirX: speed > 40 ? loss.vx / speed : loss.headX, dirZ: speed > 40 ? loss.vz / speed : loss.headZ };
        const force = 340 + Math.min(260, speed * 0.4);
        const { suit, owner } = loss, people = scene.inside;
        const heat = random.range(0.35, 0.7);
        const seen = scene.party ? this.ends.leave(scene.party, Cause.Crash, people) : 0;
        const whole = scene.party ? seen : Math.min(3, Math.round(people * random.range(0.2, 0.55)));
        for (let n = seen; n < whole; n++) {
            pieces.throwBody(look, push, 30, force * random.range(0.5, 0.95), 0.5, random.chance(heat));
        }
        pieces.tearLimbs(suit, owner, push, 34, amount((1.5 + (people - whole) * random.range(1.5, 2.6)) * detail), force, heat);
        pieces.dropClothes(push, 34, suit, owner, amount(people * 0.5 * detail), amount(people * 0.5 * detail), amount((1 + people) * detail), force);
        tools.fragments.scatter(push, 34, (2 + people) * detail, force * 0.6);
        pieces.puff(push, 34, 3 * detail, (8 + 5 * people) * detail, force);
        pieces.splash(push, Math.round((2 + Math.min(5, people)) * detail), 200 + Math.min(260, speed * 0.45));
        pieces.splashWalls(push, 60, Math.round(3 * detail));
        const { x, y, z } = push;
        tools.bleeding.open(x + push.dirX * 130, y, z + push.dirZ * 130, 0.5, 1.2, 0.3);
    }
    /** Those on deck are blown into the water, the others come up in red clouds. */
    private throwOverboard(scene: Scene): void {
        const { ctx: { amount, random }, pieces, tools } = this;
        const { loss, look, detail, blast } = scene;
        const { x, y, z, size, people, suit, owner, headX, headZ, isQuiet } = loss;
        if (isQuiet) {
            // It just went under, and now somebody comes up again.
            for (let n = Math.min(2, people); n > 0; n--) {
                pieces.throwBody(look, { x: x + random.spread(90), y, z: z + random.spread(90), dirX: 0, dirZ: 0 }, 0, 40, 0.1, false);
            }
            return;
        }
        const force = 300 + 150 * Math.min(1.5, blast / size);
        for (let n = amount(Math.min(4, people * 0.55) * detail); n > 0; n--) {
            const along = random.spread(150 * size);
            pieces.throwBody(look, { x: x + headX * along, y, z: z + headZ * along, dirX: 0, dirZ: 0 }, 50, force * random.range(0.6, 1), 0.8, random.chance(0.25));
        }
        for (let n = 0; n < 3; n++) {
            const along = (n - 1) * 110 * size;
            const push: Push = { ...loss, x: x + headX * along, z: z + headZ * along };
            pieces.tearLimbs(suit, owner, push, 60, amount(people * random.range(0.4, 0.8) * detail), force, 0.25);
            tools.bleeding.open(push.x + random.spread(90), y, push.z + random.spread(90), 0.7, 2.4, 0.3 + n * 0.35);
        }
        pieces.dropClothes(loss, 60, suit, owner, amount(people * 0.5 * detail), amount(people * 0.3 * detail), amount(people * 0.5 * detail), force);
        pieces.puff(loss, 60, 3 * detail, 14 * detail, force);
    }
    /** The hatch or the door through which somebody tried to get out. */
    private findExit({ loss, locate }: Scene, side: { x: number; z: number }): () => Place | undefined {
        const { x, y, z, size, hasDoors } = loss;
        if (locate) {
            const left = this.findNearSide(locate);
            return () => hasDoors ? locate(DOOR_FRONT, left, DOOR_UP) : locate(HATCH_FRONT, left * 0.3, 1.1);
        }
        const out = hasDoors ? SIDE * size * 0.75 : 0;
        const place: Place = { x: x + side.x * out, y: y + getHeight(loss), z: z + side.z * out };
        return () => place;
    }
    /** The side of the hull that faces the viewer: 1 = left, -1 = right. */
    private findNearSide(locate: Locate): number {
        const left = locate(0, 1, 0.5);
        const right = locate(0, -1, 0.5);
        return left && right && left.x + left.z < right.x + right.z ? -1 : 1;
    }
    /** One of the sides of the hull that the viewer sees, more often the one that faces him. */
    private pickSide(locate: Locate): { front: number; left: number } {
        const { random } = this.ctx;
        const middle = locate(0, 0, 0.5);
        let best = SIDES[0];
        let most = -Infinity;
        for (const side of SIDES) {
            const place = locate(side.front, side.left, 0.5);
            if (middle && place) {
                const x = place.x - middle.x;
                const z = place.z - middle.z;
                const share = ((x + z) / (Math.hypot(x, z) || 1)) * random.range(0.6, 1);
                if (share > most) {
                    most = share;
                    best = side;
                }
            }
        }
        return best;
    }
    /** Blood on the sides of the wreck that the viewer sees, below the flames. */
    private smearHull({ loss: { x, y, z, size }, locate }: Scene, count: number): void {
        const { ctx: { random }, pieces } = this;
        for (; count > 0; count--) {
            if (locate) {
                const { front, left } = this.pickSide(locate);
                const along = random.spread(0.55);
                const up = random.range(0.4, 0.75);
                const follow = () => locate(front || along, left || along, up);
                const place = follow();
                if (place) {
                    pieces.smear(place.x, place.y, place.z, follow);
                }
                continue;
            }
            const share = random.range(0.1, 0.9);
            const way = SIDE * Math.min(1.2, size);
            pieces.smear(x + way * share, y + random.range(20, 42) * size, z + way * (1 - share));
        }
    }
    /** A pool that comes out from below the wreck, in front of it. */
    private bleedBelow({ x, y, z, size }: Loss, amount: number, seconds: number): void {
        const { random } = this.ctx;
        const share = random.next();
        const way = FRONT * Math.min(1.2, size);
        this.tools.bleeding.open(x + way * share, y, z + way * (1 - share), amount, seconds, 0.35);
    }
}
/** From the ground up to where people come out. */
function getHeight({ hasDoors, size }: Loss): number {
    return (hasDoors ? DOOR : HATCH) * Math.min(1.2, Math.sqrt(size));
}
/** The side of a vehicle with a door that the viewer sees. */
function getVisibleSide({ headX, headZ }: Loss): { x: number; z: number } {
    const sign = headX - headZ > 0 ? 1 : -1;
    return { x: -headZ * sign, z: headX * sign };
}
function isNear(place: { x: number; z: number }, { x, z }: Loss, distance: number): boolean {
    return Math.hypot(place.x - x, place.z - z) < distance;
}
function forget<T extends { time: number }>(things: T[], time: number): T[] {
    return things.length && time - things[0].time > MEMORY ? things.filter((thing) => time - thing.time <= MEMORY) : things;
}
