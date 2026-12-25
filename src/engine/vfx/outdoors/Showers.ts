import { CloudKind } from "../core/cloudShader";
import { ParticleType } from "../core/ParticlePool";
import { createBlankSprite } from "../core/SpriteBank";
import type { VfxContext } from "../core/VfxContext";
import { viewFrame } from "../core/ViewFrame";
import type { Point } from "../life/Facade";
import { landAir } from "../terrain/paint/LandAir";
import type { House } from "./houses/House";
import { LandmarkKind, placeInCrown, type Landmark } from "./landmarks/Landmarks";
import type { LocalAir } from "./LocalAir";
import type { OutdoorsTypes } from "./OutdoorsTypes";
/** Seconds of heavy rain until as much clings to a thing as it can hold, and until it has dripped off by itself. */
const FILLING_SECONDS = 9;
const DRAINING_SECONDS = 70;
/** The same for the ice of freezing rain: it does not grow again so soon. */
const GLAZING_SECONDS = 60;
/** How much of it comes loose per second: with the front of an explosion, with a gust that arrives, in a steady gale. */
const JOLTED = 26;
const GUSTED = 3.2;
const SHAKEN = 1.1;
/** What has come loose falls within about this time, not in one moment. */
const FALLING_SECONDS = 0.22;
/** Pieces that a full tree and a full roof let go, for a device of level High. */
const TREE = 60;
const ROOF = 75;
/** Pieces of ice compared with drops. */
const ICE_SHARE = 0.4;
/** Ice from which on branches and edges let go of ice instead of water. */
const GLAZED = 0.25;
/** Wetness of the land below which nothing drips any more. */
const DRY = 0.1;
/** Things are looked at by turns, one of so many in a frame. */
const TURNS = 3;
/** So much of the speed of the air has a piece when it comes loose. */
const CARRIED = 0.22;
/** Clouds of torn water per second that heavy rain and the strongest gale make above a roof and in a crown. */
const ROOF_SPRAY = 11;
const CROWN_SPRAY = 4;
/** Seconds between two rattles of falling ice. */
const RATTLE_SECONDS = 0.16;
/** What clings to a thing, 0 to 1. */
interface Cling {
    held: number;
    /** What is on its way down. */
    loose: number;
    seenAt: number;
}
const spot: Point = { x: 0, y: 0, z: 0 };
const air = { x: 0, z: 0 };
/**
 * Trees, wires and roofs hold the drops of the rain, or its ice, until something shakes them: the front of an explosion, a gust,
 * the wash of a rotor. Then a short shower comes down below them. In still air it costs nothing.
 */
export class Showers {
    private readonly clings = new WeakMap<object, Cling>();
    /** Water that a gale has torn off a roof: it flies away over the edge as a white veil. */
    private readonly spray: ParticleType;
    private time = 0;
    private turn = 0;
    private rattledAt = 0;
    constructor(private readonly ctx: VfxContext, private readonly local: LocalAir, private readonly types: OutdoorsTypes) {
        this.spray = new ParticleType({
            sprite: createBlankSprite("outdoors:spray", 25, 11), palettes: [ctx.palette.row("steam")], life: [0.45, 1.1], drag: 2.2, gravity: 90, wind: 0.95,
            cloud: CloudKind.Puff, coverage: [0.12, 0.3, 0.18, 0], nearer: 4, priority: 0,
        });
    }
    /** Whether anything could be shaken off right now. */
    get isStirred(): boolean {
        const { weather, air: field } = this.ctx, { wetness, rain, ice, gale } = weather;
        return viewFrame.isSolid && Math.max(wetness, rain, ice) > DRY && (landAir.isBlowing || gale > 0.12 || field.isShaken);
    }
    update(dt: number, landmarks: readonly Landmark[], houses: readonly House[]): void {
        this.time += dt;
        if (!this.isStirred) {
            return;
        }
        const { random, weather: { rain, ice } } = this.ctx, torn = rain * (1 - ice) * dt * TURNS;
        this.turn = (this.turn + 1) % TURNS;
        for (let i = this.turn; i < landmarks.length; i += TURNS) {
            const tree = landmarks[i], { figure } = tree;
            if (tree.kind === LandmarkKind.Tree && figure) {
                for (let n = this.shed(tree, tree.x, tree.y + 120, tree.z, dt * TURNS, TREE); n > 0; n--) {
                    if (placeInCrown(tree, figure, random, spot)) {
                        this.fall(spot);
                    }
                }
                for (let n = this.countSpray(tree.x, tree.z, torn * CROWN_SPRAY); n > 0; n--) {
                    if (placeInCrown(tree, figure, random, spot)) {
                        this.whip(spot);
                    }
                }
            }
        }
        for (let i = this.turn; i < houses.length; i += TURNS) {
            const house = houses[i], { x, y, z } = house.building.position.worldPosition;
            for (let n = house.shape ? this.shed(house.building, x, y + 150, z, dt * TURNS, ROOF) : 0; n > 0; n--) {
                const edge = house.pickEdge(random);
                if (edge) {
                    this.fall(house.placeAtEdge(edge, 1, spot));
                }
            }
            for (let n = this.countSpray(x, z, torn * ROOF_SPRAY); n > 0; n--) {
                if (house.placeOnRoof(random, spot)) {
                    this.whip(spot);
                }
            }
        }
    }
    /** @param most What the thing holds at most. @returns How many pieces come down from it now */
    shed(thing: object, x: number, y: number, z: number, dt: number, most: number): number {
        const { ctx, clings, time, local } = this, { wetness, rain, ice } = ctx.weather, isIcy = ice > GLAZED, full = isIcy ? ice : Math.max(rain, wetness * 0.7);
        let cling = clings.get(thing);
        if (!cling) {
            clings.set(thing, cling = { held: full, loose: 0, seenAt: time });
        }
        const seconds = time - cling.seenAt;
        cling.seenAt = time;
        const { held } = cling, goal = Math.max(0, full), filling = isIcy ? GLAZING_SECONDS : FILLING_SECONDS / Math.max(0.1, rain);
        cling.held += held < goal ? Math.min(goal - held, seconds / filling) : -Math.min(held - goal, seconds / DRAINING_SECONDS);
        const gale = local.galeAt(x, z), shock = ctx.air.shockAt(x, y, z);
        const torn = cling.held * (1 - Math.exp(-dt * (JOLTED * shock + GUSTED * local.frontAt(x, z) + SHAKEN * gale * gale)));
        cling.held -= torn;
        cling.loose += torn;
        const falling = cling.loose * (1 - Math.exp(-dt / FALLING_SECONDS));
        cling.loose -= falling;
        return falling > 0.0005 ? Math.min(40, ctx.amount(falling * most * (isIcy ? ICE_SHARE : 1))) : 0;
    }
    /** How many clouds of torn water a thing sends out now. @param most In the strongest gale */
    private countSpray(x: number, z: number, most: number): number {
        const gale = most > 0 ? this.local.galeAt(x, z) : 0;
        return gale > 0.15 ? this.ctx.amount(most * gale * gale) : 0;
    }
    private whip({ x, y, z }: Point): void {
        const { ctx: { particles, random }, local, spray } = this;
        local.at(x, z, air);
        particles.spawn(spray, x, y + 5, z, air.x * 0.5, random.range(10, 80), air.z * 0.5, random.range(0.6, 1.3));
    }
    /** One drop or piece of ice comes loose. */
    fall({ x, y, z }: Point): void {
        const { ctx: { particles, random, weather, signals, ground }, types, local, time } = this;
        local.at(x, z, air);
        const right = air.x * CARRIED + random.spread(45), down = air.z * CARRIED + random.spread(45);
        if (weather.ice > GLAZED) {
            particles.spawn(types.iceShard, x, y, z, right, random.range(-30, 60), down, 1, -1, 2);
            if (time - this.rattledAt > RATTLE_SECONDS) {
                this.rattledAt = time;
                signals.clatter.emit({ x, y: ground.groundY(x, z), z, speed: random.range(90, 260), material: "glass", surface: ground.surfaceAt(x, z) });
            }
        }
        else {
            particles.spawn(types.drip, x, y, z, right, random.range(-60, 20), down);
        }
    }
}
