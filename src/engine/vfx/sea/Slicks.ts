import { Film } from "../core/OpenWater";
import type { VfxContext } from "../core/VfxContext";
import type { Coastline } from "./Coastline";
import type { SeaFlow, Way } from "./SeaFlow";
/** A patch of liquid on the water. Many of them together make a cloud. */
export interface Slick {
    readonly film: Film;
    x: number;
    y: number;
    z: number;
    /** Own motion in world units per second, dies out quickly. */
    vx: number;
    vz: number;
    /** Radius in world units: now, in the beginning, and in still water at the end. */
    reach: number;
    start: number;
    wide: number;
    /** How much of the liquid there is, 1 covers the water completely while it is fresh. */
    ink: number;
    /** Direction in radians in which it is drawn out, and how much longer than wide it gets. */
    heading: number;
    stretch: number;
    age: number;
    life: number;
}
interface Habit {
    /** Seconds until most of the way out is done, and until it is gone. */
    spread: number;
    life: readonly [number, number];
    start: number;
    wide: readonly [number, number];
    ink: number;
    /** Patches for an amount of 1, and how far they lie apart. */
    patches: number;
    room: number;
}
const HABITS: Record<Film, Habit> = {
    [Film.Blood]: { spread: 13, life: [52, 92], start: 34, wide: [140, 280], ink: 1.9, patches: 6, room: 14 },
    [Film.Oil]: { spread: 20, life: [90, 170], start: 62, wide: [260, 460], ink: 1.7, patches: 3, room: 42 },
    [Film.Ink]: { spread: 5, life: [24, 44], start: 40, wide: [150, 280], ink: 1.9, patches: 5, room: 14 },
};
const FADE_SHARE = 0.4;
/** A patch that has to make room for a new one is gone within this time. */
const HURRY_SECONDS = 1.5;
/** Share of the limit that may still be there on its way out. */
const MOST_EXTRA = 0.25;
/** Share of its own speed that is left after a second. */
const CALMING = 0.35;
/** Fresh liquid goes into a patch as young as this and as near as this share of its radius. */
const FRESH_SECONDS = 5;
const NEAR = 0.6;
const MOST_INK = 2;
/** Rain makes everything thinner so many times faster. */
const RAIN = 1.4;
/** How fast the wake of a ship thins and spreads what it goes through. */
const TEAR = 1.1;
const TEAR_REACH = 70;
/** What a storm right above it does, compared with that. */
const BLOWN = 0.4;
const MOST_STRETCH = 2.4;
const STRETCH_SECONDS = 26;
const TURN_SECONDS = 6;
/** How much thinner a patch gets while it spreads: less than its surface says, or a wide cloud could not be seen. */
const THINNING = 1.1;
const TAU = Math.PI * 2;
/** Blood, oil and ink on open water: patches that spread, drift apart, are drawn out into streaks and fade. */
export class Slicks {
    readonly list: Slick[] = [];
    private way: Way = { x: 0, z: 0 };
    /** @param limit Patches at once */
    constructor(private ctx: VfxContext, private coast: Coastline, private flow: SeaFlow, public limit: number) { }
    spill(film: Film, x: number, z: number, amount: number, vx: number = 0, vz: number = 0): void {
        const { random } = this.ctx;
        const habit = HABITS[film];
        if (amount <= 0 || !this.coast.isWater(x, z) || this.refresh(film, x, z, amount)) {
            return;
        }
        const count = Math.max(1, Math.round(amount * habit.patches));
        // A large amount makes a wide cloud rather than a crowded one.
        const room = habit.room * Math.sqrt(count);
        for (let i = 0; i < count; i++) {
            const angle = random.next() * TAU;
            const out = i ? room * Math.sqrt(random.next()) : 0;
            const push = (8 + 22 * Math.sqrt(amount)) * random.range(0.2, 1);
            this.add({
                film, x: x + Math.cos(angle) * out, y: this.ctx.ground.mapY(x, z), z: z + Math.sin(angle) * out,
                vx: vx * random.range(0.5, 1) + Math.cos(angle) * push, vz: vz * random.range(0.5, 1) + Math.sin(angle) * push,
                reach: habit.start, start: habit.start, wide: random.range(...habit.wide) * Math.min(1, 0.55 + amount * 0.45),
                ink: habit.ink * Math.min(1, 0.45 + amount * 0.55), heading: random.next() * TAU, stretch: 1,
                age: -random.range(0, 0.5) * i, life: random.range(...habit.life) * Math.min(1, 0.6 + amount * 0.4),
            });
        }
    }
    update(dt: number): void {
        const { list } = this;
        let kept = 0;
        for (const slick of list) {
            this.move(slick, dt);
            if (slick.age < slick.life) {
                list[kept++] = slick;
            }
        }
        list.length = kept;
    }
    /** An explosion on the water drives everything away from it. */
    blast(x: number, z: number, power: number): void {
        const reach = 170 + 130 * Math.sqrt(power);
        for (const slick of this.list) {
            const dx = slick.x - x;
            const dz = slick.z - z;
            const distance = Math.hypot(dx, dz);
            if (distance < reach) {
                const speed = (190 * Math.sqrt(power) * (1 - distance / reach)) / (distance || 1);
                slick.vx += dx * speed;
                slick.vz += dz * speed;
            }
        }
    }
    clear(film: Film): void {
        const left = this.list.filter((slick) => slick.film !== film);
        this.list.splice(0, this.list.length, ...left);
    }
    private refresh(film: Film, x: number, z: number, amount: number): boolean {
        const habit = HABITS[film];
        const patch = this.list.find((slick) => slick.film === film && slick.age < FRESH_SECONDS && amount < 0.5 &&
            Math.hypot(slick.x - x, slick.z - z) < Math.max(slick.reach, habit.start) * NEAR);
        if (patch) {
            patch.ink = Math.min(MOST_INK, patch.ink + habit.ink * amount);
            patch.wide += habit.start * amount;
        }
        return !!patch;
    }
    private add(slick: Slick): void {
        const { list } = this;
        if (!this.coast.isWater(slick.x, slick.z)) {
            return;
        }
        if (list.length >= this.limit) {
            this.makeRoom(list.length + 1 - this.limit);
        }
        list.push(slick);
    }
    /** The oldest patches go, but only those of the liquid that there is most of: oil stays although much blood comes later. */
    private makeRoom(extra: number): void {
        const { list } = this;
        const counts = [0, 0, 0];
        list.forEach(({ film }) => counts[film]++);
        const film = counts.indexOf(Math.max(...counts));
        if (extra > this.limit * MOST_EXTRA) {
            list.splice(list.findIndex((slick) => slick.film === film), 1);
        }
        for (const slick of list) {
            if (slick.film === film && extra-- > 0) {
                slick.life = Math.min(slick.life, Math.max(0, slick.age) + HURRY_SECONDS);
            }
        }
    }
    private move(slick: Slick, dt: number): void {
        const { way, ctx: { weather } } = this;
        slick.age += dt * (1 + RAIN * weather.rain);
        if (slick.age <= 0) {
            return;
        }
        const blown = this.flow.carry(slick.x, slick.z, 0, way);
        const current = Math.hypot(way.x, way.z);
        const churn = Math.max(this.flow.stir(slick.x, slick.z, way), BLOWN * blown);
        const x = slick.x + (slick.vx + way.x) * dt;
        const z = slick.z + (slick.vz + way.z) * dt;
        if (this.coast.isWater(x, z)) {
            slick.x = x;
            slick.z = z;
        }
        else {
            slick.vx = slick.vz = 0;
        }
        const keep = Math.pow(CALMING, dt);
        slick.vx *= keep;
        slick.vz *= keep;
        const { spread } = HABITS[slick.film];
        slick.wide += churn * TEAR_REACH * dt;
        slick.ink *= Math.exp(-churn * TEAR * dt);
        slick.reach = slick.start + (slick.wide - slick.start) * (1 - Math.exp(-slick.age / spread));
        slick.stretch = Math.min(MOST_STRETCH, slick.stretch + (current / 12) * (dt / STRETCH_SECONDS));
        // The patch looks the same from both ends, so half a turn is no turn.
        const turn = Math.sin(2 * (Math.atan2(way.z, way.x) - slick.heading));
        slick.heading += turn * (dt / TURN_SECONDS);
    }
}
/** How thick the liquid is in the middle of a patch, 1 = nothing of the water shows. */
export function getThickness({ ink, start, reach, age, life }: Slick): number {
    const left = Math.min(1, (life - age) / (life * FADE_SHARE));
    return age <= 0 ? 0 : ink * Math.pow(start / reach, THINNING) * Math.max(0, left) * Math.min(1, age * 3 + 0.3);
}
