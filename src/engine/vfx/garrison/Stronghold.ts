import * as THREE from "three";
import { SideType } from "@/game/SideType";
import { getKitProps, MAST_HEIGHT } from "@/engine/view3d/garrison/kit";
import type { HousePlan, Lookout } from "@/engine/view3d/garrison/plan";
import type { Figure } from "@/engine/view3d/model/Figure";
import { EffectsQuality } from "@/performance/quality/VisualQuality";
import { getGloom } from "../life/gloom";
import { Act, Defender } from "./Defender";
import { approach, smooth, type GarrisonContext, type MatchBuilding, type MatchPerson, type Point } from "./tools";
import type { WindowFx } from "./WindowFx";
import type { Windows } from "./Windows";
/** Men whom one sees at the same time in one house. */
const MOST_MEN: Record<EffectsQuality, number> = {
    [EffectsQuality.Auto]: 0, [EffectsQuality.Minimal]: 0, [EffectsQuality.Low]: 4, [EffectsQuality.Medium]: 8, [EffectsQuality.High]: 12, [EffectsQuality.Ultra]: 16,
};
/** Seconds between two who come to their windows. */
const APART = 0.45;
/** Seconds between two looks at the target and at who might go elsewhere. */
const THINKING = 0.4;
/** Seconds after which somebody changes his window for no reason. */
const RESTLESS: readonly [number, number] = [6, 17];
/** Of those who have nobody before their window, so many go to the side of the target in one go. */
const MOVED_AT_ONCE = 1;
/** A window faces somebody if he is this far before it, 1 = straight ahead. */
const FACING = 0.28;
/** Seconds to raise the flag, and to take it down. */
const RAISING = 1.7;
/** Percent of health below which it burns, and below which all rooms that can burn do. */
const BURNS_BELOW = 70;
const BURNS_ALL = 27;
const MOST_FIRES = 3;
/** Darkness from which on nobody lights a lamp, and until it is light enough again. */
const DARK = 0.34;
const LIGHT = 0.26;
/** Seconds that a torch stays in one room. */
const TORCH: readonly [number, number] = [2.4, 5.5];
/** World units behind a window at which somebody stands in a room. */
const INSIDE = 24;
const muzzle = new THREE.Vector3();
/** Soldiers in a house: who stands at which window, looks out, ducks, falls and fires. */
export class Stronghold {
    readonly men: Defender[] = [];
    isDark = false;
    private flag?: Figure;
    private raised = 0;
    private isSoviet = false;
    private pause = 0;
    private thought = 0;
    private restless = 8;
    private shotTick = -1;
    private shooter?: Defender;
    private shotWindow = -1;
    private torch?: Figure;
    private torchWait = 0;
    private torchWindow = -1;
    private torchPhase = 0;
    private readonly fires: number[];
    constructor(private readonly ctx: GarrisonContext, private readonly fx: WindowFx, private readonly building: MatchBuilding, private readonly plan: HousePlan, private readonly windows: Windows) {
        // The order in which its rooms catch fire.
        this.fires = plan.windows.map((_, i) => i).filter((i) => plan.windows[i].door < 0).sort((a, b) => mixUp(building.id, a) - mixUp(building.id, b)).slice(0, Math.min(MOST_FIRES, Math.ceil(plan.windows.length / 3)));
        this.thought = ctx.random.next() * THINKING;
    }
    /** Is anybody of them still to be seen? */
    get isEmpty(): boolean {
        return !this.men.length && !this.flag;
    }
    /**
     * @param team Colour of the owner in the palette @param inside How many are in there @param units Who they are
     * @param isKnown False if nobody has seen how they came there
     * @returns Whether something moves
     */
    update(dt: number, place: Readonly<Point>, team: number, inside: number, units: readonly MatchPerson[] | undefined, color: number, isKnown: boolean): boolean {
        const { ctx, building, windows } = this;
        const target = inside ? building.attackTrait?.currentTarget?.getWorldCoords() : undefined;
        this.muster(dt, place, Math.min(inside, MOST_MEN[ctx.quality.tier], this.plan.posts.length), units, color, isKnown);
        this.thought -= dt;
        this.restless -= dt;
        if (this.thought <= 0) {
            this.thought = THINKING;
            this.think(place, target);
        }
        const { windows: openings, posts } = this.plan;
        for (let i = this.men.length - 1; i >= 0; i--) {
            const man = this.men[i];
            man.figure.team = team;
            if (man.update(dt, place, openings, posts, true)) {
                windows.hold(posts[man.post].window, place);
            }
            if (man.isLeaving && !man.figure.isVisible && man.act === Act.Hidden) {
                this.ctx.models.remove(man.figure);
                this.men.splice(i, 1);
            }
        }
        if (!inside && !this.men.length && windows.isHeld) {
            windows.abandon();
        }
        this.fly(dt, place, team, inside > 0, color);
        if (this.isDark || this.torch) {
            this.shine(dt, place, inside > 0);
        }
        return inside > 0 || this.men.length > 0 || this.raised > 0;
    }
    /** Does somebody lie in this door? It stays open for him. */
    isInDoorway(door: number): boolean {
        const { posts, windows } = this.plan;
        return this.men.some(({ act, post }) => act !== Act.Hidden && windows[posts[post].window].door === door);
    }
    /** Where one of them is to be looked for: always the same room for the same number. */
    findRoom(house: Readonly<Point>, id: number): Point {
        const { windows } = this.plan, { x, y, z, nx, nz } = windows[Math.floor(mixUp(this.building.id, id) * windows.length)];
        return { x: house.x + x - nx * INSIDE, y: house.y + y, z: house.z + z - nz * INSIDE };
    }
    /** The muzzle of whoever fires at a target now. Everybody who asks about one shot gets the same one. */
    findMuzzle(target: Readonly<Point>, tick: number, house: Readonly<Point>): THREE.Vector3 | undefined {
        this.choose(target, tick, house);
        const { shooter, plan: { windows, posts } } = this;
        if (shooter) {
            const post = posts[shooter.post];
            shooter.stand(house, windows[post.window], post);
            const place = shooter.figure.locate("muzzle", muzzle);
            if (place) {
                return place.clone();
            }
        }
        const window = windows[this.shotWindow];
        return window && new THREE.Vector3(house.x + window.x + window.nx * (Math.max(0, window.depth) + 4), house.y + window.y - window.height * 0.1, house.z + window.z + window.nz * (Math.max(0, window.depth) + 4));
    }
    /** A shot leaves the house. */
    fire(target: Readonly<Point>, tick: number, time: number, house: Readonly<Point>): void {
        this.choose(target, tick, house);
        const { shooter, shotWindow, windows, fx } = this;
        shooter?.fire(time);
        if (shotWindow >= 0) {
            windows.smash(shotWindow, house, 0.5);
            fx.light(windows.locate(shotWindow, house), 105, "gold", 0.1, 0.65);
        }
    }
    /** Something hits the house near a window. @param force 0..1 */
    startle(window: number, force: number, house: Readonly<Point>): void {
        const { random } = this.ctx;
        for (const man of this.men) {
            const { posts } = this.plan;
            if (posts[man.post].window !== window || man.act !== Act.Watching) {
                continue;
            }
            if (man.isExposed && random.chance(force * 0.55 - 0.06)) {
                this.windows.stain(window, house, force);
                man.drop(random.range(8, 14));
            }
            else if (random.chance(0.35 + force)) {
                man.duck(random.range(0.5, 0.9 + force * 1.2));
            }
        }
    }
    remove(version: number): void {
        const { models } = this.ctx;
        this.men.forEach(({ figure }) => models.remove(figure, version));
        this.men.length = 0;
        this.flag && models.remove(this.flag, version);
        this.torch && models.remove(this.torch, version);
        this.flag = this.torch = undefined;
        this.raised = 0;
    }
    /** Rooms burn one after the other as the house is worn down. */
    burn(house: Readonly<Point>, health: number, isOld: boolean): void {
        const { fires, windows, plan: { posts } } = this, share = Math.min(1, Math.max(0, (BURNS_BELOW - health) / (BURNS_BELOW - BURNS_ALL)));
        const count = health >= BURNS_BELOW ? 0 : Math.max(1, Math.round(share * fires.length));
        fires.forEach((window, i) => {
            const isOn = i < count;
            if (isOn !== windows.burns(window)) {
                windows.ignite(window, house, isOn, isOld);
                for (const man of isOn ? this.men : []) {
                    if (posts[man.post].window === window) {
                        const next = this.findPost(house, undefined, man);
                        next >= 0 ? man.walk(next, false) : man.come(man.post, 5);
                    }
                }
            }
        });
    }
    /** Light goes out when it gets dark. */
    dim(house: Readonly<Point>, inside: number): void {
        const gloom = getGloom(this.ctx, house.x + 128, house.z + 128);
        this.isDark = inside > 0 && gloom > (this.isDark ? LIGHT : DARK);
    }
    /** Brings as many to the windows as there are inside. */
    private muster(dt: number, house: Readonly<Point>, wanted: number, units: readonly MatchPerson[] | undefined, color: number, isKnown: boolean): void {
        const { men, ctx: { models, random } } = this, staying = men.filter(({ isLeaving }) => !isLeaving);
        this.pause -= dt;
        for (let i = staying.length; i > wanted; i--) {
            const man = staying[i - 1];
            man.isLeaving = true;
            man.act = Act.Hidden;
        }
        for (let i = staying.length; i < wanted && units && (this.pause <= 0 || !isKnown); i++) {
            const post = this.findPost(house, undefined), image = units[Math.min(i, units.length - 1)].art.imageName.toUpperCase();
            const figure = post < 0 ? undefined : models.make(image, color);
            if (!figure) {
                break;
            }
            if (!Defender.fits(figure)) {
                models.remove(figure);
                break;
            }
            const man = new Defender(figure, post, random);
            men.push(man);
            this.pause = APART;
            if (isKnown) {
                man.come(post, random.range(0.3, 0.8));
                this.windows.hold(this.plan.posts[post].window, house);
            }
            else {
                man.come(post, random.range(0, 0.25));
                this.windows.hold(this.plan.posts[post].window, house, true);
            }
        }
    }
    /** Who goes to another window, and where they look. */
    private think(house: Readonly<Point>, target: Readonly<Point> | undefined): void {
        const { men, ctx: { random }, plan: { posts, windows } } = this;
        let moves = MOVED_AT_ONCE;
        for (const man of men) {
            if (man.act !== Act.Watching || man.isLeaving) {
                continue;
            }
            const window = windows[posts[man.post].window];
            if (target) {
                if (rateView(window, house, target) > FACING) {
                    man.aim(turnTo(window, house, target) + random.spread(0.12));
                    continue;
                }
                // Not everybody: somebody has to keep an eye on the other sides.
                if (moves > 0 && mixUp(man.figure.id, 3) < 0.75) {
                    const next = this.findPost(house, target, man);
                    if (next >= 0) {
                        moves--;
                        this.send(man, next);
                    }
                }
            }
        }
        if (!target && this.restless <= 0 && men.length) {
            this.restless = random.range(...RESTLESS);
            const man = men[Math.floor(random.next() * men.length)], next = man.act === Act.Watching && !man.isLeaving ? this.findPost(house, undefined, man) : -1;
            if (next >= 0) {
                this.send(man, next);
            }
        }
    }
    private send(man: Defender, next: number): void {
        const { posts, windows } = this.plan, from = windows[posts[man.post].window], to = windows[posts[next].window];
        const isInLine = Math.abs((to.x - from.x) * from.nx + (to.z - from.z) * from.nz) < 12;
        man.walk(next, from.side === to.side && isInLine && Math.abs(from.floor - to.floor) < 8 && from.door < 0 && to.door < 0);
    }
    /** A place that nobody has: before a target if there is one, or else on the side where the fewest are. */
    private findPost(house: Readonly<Point>, target: Readonly<Point> | undefined, except?: Defender): number {
        const { men, plan: { posts, windows }, ctx: { random } } = this, taken = new Set<number>(), sides = [0, 0, 0, 0];
        for (const man of men) {
            taken.add(man.post);
            man.next >= 0 && taken.add(man.next);
            if (man !== except && !man.isLeaving) {
                sides[posts[man.next >= 0 ? man.next : man.post].side]++;
            }
        }
        let best = -Infinity, found = -1;
        posts.forEach(({ window: number, side }, i) => {
            const window = windows[number];
            if (taken.has(i) || this.windows.burns(number)) {
                return;
            }
            const view = target ? rateView(window, house, target) : 0;
            if (target && view <= FACING) {
                return;
            }
            // Better windows come first in the plan.
            const value = view * 3 - sides[side] * 2 - i * 0.02 - (window.door >= 0 ? 0.6 : 0) + random.next() * 0.7 + (this.windows.isBroken(number) ? 0.3 : 0);
            if (value > best) {
                best = value;
                found = i;
            }
        });
        return found;
    }
    private choose(target: Readonly<Point>, tick: number, house: Readonly<Point>): void {
        if (tick === this.shotTick) {
            return;
        }
        this.shotTick = tick;
        this.shooter = undefined;
        this.shotWindow = -1;
        const { plan: { posts, windows }, men } = this;
        let best = -Infinity;
        for (const man of men) {
            const isReady = man.act === Act.Watching || man.act === Act.Ducking;
            const view = isReady && !man.isLeaving ? rateView(windows[posts[man.post].window], house, target) : -1;
            const value = view - man.firedAt * 0.4 + (man.isUp ? 0.5 : 0);
            if (view > 0.05 && (value > best || !this.shooter)) {
                best = value;
                this.shooter = man;
            }
        }
        if (this.shooter) {
            this.shotWindow = posts[this.shooter.post].window;
            this.shooter.aim(turnTo(windows[this.shotWindow], house, target), true);
            return;
        }
        // Nobody is there yet: somebody fires out of the dark.
        windows.forEach((window, i) => {
            const value = rateView(window, house, target) + mixUp(tick, i) * 0.5;
            if (!this.windows.burns(i) && value > best) {
                best = value;
                this.shotWindow = i;
            }
        });
    }
    private fly(dt: number, place: Readonly<Point>, team: number, isManned: boolean, color: number): void {
        const { ctx: { models, wind }, plan: { mast }, building, windows } = this, before = this.raised;
        this.raised = approach(before, isManned ? 1 : 0, dt / RAISING);
        if (isManned && this.raised < 0.1) {
            this.isSoviet = building.owner.country?.side === SideType.Nod;
        }
        if (this.raised !== before) {
            windows.hang(this.isSoviet, this.raised);
        }
        if (this.raised <= 0) {
            this.flag && models.remove(this.flag);
            this.flag = undefined;
            return;
        }
        if (!mast) {
            return;
        }
        if (!this.flag) {
            const { allied, soviet } = getKitProps();
            this.flag = models.show(this.isSoviet ? soviet : allied, color);
            this.flag && (this.flag.snow = 0);
            this.flag?.face(Math.atan2(-wind.z, wind.x || 0.01));
        }
        const { flag } = this;
        if (flag) {
            flag.team = team;
            flag.place.set(place.x + mast[0], place.y + mast[1] - 8 - (1 - smooth(this.raised)) * MAST_HEIGHT, place.z + mast[2]);
            const goal = Math.atan2(-wind.z, wind.x || 0.01), way = goal - flag.angle;
            flag.face(flag.angle + (way - Math.round(way / (Math.PI * 2)) * Math.PI * 2) * (1 - Math.exp(-dt * 0.7)));
        }
    }
    /** Somebody looks for something with a torch, in one room after the other. */
    private shine(dt: number, house: Readonly<Point>, isManned: boolean): void {
        const { ctx: { models, random }, plan: { windows } } = this;
        if (!this.isDark || !isManned) {
            this.torch && models.remove(this.torch);
            this.torch = undefined;
            return;
        }
        this.torchWait -= dt;
        this.torchPhase += dt;
        if (this.torchWait <= 0) {
            this.torchWait = random.range(...TORCH);
            const open = windows.map((_, i) => i).filter((i) => this.windows.isBroken(i) && windows[i].door < 0 && !this.windows.burns(i));
            this.torchWindow = open.length ? random.pick(open) : -1;
        }
        this.torch ??= models.show(getKitProps().spot);
        const { torch, torchPhase, torchWindow } = this, window = windows[torchWindow];
        if (!torch) {
            return;
        }
        torch.isVisible = !!window && this.torchWait > 0.25;
        if (window) {
            const half = Math.max(4, Math.min(window.left, window.right) - 16), along = Math.sin(torchPhase * 1.1) * half, up = Math.sin(torchPhase * 0.73 + 1) * window.height * 0.22 + window.height * 0.12;
            const back = window.room - 2;
            torch.face(Math.atan2(-window.nz, window.nx));
            torch.place.set(house.x + window.x - window.nx * back + window.nz * along, house.y + window.y + up, house.z + window.z - window.nz * back - window.nx * along);
        }
    }
}
/** How well one sees a place from a window, 1 = straight ahead, below 0 not at all. */
function rateView({ x, z, nx, nz }: Lookout, house: Readonly<Point>, target: Readonly<Point>): number {
    const dx = target.x - house.x - x, dz = target.z - house.z - z;
    return (dx * nx + dz * nz) / (Math.hypot(dx, dz) || 1);
}
/** Radians to a place beside the direction of a window. */
function turnTo({ x, z, nx, nz }: Lookout, house: Readonly<Point>, target: Readonly<Point>): number {
    const dx = target.x - house.x - x, dz = target.z - house.z - z;
    return Math.atan2(-(dz * nx - dx * nz), dx * nx + dz * nz);
}
/** Always the same number from 0 to 1 for the same two. */
function mixUp(a: number, b: number): number {
    const value = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
    return value - Math.floor(value);
}
