import { AMBER, BLUE, EARTH, FIRE, RED, SMOKE, SNOW, STEEL } from "./Palette";
import { LaneId } from "./Stage";
import type { World } from "./World";
export enum Grit {
    Spark = 0,
    Ember = 1,
    Clod = 2,
    Casing = 3,
    Drop = 4,
    Blood = 5,
    Arc = 6,
    Chip = 7,
    /** Tracer over the distant city. */
    Flak = 8
}
interface GritLook {
    /** Colours from young to old. */
    readonly colors: Uint8Array;
    readonly gravity: number;
    readonly drag: number;
    /** Share of the speed kept after hitting the ground, 0 = stays or ends there. */
    readonly bounce: number;
    readonly glow: boolean;
    /** Draws the way since the last step as well. */
    readonly streak: boolean;
    /** Ends when it reaches the ground. */
    readonly dies: boolean;
    readonly wind: number;
}
const colors = (...list: number[]): Uint8Array => Uint8Array.from(list);
const LOOKS: readonly GritLook[] = [
    { colors: colors(FIRE + 6, FIRE + 5, FIRE + 5, FIRE + 4, FIRE + 3, FIRE + 2, FIRE + 1), gravity: 150, drag: 0.9, bounce: 0.35, glow: true, streak: true, dies: false, wind: 0 },
    { colors: colors(FIRE + 5, FIRE + 4, FIRE + 3, FIRE + 3, FIRE + 2, FIRE + 1), gravity: -14, drag: 1.4, bounce: 0, glow: true, streak: false, dies: false, wind: 1 },
    { colors: colors(EARTH + 1, EARTH + 2, EARTH + 1, EARTH), gravity: 190, drag: 0.3, bounce: 0.22, glow: false, streak: false, dies: false, wind: 0 },
    { colors: colors(AMBER + 4, AMBER + 3, AMBER + 3, AMBER + 2), gravity: 200, drag: 0.2, bounce: 0.42, glow: false, streak: false, dies: false, wind: 0 },
    { colors: colors(SNOW + 3, BLUE + 5, SNOW + 1), gravity: 150, drag: 0.2, bounce: 0, glow: false, streak: false, dies: true, wind: 0 },
    { colors: colors(RED + 3, RED + 2, RED + 2), gravity: 170, drag: 0.3, bounce: 0, glow: false, streak: false, dies: true, wind: 0 },
    { colors: colors(SNOW + 4, BLUE + 5, BLUE + 5, BLUE + 4, BLUE + 3), gravity: 90, drag: 1.2, bounce: 0.3, glow: true, streak: true, dies: false, wind: 0 },
    { colors: colors(SMOKE + 5, SMOKE + 4, SMOKE + 3, STEEL), gravity: 180, drag: 0.2, bounce: 0.28, glow: false, streak: false, dies: false, wind: 0 },
    { colors: colors(AMBER + 5, AMBER + 4, AMBER + 3, AMBER + 3, FIRE + 3, FIRE + 2), gravity: 26, drag: 0, bounce: 0, glow: true, streak: false, dies: true, wind: 0 },
];
/** Single pixels with simple physics: sparks, dirt, casings, drops. The pool never grows. */
export class Particles {
    private readonly x: Float32Array;
    private readonly y: Float32Array;
    private readonly vx: Float32Array;
    private readonly vy: Float32Array;
    private readonly age: Float32Array;
    private readonly life: Float32Array;
    private readonly floor: Float32Array;
    private readonly kind: Uint8Array;
    private readonly lane: Uint8Array;
    private readonly size: Uint8Array;
    private count = 0;
    constructor(private readonly world: World, readonly capacity: number) {
        this.x = new Float32Array(capacity);
        this.y = new Float32Array(capacity);
        this.vx = new Float32Array(capacity);
        this.vy = new Float32Array(capacity);
        this.age = new Float32Array(capacity);
        this.life = new Float32Array(capacity);
        this.floor = new Float32Array(capacity);
        this.kind = new Uint8Array(capacity);
        this.lane = new Uint8Array(capacity);
        this.size = new Uint8Array(capacity);
    }
    get active(): number {
        return this.count;
    }
    clear(): void {
        this.count = 0;
    }
    add(kind: Grit, lane: LaneId, x: number, y: number, vx: number, vy: number, life: number, floor: number, size: number = 1): void {
        if (this.count >= this.capacity) {
            return;
        }
        const i = this.count++;
        this.x[i] = x;
        this.y[i] = y;
        this.vx[i] = vx;
        this.vy[i] = vy;
        this.age[i] = 0;
        this.life[i] = life;
        this.floor[i] = floor;
        this.kind[i] = kind;
        this.lane[i] = lane;
        this.size[i] = size;
    }
    /** Throws a number of particles into a cone. Angles in radians, 0 points right, negative goes up. */
    burst(kind: Grit, lane: LaneId, x: number, y: number, full: number, angle: number, spread: number, minSpeed: number, maxSpeed: number, life: number, floor: number, size: number = 1): void {
        const { random } = this.world;
        for (let i = this.world.count(full); i > 0; i--) {
            const direction = angle + (random.next() + random.next() - 1) * spread;
            const speed = random.range(minSpeed, maxSpeed);
            this.add(kind, lane, x, y, Math.cos(direction) * speed, Math.sin(direction) * speed, life * random.range(0.5, 1), floor, size > 1 && random.chance(0.4) ? size : 1);
        }
    }
    private remove(i: number): void {
        const last = --this.count;
        if (i !== last) {
            this.x[i] = this.x[last];
            this.y[i] = this.y[last];
            this.vx[i] = this.vx[last];
            this.vy[i] = this.vy[last];
            this.age[i] = this.age[last];
            this.life[i] = this.life[last];
            this.floor[i] = this.floor[last];
            this.kind[i] = this.kind[last];
            this.lane[i] = this.lane[last];
            this.size[i] = this.size[last];
        }
    }
    update(dt: number): void {
        const { world, x, y, vx, vy, age, life, floor, kind } = this;
        for (let i = this.count - 1; i >= 0; i--) {
            age[i] += dt;
            if (age[i] >= life[i]) {
                this.remove(i);
                continue;
            }
            const look = LOOKS[kind[i]];
            const keep = 1 - look.drag * dt;
            vx[i] = vx[i] * keep + (look.wind ? (world.wind - vx[i]) * look.wind * dt : 0);
            vy[i] = vy[i] * keep + look.gravity * dt;
            x[i] += vx[i] * dt;
            y[i] += vy[i] * dt;
            if (y[i] >= floor[i] && vy[i] > 0) {
                if (look.dies) {
                    if (kind[i] === Grit.Blood && this.lane[i] >= LaneId.Back) {
                        world.ground.stain(x[i], floor[i], RED + 2);
                    }
                    this.remove(i);
                    continue;
                }
                y[i] = floor[i];
                if (vy[i] < 26) {
                    vy[i] = 0;
                    vx[i] *= 0.5;
                }
                else {
                    vy[i] *= -look.bounce;
                    vx[i] *= 0.6;
                }
            }
        }
    }
    draw(lane: LaneId): void {
        const { world, x, y, vx, vy, age, life, kind, size } = this;
        const { frame, shift, stage } = world;
        const bank = stage.lanes[lane].bank;
        for (let i = 0; i < this.count; i++) {
            if (this.lane[i] !== lane) {
                continue;
            }
            const look = LOOKS[kind[i]];
            const steps = look.colors.length;
            const color = look.colors[Math.min(steps - 1, Math.floor((age[i] / life[i]) * steps))];
            const px = Math.round(x[i]) - shift[lane];
            const py = Math.round(y[i]);
            if (look.glow) {
                frame.glow(px, py, color, bank);
                if (look.streak && Math.abs(vx[i]) + Math.abs(vy[i]) > 55) {
                    frame.glow(Math.round(x[i] - vx[i] * 0.018) - shift[lane], Math.round(y[i] - vy[i] * 0.018), color > FIRE && color <= FIRE + 6 ? color - 1 : color, bank);
                }
                continue;
            }
            frame.plot(px, py, color, bank);
            if (size[i] > 1) {
                // Casings tumble: lying and standing in turns.
                const flat = kind[i] !== Grit.Casing || (age[i] * 14) % 2 < 1;
                frame.plot(px + (flat ? 1 : 0), py + (flat ? 0 : -1), color, bank);
                if (size[i] > 2) {
                    frame.plot(px, py - 1, color, bank);
                    frame.plot(px + 1, py - 1, color, bank);
                }
            }
        }
    }
}
