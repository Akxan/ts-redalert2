import * as THREE from "three";
import type { Figure } from "@/engine/view3d/model/Figure";
import { IronShell } from "@/engine/view3d/model/IronShell";
import type { VfxWorld } from "../core/VfxContext";
import type { Blast } from "../core/VfxSignals";
import type { FallingPlates } from "./FallingPlates";
import { getRustRow, SMALL_PUFF } from "./earth";
import { smooth, type IronContext } from "./IronContext";
import { CRUMB, IronPiece } from "./IronPiece";
import { ALL_LIMBS, CHEST, HEAD, HIPS, LEFT_ARM, LEFT_LEG, loseLimbs, measureLimbs, RIGHT_ARM, RIGHT_LEG, takeLimbs } from "./limbs";
import { pickPlace } from "./skinPlaces";
/** Seconds after the shot until the iron begins to close around somebody, and until it has. */
const CAUGHT = 0.16;
const CLOSING = 0.62;
/** Seconds in which he falls to dust. */
const CRUMBLING = 1.7;
/** Seconds before he bursts in which light breaks out of him. */
const CRACKING = 0.6;
/** World units per second squared, and how fast something as tall as a person falls over. */
const GRAVITY = 760;
const TOPPLING = 10;
/** World units from the middle of his feet to the edge over which he falls. */
const EDGE = 8;
/** Lower than this he lies already. */
const LYING = 34;
/** World units per second at which iron goes down in water, and the depth in which nobody sees it any more. */
const SINKING = 60;
const DEEP = 135;
/** Edge of a plate on a person, in world units. */
const PLATE = 9;
/** Figures of iron at the same time, and pieces of them by quality level, from Auto to Ultra. */
const MOST = 26;
const PIECES = [0, 0, 14, 34, 64, 110];
/** What stays together when he hits the ground. */
const ARMS = LEFT_ARM | RIGHT_ARM, LEGS = LEFT_LEG | RIGHT_LEG;
const CUTS: readonly (readonly number[])[] = [
    [HIPS | CHEST, HEAD, LEFT_ARM, RIGHT_ARM, LEFT_LEG, RIGHT_LEG], [HIPS | LEGS, CHEST | HEAD | ARMS], [HIPS | LEGS, CHEST | LEFT_ARM, HEAD, RIGHT_ARM],
    [ALL_LIMBS & ~HEAD, HEAD], [ALL_LIMBS & ~(LEFT_ARM | HEAD), LEFT_ARM, HEAD], [HIPS | CHEST | ARMS, HEAD, LEFT_LEG, RIGHT_LEG],
];
const BURST: readonly number[] = CUTS[0];
/** What may come off before he falls himself. */
const LOOSE = [HEAD, LEFT_ARM, RIGHT_ARM];
/** World units around a vehicle in which nobody stays on his feet. */
const RAMMED = 92;
enum End {
    Topple = 0,
    Burst = 1,
    Crumble = 2,
    Sink = 3,
    Drop = 4
}
interface Statue {
    readonly figure: Figure;
    readonly shell: IronShell;
    readonly place: THREE.Vector3;
    readonly turn: THREE.Quaternion;
    /** Height of his head above his feet, in the model. */
    readonly height: number;
    end: End;
    age: number;
    /** Age at which it ends. */
    until: number;
    /** What comes off before that, and when. */
    loose: number;
    looseAt: number;
    dirX: number;
    dirZ: number;
    /** Radians by which he leans over, and per second. */
    tilt: number;
    spin: number;
    /** Way down in the air or in water, and its speed. */
    fall: number;
    speed: number;
}
const box = new THREE.Box3(), axis = new THREE.Vector3(), arm = new THREE.Vector3(), lean = new THREE.Quaternion(), place = new THREE.Vector3(), out = new THREE.Vector3();
/**
 * The curtain kills whoever is made of flesh and blood. The iron catches him in the pose that he is in, closes around him from his
 * feet up, and leaves a figure of iron: it topples over and breaks, bursts, or rusts away.
 */
export class Statues {
    private readonly statues: Statue[] = [];
    private readonly pieces: IronPiece[] = [];
    private version: number;
    /** @param getPlates Those that fly around when somebody bursts, if there are any */
    constructor(private readonly ctx: IronContext, private readonly world: VfxWorld, private readonly getPlates: () => FallingPlates | undefined) {
        this.version = ctx.models.version;
        ctx.signals.blast.on((blast) => this.blow(blast));
    }
    /**
     * Turns somebody who has just died into iron.
     * @param x Middle of the field, @param z of it
     * @returns His figure. Undefined if a picture shows him, or if there are too many already
     */
    freeze(thing: any, x: number, z: number): Figure | undefined {
        this.checkView();
        const { ctx, statues } = this, { random, ground } = ctx, figure = statues.length < MOST ? this.take(thing) : undefined;
        if (!figure) {
            return undefined;
        }
        const { place: { x: px, y: py, z: pz }, scale, model: { def: { bounds } } } = figure;
        figure.opacity = 1;
        figure.isVisible = true;
        const shell = new IronShell(bounds[1], bounds[4], PLATE);
        const height = measureLimbs(figure, HEAD, box) || measureLimbs(figure, ALL_LIMBS, box) ? box.max.y : bounds[4], floor = ground.floorY(px, pz, py);
        shell.left = bounds[4] + CRUMB;
        const away = Math.atan2(pz - z, px - x) + random.spread(1), isLow = height * scale < LYING;
        const isWet = ground.isAwash(px, pz, py), luck = random.next();
        const end = py > floor + 40 ? End.Drop : isWet ? End.Sink : PIECES[ctx.quality.tier] === 0 ? End.Crumble
            : isLow ? (luck < 0.35 ? End.Burst : End.Crumble) : luck < 0.5 ? End.Topple : luck < 0.76 ? End.Burst : End.Crumble;
        // Nobody goes at the same moment as his neighbour.
        const until = CAUGHT + CLOSING + (end === End.Sink || end === End.Drop ? 0.12 : end === End.Crumble ? random.range(2, 6.5) : random.range(0.7, 3.6));
        const hasLoose = (end === End.Topple || end === End.Crumble) && !isLow && random.chance(0.45);
        statues.push({
            figure, shell, place: figure.place.clone(), turn: figure.turn.clone(), height, end, age: 0, until,
            loose: hasLoose ? random.pick(LOOSE) : 0, looseAt: until - random.range(0.25, 0.8), dirX: Math.cos(away), dirZ: Math.sin(away), tilt: 0, spin: 0, fall: 0, speed: 0,
        });
        ctx.signals.iron.emit({ x: px, y: py + 40, z: pz, kind: "freeze", strength: 1 });
        return figure;
    }
    /** His figure as he stands there. That of a sea animal goes with its unit, it gets another one in the same pose. */
    private take(thing: any): Figure | undefined {
        const { models } = this.ctx;
        if (thing.isInfantry()) {
            return models.takeBody(thing)?.figure;
        }
        const alive = models.find(thing), figure = alive?.isVisible ? models.make(alive.model.name, thing.owner?.color.asHex()) : undefined;
        if (alive && figure) {
            Object.assign(figure, { scale: alive.scale, state: alive.state, rust: 0, snow: 0, wet: 0 });
            figure.place.copy(alive.place);
            figure.turn.copy(alive.turn);
            takeLimbs(alive, ALL_LIMBS, figure);
        }
        return figure;
    }
    update(dt: number): void {
        this.checkView();
        const { statues, pieces } = this;
        this.ram();
        for (let i = statues.length - 1; i >= 0; i--) {
            if (!this.keep(statues[i], dt)) {
                this.remove(statues[i].figure);
                statues.splice(i, 1);
            }
        }
        for (let i = pieces.length - 1; i >= 0; i--) {
            if (!pieces[i].update(dt)) {
                this.remove(pieces[i].figure);
                pieces.splice(i, 1);
            }
        }
    }
    clear(): void {
        this.statues.splice(0).forEach(({ figure }) => this.remove(figure));
        this.pieces.splice(0).forEach(({ figure }) => this.remove(figure));
    }
    private remove(figure: Figure): void {
        this.ctx.models.remove(figure, this.version);
    }
    /** The figures go with the view that shows them. */
    private checkView(): void {
        const { version } = this.ctx.models;
        if (version !== this.version) {
            this.version = version;
            this.statues.length = this.pieces.length = 0;
        }
    }
    /** @returns False when he does not stand there any more */
    private keep(statue: Statue, dt: number): boolean {
        const { figure, shell, end, until, turn } = statue, { ctx } = this, { random } = ctx;
        statue.age += dt;
        const { age } = statue, share = Math.min(1, (age - CAUGHT) / CLOSING), left = until - age;
        if (share > 0) {
            figure.iron = shell;
            shell.close(share);
        }
        if (share < 1) {
            // He struggles against it, less and less.
            const force = 0.075 * (1 - Math.max(0, share)) * smooth(0, CAUGHT, age);
            figure.turn.setFromAxisAngle(axis.set(random.spread(1), random.spread(0.5), random.spread(1)).normalize(), random.spread(force)).multiply(turn);
            shell.light = 1;
            return true;
        }
        // The iron cools down, and rusts.
        shell.light = Math.exp(-(age - CAUGHT - CLOSING) * 1.25);
        if (end === End.Crumble) {
            figure.rust = smooth(0.35 * until, until, age);
        }
        if (statue.loose && age > statue.looseAt) {
            this.lose(statue);
        }
        switch (end) {
            case End.Topple:
                return left > 0 || this.topple(statue, dt);
            case End.Burst:
                if (left < CRACKING) {
                    // Light breaks out of its cracks before it does.
                    const heat = 1 - Math.max(0, left) / CRACKING;
                    shell.light = Math.max(shell.light, random.next() < 0.3 + 0.7 * heat ? heat : 0.15);
                    shell.pale = 0.98 * smooth(0.3, 1, heat);
                }
                if (left <= 0) {
                    this.burst(statue, 1);
                }
                return left > 0;
            case End.Crumble:
                return left > 0 || this.crumble(statue, dt);
            default:
                return left > 0 || this.sink(statue, dt);
        }
    }
    /** His head or an arm falls off. */
    private lose(statue: Statue): void {
        const { figure, loose, dirX, dirZ } = statue, { random } = this.ctx;
        statue.loose = 0;
        if (this.breakOff(figure, loose, dirX * random.range(5, 40) + random.spread(25), random.range(0, 40), dirZ * random.range(5, 40) + random.spread(25), 0)) {
            loseLimbs(figure, loose);
        }
    }
    private topple(statue: Statue, dt: number): boolean {
        const { ctx } = this, { figure, dirX, dirZ, turn, place: { x, y, z }, height } = statue, reach = height * figure.scale;
        if (!statue.tilt) {
            statue.spin ||= 0.32;
            ctx.signals.iron.emit({ x, y, z, kind: "crack", strength: 0.35 });
            this.puff(x, y, z, 3, 40);
        }
        statue.spin += TOPPLING * Math.sin(statue.tilt) * dt;
        statue.tilt += statue.spin * dt;
        const { ground } = ctx, floor = ground.floorY(x + dirX * EDGE, z + dirZ * EDGE, y), rise = ground.floorY(x + dirX * reach, z + dirZ * reach, y) - floor;
        const flat = Math.PI / 2 - Math.atan2(rise, reach), tilt = Math.min(flat, statue.tilt);
        // He falls over the edge of his feet.
        lean.setFromAxisAngle(axis.set(dirZ, 0, -dirX), tilt);
        arm.set(-dirX * EDGE, 0, -dirZ * EDGE).applyQuaternion(lean);
        figure.place.set(x + dirX * EDGE + arm.x, y + arm.y, z + dirZ * EDGE + arm.z);
        figure.turn.copy(lean).multiply(turn);
        if (statue.tilt < flat) {
            return true;
        }
        const fx = x + dirX * reach * 0.6, fz = z + dirZ * reach * 0.6, fy = ground.floorY(fx, fz, y);
        ctx.signals.iron.emit({ x: fx, y: fy, z: fz, kind: "fall", strength: 1 });
        this.puff(fx, fy, fz, 9, 130);
        this.split(statue, this.findCut(), (_dx, _dz, far) => {
            const { random } = ctx, throwing = Math.min(1, far / 60);
            out.set(dirX * random.range(10, 90) * throwing + random.spread(45), random.range(25, 60) + 75 * throwing, dirZ * random.range(10, 90) * throwing + random.spread(45));
        }, 0);
        return false;
    }
    /** @param force 1 = by the light inside of him, less for a blow from outside */
    private burst(statue: Statue, force: number): void {
        const { ctx } = this, { random, signals, kit } = ctx, { figure, height, dirX, dirZ } = statue, { x, y, z } = figure.place, middle = y + height * figure.scale * 0.55;
        signals.iron.emit({ x, y: middle, z, kind: "break", strength: force });
        if (figure.isInView) {
            kit.flash(x, middle, z, 150 * force, "blood", 0.22, 1);
            kit.burst(kit.spark, ctx.amount(7 * force), x, middle, z, 330, 330);
            this.puff(x, y, z, 7, 110, getRustRow(ctx.palette));
            const plates = this.getPlates();
            for (let i = plates ? ctx.amount(12 * force) : 0; i > 0 && pickPlace(figure, random, place, out); i--) {
                const speed = random.range(80, 260) * force;
                plates!.drop(ctx, place.x, place.y, place.z, out.x * speed + random.spread(50), Math.max(0, out.y) * 160 + random.range(60, 260), out.z * speed + random.spread(50), random.range(2.6, 5.2), 0,
                    random.range(2, 4.5), random.next());
            }
        }
        this.split(statue, BURST, (dx, dz) => {
            const speed = random.range(70, 210) * force;
            out.set(dx * speed + dirX * 40 * force + random.spread(35), random.range(120, 300) * force, dz * speed + dirZ * 40 * force + random.spread(35));
        }, 1);
    }
    private crumble(statue: Statue, dt: number): boolean {
        const { ctx } = this, { kit, particles, random, palette } = ctx, { figure, shell, height, place: { x, y, z } } = statue, top = shell.high + CRUMB;
        const share = (statue.age - statue.until) / CRUMBLING;
        shell.left = height + CRUMB - (height + 2 * CRUMB) * share;
        shell.left = share <= 0 ? top : shell.left;
        figure.rust = 1;
        if (figure.isInView && share < 1) {
            // What was him runs down and heaps up around his feet.
            const high = Math.max(0, shell.left) * figure.scale, plates = this.getPlates();
            for (let i = ctx.amount(16 * dt); i > 0; i--) {
                particles.spawn(kit.dust, x + random.spread(11), y + high, z + random.spread(11), random.spread(16), random.range(-30, 25), random.spread(16), 0.7 * SMALL_PUFF, getRustRow(palette));
            }
            for (let i = plates ? ctx.amount(14 * dt) : 0; i > 0; i--) {
                plates!.drop(ctx, x + random.spread(11), y + high, z + random.spread(11), random.spread(38), random.range(-20, 50), random.spread(38), random.range(1.6, 3.4), 0, random.range(2.5, 6), random.next());
            }
        }
        return share < 1;
    }
    /** Iron does not swim, and does not fly. */
    private sink(statue: Statue, dt: number): boolean {
        const { ctx } = this, { ground, signals, kit, random, particles } = ctx, { figure, place: { x, y, z }, end } = statue;
        if (end === End.Sink) {
            if (!statue.speed) {
                signals.splash.emit({ x, y, z, size: 1.8 });
                signals.ripple.emit({ x, z, radius: 60, height: 9 });
            }
            statue.speed = Math.min(SINKING, statue.speed + 110 * dt + 0.01);
            statue.fall += statue.speed * dt;
            statue.tilt = Math.min(0.5, statue.tilt + 0.25 * dt);
            if (statue.fall < DEEP * 0.7) {
                // Air comes up out of his clothes.
                for (let i = ctx.amount(5 * dt); i > 0; i--) {
                    particles.spawn(kit.ripple, x + random.spread(26), ground.floorY(x, z, y), z + random.spread(26), 0, 0, 0);
                }
            }
        }
        else {
            statue.speed += GRAVITY * dt;
            statue.fall += statue.speed * dt;
            statue.tilt += 1.4 * dt;
        }
        lean.setFromAxisAngle(axis.set(statue.dirZ, 0, -statue.dirX), statue.tilt);
        figure.turn.copy(lean).multiply(statue.turn);
        figure.place.set(x, y - statue.fall, z);
        const floor = ground.floorY(x, z, y);
        if (end === End.Drop && figure.place.y <= floor) {
            figure.place.y = floor;
            if (ground.isAwash(x, z, y)) {
                signals.splash.emit({ x, y: floor, z, size: 2.4 });
            }
            else {
                this.burst(statue, 0.8);
            }
            return false;
        }
        return end === End.Drop || statue.fall < DEEP;
    }
    /** Fewer pieces when many of them lie there already. */
    private findCut(): readonly number[] {
        const { ctx: { random, quality }, pieces } = this, room = PIECES[quality.tier] - pieces.length, cut = random.pick(CUTS);
        return cut.length <= room ? cut : room > 1 ? CUTS[1] : [ALL_LIMBS];
    }
    /**
     * @param setSpeed Puts the speed of a piece into `out`. It gets the direction from his middle to the piece, and how far that is
     * @param spins Whole turns at most that a piece makes in the air
     */
    private split(statue: Statue, cut: readonly number[], setSpeed: (dx: number, dz: number, far: number) => void, spins: number): void {
        const { figure } = statue, { random, quality } = this.ctx;
        const parts = this.pieces.length + cut.length > PIECES[quality.tier] ? [ALL_LIMBS] : cut;
        for (const limbs of parts) {
            if (!measureLimbs(figure, limbs, box)) {
                continue;
            }
            box.getCenter(arm).multiplyScalar(figure.scale).applyQuaternion(figure.turn);
            const across = Math.hypot(arm.x, arm.z), angle = across > 3 ? Math.atan2(arm.z, arm.x) : random.next() * Math.PI * 2;
            setSpeed(Math.cos(angle), Math.sin(angle), arm.length());
            this.add(figure, limbs, out.x, out.y, out.z, spins ? random.int(0, spins) : 0);
        }
    }
    private breakOff(figure: Figure, limbs: number, vx: number, vy: number, vz: number, spins: number): boolean {
        if (this.pieces.length >= PIECES[this.ctx.quality.tier] || !measureLimbs(figure, limbs, box)) {
            return false;
        }
        this.add(figure, limbs, vx, vy, vz, spins);
        return true;
    }
    private add(figure: Figure, limbs: number, vx: number, vy: number, vz: number, spins: number): void {
        this.pieces.push(new IronPiece(this.ctx, figure, limbs, box, vx, vy, vz, spins, this.ctx.random.range(5.5, 11), figure.iron?.light ?? 0));
    }
    private puff(x: number, y: number, z: number, count: number, speed: number, rust?: number): void {
        const { ctx } = this, { kit, ground, random, particles } = ctx, row = rust ?? kit.surfaceRow(ground.surfaceAt(x, z, y));
        for (let i = ctx.amount(count); i > 0; i--) {
            const angle = random.next() * Math.PI * 2, way = random.next() * speed;
            particles.spawn(kit.dust, x + Math.cos(angle) * 12, y + 4, z + Math.sin(angle) * 12, Math.cos(angle) * way, random.range(10, 60), Math.sin(angle) * way, SMALL_PUFF, row);
        }
    }
    /** Nothing that drives stops for them. */
    private ram(): void {
        const { statues } = this;
        if (!statues.length) {
            return;
        }
        for (const vehicle of this.world.scan.vehicles as any[]) {
            const { x, y, z } = vehicle.position.worldPosition;
            for (const statue of statues) {
                const { place: at, age, end } = statue, dx = at.x - x, dz = at.z - z, far = Math.hypot(dx, dz);
                if (far < RAMMED && Math.abs(at.y - y) < 60 && age > CAUGHT + CLOSING && age < statue.until && end < End.Sink) {
                    this.push(statue, dx / (far || 1), dz / (far || 1), 0.55);
                }
            }
        }
    }
    private blow({ x, y, z, power }: Blast): void {
        const reach = 130 + 120 * Math.sqrt(power);
        for (const statue of this.statues) {
            const { place: at, age, end } = statue, dx = at.x - x, dz = at.z - z, far = Math.hypot(dx, dz, at.y - y);
            if (far < reach && age > CAUGHT + CLOSING && age < statue.until && end < End.Sink) {
                this.push(statue, dx / (Math.hypot(dx, dz) || 1), dz / (Math.hypot(dx, dz) || 1), 1.2 * (1 - far / reach) + 0.2);
            }
        }
    }
    /** @param force 0..1.4: from a half on it breaks him at once */
    private push(statue: Statue, dirX: number, dirZ: number, force: number): void {
        statue.dirX = dirX;
        statue.dirZ = dirZ;
        statue.loose = 0;
        statue.until = statue.age;
        statue.end = force > 0.6 || statue.height * statue.figure.scale < LYING ? End.Burst : End.Topple;
        statue.spin = statue.end === End.Topple ? 1.6 + 2 * force : 0;
    }
}
