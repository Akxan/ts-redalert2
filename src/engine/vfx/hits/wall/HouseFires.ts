import * as THREE from "three";
import type { Figure } from "@/engine/view3d/model/Figure";
import { approachLight, FIRE_SHINE, waver } from "../../core/fireLight";
import { Condition, MarkKind, type HitMark, type TargetState } from "../HitState";
import type { HitTools } from "../HitTools";
import type { HitTarget } from "../matchTypes";
/** Fires of one building at the same time, by its condition. */
const MOST_FIRES = [0, 0, 1, 3] as const;
/** World units between two of them. */
const APART = 80;
/** Share of its full size that a fire gains and loses per second. */
const GROWTH = 0.3;
const DYING = 0.16;
/** Per second at a full fire. */
const FLAMES = 15;
const SMOKE = 4.5;
const EMBERS = 2.4;
const STEAM = 3;
/** So many fires of a house light up what is around them, and at a strength of one over this they are as bright as they get. */
const MOST_LIT = 2;
const BRIGHTENING = 1.6;
/** Seconds between two looks for new fires, and between two calls to everybody who listens for fires. */
const LOOK = 0.8;
const CRACKLING = 9;
/** Size of the fire for those who listen, 1 = a tank: smaller ones do not roar when they are lit. */
const LIT = 0.7;
const GOES_ON = 0.42;
/** What a fire needs: a hole into the rooms, or something that was set alight. */
const FUEL: Partial<Record<MarkKind, number>> = { [MarkKind.Gap]: 2, [MarkKind.Hole]: 1.6, [MarkKind.Scorch]: 1, [MarkKind.Blister]: 0.8 };
interface Fire {
    /** Left out for the places that the model has for its fires: nobody has seen what set the house alight. */
    readonly mark?: HitMark;
    readonly place: THREE.Vector3;
    readonly out: THREE.Vector3;
    /** 0 to 1. */
    size: number;
    isFed: boolean;
    called: number;
    /** What it gives to what is around it, 1 = a lamp. */
    light: number;
    /** Fires do not waver together. */
    readonly seed: number;
}
interface Hearth {
    readonly fires: Fire[];
    look: number;
}
/** A house burns where it was hit, in the 3D view, and as long as it is not repaired. */
export class HouseFires {
    private readonly hearths = new WeakMap<TargetState, Hearth>();
    constructor(private readonly tools: HitTools) { }
    /** Call it once per frame. */
    update(target: HitTarget, figure: Figure, state: TargetState, dt: number): void {
        let hearth = this.hearths.get(state);
        if (!hearth) {
            if (state.condition < Condition.Damaged) {
                return;
            }
            this.hearths.set(state, (hearth = { fires: [], look: 0 }));
        }
        hearth.look -= dt;
        if (hearth.look <= 0) {
            hearth.look = LOOK;
            this.feed(figure, state, hearth.fires);
        }
        const { fires } = hearth;
        for (let i = fires.length - 1; i >= 0; i--) {
            const fire = fires[i];
            fire.size = Math.min(1, fire.size + dt * (fire.isFed ? GROWTH : -DYING));
            if (fire.size <= 0) {
                fires.splice(i, 1);
                continue;
            }
            const struck = fire.mark && this.tools.surfaces.show(target, fire.mark);
            if (struck) {
                fire.place.set(struck.x, struck.y, struck.z);
                fire.out.set(struck.outX, struck.outY, struck.outZ);
            }
            this.burn(fire, state.condition === Condition.Dying, dt, i < MOST_LIT);
        }
    }
    /** Chooses what goes on burning. */
    private feed(figure: Figure, { marks, condition }: TargetState, fires: Fire[]): void {
        const most = MOST_FIRES[condition], worth = ({ kind, size, matter, born }: HitMark) => matter === "earth" || matter === "leaf" ? 0 : (FUEL[kind] ?? 0) * size + born * 1e-4;
        for (const fire of fires) {
            fire.isFed = condition >= Condition.Damaged && (!fire.mark || marks.includes(fire.mark));
        }
        let left = most - fires.filter(({ isFed }) => isFed).length;
        const isFree = (x: number, y: number, z: number) => fires.every(({ mark, place }) => mark ? Math.hypot(mark.x - x, mark.y - y, mark.z - z) > APART : place.distanceTo({ x, y, z } as THREE.Vector3) > APART);
        for (const mark of left > 0 ? marks.filter((one) => worth(one) > 0.5).sort((a, b) => worth(b) - worth(a)) : []) {
            if (left > 0 && isFree(mark.x, mark.y, mark.z)) {
                left--;
                fires.push({ mark, place: new THREE.Vector3(), out: new THREE.Vector3(0, 1, 0), size: 0.05, isFed: true, called: 0, light: 0, seed: this.tools.ctx.random.next() * 9 });
            }
        }
        for (let i = 0; !fires.length && left > 0 && i < Math.min(most, figure.count("fire")); i++) {
            fires.push({ place: figure.locate("fire", new THREE.Vector3(), i)!, out: new THREE.Vector3(0, 1, 0), size: 0.05, isFed: true, called: 0, light: 0, seed: this.tools.ctx.random.next() * 9 });
        }
        while (left < 0) {
            // Half repaired: the smallest one goes out first.
            const least = fires.filter(({ isFed }) => isFed).sort((a, b) => a.size - b.size)[0];
            least.isFed = false;
            left++;
        }
    }
    private burn(fire: Fire, isDying: boolean, dt: number, isLit: boolean): void {
        const { ctx: { random, particles, kit, weather, signals, amount } } = this.tools, { place: { x, y, z }, out, size } = fire, wet = Math.max(weather.rain, weather.snowfall * 0.5), strength = size * (isDying ? 1 : 0.6);
        fire.called -= dt;
        if (fire.isFed && fire.called <= 0) {
            signals.fire.emit({ x: x + out.x * 20, y, z: z + out.z * 20, seconds: CRACKLING + 1, size: fire.called < -CRACKLING || size < 0.1 ? LIT : GOES_ON });
            fire.called = CRACKLING;
        }
        // Out of the opening and up along the wall.
        for (let n = amount(FLAMES * strength * (1 - 0.6 * wet) * dt); n > 0; n--) {
            particles.spawn(kit.flame, x + out.x * 8 + random.spread(15), y + random.range(-8, 12), z + out.z * 8 + random.spread(15), out.x * random.range(10, 45), random.range(40, 110), out.z * random.range(10, 45), 1, -1, 0.5 + 0.4 * strength);
        }
        for (let n = amount(SMOKE * strength * (1 - 0.4 * wet) * dt); n > 0; n--) {
            particles.spawn(kit.blackSmoke, x + out.x * 18 + random.spread(12), y + 38, z + out.z * 18 + random.spread(12), out.x * 35 + random.spread(14), random.range(150, 230), out.z * 35 + random.spread(14), 1, -1, 1.2);
        }
        for (let n = amount(EMBERS * strength * (1 - 0.8 * wet) * dt); n > 0; n--) {
            particles.spawn(kit.ember, x + out.x * 10 + random.spread(16), y + 20, z + out.z * 10 + random.spread(16), out.x * 50 + random.spread(50), random.range(90, 260), out.z * 50 + random.spread(50));
        }
        for (let n = amount(STEAM * wet * strength * dt); n > 0; n--) {
            particles.spawn(kit.steam, x + out.x * 12 + random.spread(20), y + 24, z + out.z * 12 + random.spread(20), out.x * 30, 90, out.z * 30);
        }
        // Light that is thrown anew by chance would make the ground in front of the house flicker.
        fire.light = approachLight(fire.light, isLit ? FIRE_SHINE * Math.min(1, strength * BRIGHTENING) : 0, dt);
        kit.glow(x + out.x * 26, y + 14, z + out.z * 26, 230 + 110 * strength, "fire", dt, fire.light * waver(this.tools.hits.now, fire.seed));
    }
}
