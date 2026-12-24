import { Vector3 } from "three";
import type { Figure } from "@/engine/view3d/model/Figure";
import { IronShell } from "@/engine/view3d/model/IronShell";
import { hash } from "@/engine/view3d/things/hash";
import type { LampSink } from "../core/LampLight";
import type { VfxFrame, VfxWorld } from "../core/VfxContext";
import { smooth, TICKS_PER_SECOND, type IronContext } from "./IronContext";
import { ironclad } from "./ironclad";
import { ironHum } from "./ironHum";
import { halfOf, middleOf } from "./middleOf";
import { pickPlace } from "./skinPlaces";
/** Seconds in which a shell closes, comes off, and warns before that. */
const CLOSING = 0.62;
export const SHEDDING = 0.6;
const WARNING = 3;
/** Share of the closing after which shots glance off. */
const HARD = 0.7;
/** How often it cracks per second towards the end. */
const CRACKS = 2.6;
/** Wisps of steam per second in heavy rain on something as large as a tank, their size, and how many of them one hears. */
const WISPS = 11;
const WISP = 0.42;
const HISSES = 0.07;
/** Seconds after which something that is not on the map any more is forgotten: longer than the curtain lasts. */
const FORGOTTEN = 60;
/** Seconds of one breath. */
const BREATH = 2.7;
/** Edge of a plate in world units: a share of the size of the model, within limits. */
const PLATE = { share: 0.105, least: 9, most: 52 };
const RED = 0xff3018;
const middle = new Vector3();
const place = new Vector3();
const out = new Vector3();
const PALE = 0xffb49a;
/** Something that the curtain protects. */
export interface Guard {
    readonly thing: any;
    figure?: Figure;
    shell?: IronShell;
    /** Seconds since its iron began to close, below 0 before that. */
    age: number;
    /** Seconds since it began to come off, undefined as long as it holds. */
    gone?: number;
    /** Ticks that the protection still lasted in the last frame. */
    left: number;
    /** Extra light of the shell, from the slam and from hits. */
    flare: number;
    /** Seconds since the last hit, for the wave. */
    ripple: number;
    /** Seconds that it is not on the map. */
    away: number;
    /** On the screen, and not below the shroud. */
    isInView: boolean;
}
/** Something that a chronosphere sends away is drawn in another way for a while. */
type Traveller = Figure & { readonly phase?: object };
/** Covers what the curtain protects with iron, and takes it off again at the end. */
export class Shells {
    readonly guards = new Map<object, Guard>();
    /** Tells who loses its iron, at the beginning of that. */
    onShed?: (guard: Guard) => void;
    private time = 0;
    /** Ticks of the match in a second of the player's time. */
    private rate = 2 * TICKS_PER_SECOND;
    constructor(private readonly ctx: IronContext, private readonly world: VfxWorld) { }
    /**
     * @param delay Seconds until its iron begins to close
     */
    cover(thing: any, delay: number): Guard {
        const known = this.guards.get(thing);
        if (known && known.gone === undefined) {
            known.flare = 1;
            return known;
        }
        const figure = this.ctx.models.find(thing);
        const guard: Guard = { thing, figure, shell: undefined, age: -delay, left: ticksLeft(thing), flare: 0, ripple: Infinity, away: 0, isInView: this.isSeen(figure) };
        this.guards.set(thing, guard);
        return guard;
    }
    update({ dt }: VfxFrame): void {
        this.time += dt;
        const { value: speed } = this.ctx.source.speed;
        // A paused match stands almost still, but nothing has got more time by that.
        if (dt > 0 && speed > 0.1) {
            this.rate = speed * TICKS_PER_SECOND;
        }
        const { vehicles, buildings, aircraft, infantry } = this.world.scan;
        this.findOlder(vehicles);
        this.findOlder(buildings);
        this.findOlder(aircraft);
        this.findOlder(infantry);
        for (const guard of this.guards.values()) {
            if (!this.keep(guard, dt)) {
                this.release(guard);
                this.guards.delete(guard.thing);
            }
        }
    }
    /** Dark red light around everything that is protected. */
    light(lamps: LampSink): void {
        for (const { figure, shell, isInView } of this.guards.values()) {
            if (figure && shell && isInView && shell.shed < 1 && shell.rise > shell.low) {
                const { x, y, z } = middleOf(figure, middle), { side, height } = halfOf(figure);
                lamps.add(x, y + height * 0.7 + 30, z, 190 + side * 1.7, shell.pale > 0.5 ? PALE : RED, (0.07 + 0.34 * shell.light) * (1 - shell.shed));
            }
        }
    }
    dispose(): void {
        this.guards.forEach((guard) => this.release(guard));
        this.guards.clear();
        ironclad.clear();
    }
    /** Somebody who was protected before he came into the picture, or before the view changed. */
    private findOlder(things: readonly any[]): void {
        for (const thing of things) {
            if (!this.guards.has(thing) && thing.invulnerableTrait?.isActive()) {
                this.cover(thing, -CLOSING);
            }
        }
    }
    /** @returns False when it is over */
    private keep(guard: Guard, dt: number): boolean {
        const { thing } = guard;
        if (!thing.isSpawned) {
            // It may be inside of something else for a while.
            this.release(guard);
            guard.away += dt;
            return !thing.isDestroyed && ticksLeft(thing) > 0 && guard.away < FORGOTTEN;
        }
        guard.away = 0;
        const left = ticksLeft(thing);
        guard.left = left;
        guard.age += dt;
        guard.ripple += dt;
        guard.flare *= Math.exp(-dt * 3.2);
        if (left <= 0 && guard.age > CLOSING && guard.gone === undefined) {
            guard.gone = 0;
            this.onShed?.(guard);
        }
        const figure = this.ctx.models.find(thing);
        if (figure !== guard.figure || !guard.shell) {
            this.release(guard);
            guard.figure = figure;
            guard.shell = figure && createShell(figure);
        }
        const { shell } = guard;
        if (!figure || !shell || guard.age <= 0) {
            // Iron that nobody sees comes off at once, else it would do so whenever the 3D view is switched on again.
            return guard.gone === undefined;
        }
        if ((figure as Traveller).phase) {
            // On its way through time it has no iron, which closes once more as soon as it is there.
            guard.age = 0;
            figure.iron = undefined;
            guard.isInView = false;
            return left > 0;
        }
        figure.iron = shell;
        guard.isInView = this.isSeen(figure);
        shell.close(Math.min(1, guard.age / CLOSING));
        const seconds = left / this.rate, number = thing.id ?? 0;
        const breath = 0.5 + 0.5 * Math.sin((this.time / BREATH + hash(number, 3)) * Math.PI * 2);
        let light = 0.42 + 0.38 * breath;
        shell.pale = 0;
        if (seconds < WARNING) {
            // It fails more and more often, and what is left of its light turns pale.
            const share = 1 - seconds / WARNING, beat = Math.floor(this.time * (5 + 9 * share));
            light = hash(beat, number, 7) < 0.28 + 0.4 * share ? 0.04 : 0.45 + 0.55 * hash(beat, number, 8);
            shell.pale = smooth(0.1, 0.75, share) * 0.98;
        }
        shell.light = Math.min(1, light + guard.flare);
        shell.wave = Math.min(1, guard.ripple / 0.55);
        ironclad.set(thing, guard.age > HARD * CLOSING && guard.gone === undefined);
        if (guard.gone !== undefined) {
            guard.gone += dt;
            shell.shed = Math.min(1, guard.gone / SHEDDING);
            return guard.gone < SHEDDING;
        }
        if (guard.isInView) {
            this.sing(guard, 1 - Math.min(1, seconds / WARNING), dt);
            this.steam(figure, dt);
        }
        return true;
    }
    /**
     * It drones as long as it holds, and cracks ever more often when it does not hold much longer.
     * @param end 0..1 in the last seconds
     */
    private sing({ thing, figure, shell, age, flare }: Guard, end: number, dt: number): void {
        const { signals, random } = this.ctx, { x, y, z } = middleOf(figure!, middle), number = thing.id ?? 0;
        ironHum.add("ironDrone", x, y, z, smooth(0.2, 1.2, age) * (0.5 + 0.3 * shell!.light + 0.6 * flare), (0.94 + 0.12 * hash(number, 5)) * (1 - 0.2 * end * end));
        if (end > 0 && random.chance(1 - Math.exp(-dt * CRACKS * end))) {
            signals.iron.emit({ x, y, z, kind: "crack", strength: 0.2 + 0.25 * end });
        }
    }
    /** What falls on it from the sky boils away. */
    private steam(figure: Figure, dt: number): void {
        const { weather: { rain, snowfall }, random, particles, kit, palette, signals } = this.ctx, wet = Math.max(rain, 0.6 * snowfall);
        if (wet < 0.04) {
            return;
        }
        for (let i = this.ctx.amount(WISPS * wet * Math.min(4, halfOf(figure).side / 110) * dt); i > 0; i--) {
            if (pickPlace(figure, random, place, out) && out.y > 0.25) {
                const { x, y, z } = place;
                particles.spawn(kit.steam, x, y + 3, z, random.spread(14), random.range(20, 60), random.spread(14), WISP, palette.row("steam"));
                if (random.chance(HISSES)) {
                    signals.iron.emit({ x, y, z, kind: "hiss", strength: 0.3 + 0.3 * wet });
                }
            }
        }
    }
    private isSeen(figure: Figure | undefined): boolean {
        return !!figure?.isInView && this.world.isRevealed(figure.place.x, figure.place.z);
    }
    private release(guard: Guard): void {
        if (guard.figure?.iron === guard.shell && guard.figure) {
            guard.figure.iron = undefined;
        }
        guard.figure = guard.shell = undefined;
        guard.isInView = false;
        ironclad.set(guard.thing, false);
    }
}
function createShell({ model: { def: { bounds: [x0, y0, z0, x1, y1, z1] } }, scale }: Figure): IronShell {
    const size = Math.max(x1 - x0, y1 - y0, z1 - z0) * scale;
    return new IronShell(y0, y1, Math.round(Math.min(PLATE.most, Math.max(PLATE.least, size * PLATE.share))));
}
export function ticksLeft(thing: any): number {
    const trait = thing.invulnerableTrait;
    return trait?.isActive() ? Math.max(1, trait.timer?.getTicksLeft?.() ?? 1) : 0;
}
