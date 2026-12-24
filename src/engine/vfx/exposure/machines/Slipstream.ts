import { Surface } from "../../core/GroundModel";
import { Detail } from "../Elements";
import type { ExposureKit } from "../ExposureKit";
import { STREAM_LENGTH, STREAM_PIECES } from "../exposureSprites";
import type { Craft } from "./Craft";
/** Pressure of the wind at which one sees it stream around a hull. */
const VISIBLE = 0.14;
/** Threads of air around one hull, each is a chain of pieces that bends with the stream. */
const THREADS = 6;
/** Share of the speed of the wind, a thread that passes a hull in one frame could not be seen. */
const PACE = 0.7;
/** Way of a thread in front of and behind the hull, in world units and as a share of its reach. */
const LEAD = 70;
const REACH = 1.9;
const PAUSE = [0.02, 0.5] as const;
/** How far the air makes way for the hull, as a share of its width, and how slowly it closes behind it. */
const PARTING = 1.12;
const CLOSING = [1.1, 0.24] as const;
/** Dust and spray are thin, flakes can be seen better. */
const HAZE_COVERAGE = 0.7;
const FLAKE_COVERAGE = 0.9;
/** Leaves and flakes in the two eddies behind a hull. */
const DANCERS = 4;
const SETTLE_SECONDS = 1.4;
interface Thread {
    /** -1 = in front of the hull, 1 = behind it, more = waits for its next turn. */
    way: number;
    side: number;
    height: number;
    pace: number;
    pause: number;
    shape: number;
}
/**
 * Air that streams around a hull with all it carries, and the calm behind it where leaves turn in circles. Drawn threads,
 * for the classic view only: in the 3D view one sees what the wind really carries.
 */
export class Slipstream {
    private strength = 0;
    private angle: number;
    private readonly hasLeaves: boolean;
    private readonly threads: Thread[];
    /** What the air carries here. */
    private row = 0;
    private coverage = 1;
    constructor(private readonly kit: ExposureKit, { random }: Craft) {
        this.angle = random.range(0, Math.PI * 2);
        this.hasLeaves = random.chance(0.6);
        this.threads = Array.from({ length: THREADS }, () => ({ way: 2, side: 0, height: 0, pace: 1, pause: random.next(), shape: 0 }));
    }
    update(craft: Craft): void {
        const { dt, detail } = this.kit.elements;
        const { pressure } = craft;
        const wanted = pressure > VISIBLE ? Math.min(1, (pressure - VISIBLE) * 2.4) : 0;
        this.strength += (wanted - this.strength) * (1 - Math.exp(-dt / SETTLE_SECONDS));
        if (this.strength < 0.05 || this.kit.isSolid) {
            return;
        }
        this.stream(craft, dt);
        if (detail === Detail.Rich && this.hasLeaves) {
            this.dance(craft, dt);
        }
    }
    private stream(craft: Craft, dt: number): void {
        const { kit, strength, threads } = this;
        const { random } = kit.ctx;
        const { windX, windZ, airSpeed } = craft;
        const length = getReach(craft, windX, windZ);
        const way = length * REACH + LEAD;
        const { view } = kit.ctx;
        const step = STREAM_LENGTH / Math.max(0.05, Math.hypot(view.toScreenX(windX, windZ), view.toScreenY(windX, 0, windZ)));
        const count = Math.ceil(kit.ctx.amount(THREADS) * strength);
        this.fill(craft);
        for (let i = 0; i < Math.min(count, threads.length); i++) {
            const thread = threads[i];
            if (thread.way > 1) {
                thread.pause -= dt;
                if (thread.pause > 0) {
                    continue;
                }
                Object.assign(thread, {
                    way: -1, side: random.sign() * random.range(0.05, 1.25), height: random.next() ** 2, pace: random.range(0.75, 1.2),
                    pause: random.range(...PAUSE), shape: random.int(0, kit.sprites.stream.variants - 1),
                });
            }
            thread.way += (airSpeed * PACE * thread.pace * dt) / way;
            this.showThread(craft, thread, length, way, step);
        }
    }
    /** @param step World units from one piece of the chain to the next */
    private showThread(craft: Craft, { way, side, height, shape }: Thread, length: number, reach: number, step: number): void {
        const { kit } = this;
        const { x, y, z, windX, windZ, profile } = craft;
        const width = getReach(craft, -windZ, windX);
        for (let piece = 0; piece < STREAM_PIECES; piece++) {
            const along = way * reach - piece * step;
            if (along < -reach) {
                return;
            }
            const across = getOffset(along / length, side, width);
            const slope = (getOffset((along + 8) / length, side, width) - across) / 8;
            const turn = kit.elements.turnOf(windX - windZ * slope, windZ + windX * slope);
            kit.draw(kit.sprites.stream, shape * STREAM_PIECES + piece, this.row,
                x + windX * along - windZ * across, y + 5 + height * profile.top * 1.1, z + windZ * along + windX * across, turn, false, this.coverage, 4);
        }
    }
    private fill({ x, y, z }: Craft): void {
        const { elements, rows, ctx: { ground } } = this.kit;
        const surface = ground.surfaceAt(x, z, y);
        const isSnowy = elements.snowfall > 0.05 || surface === Surface.Snow;
        this.row = isSnowy ? rows.snow : elements.rain > 0.05 ? rows.steam : surface === Surface.Sand ? rows.sand : rows.dust;
        this.coverage = isSnowy ? FLAKE_COVERAGE : HAZE_COVERAGE;
    }
    private dance(craft: Craft, dt: number): void {
        const { kit, strength } = this;
        const { elements, ctx: { ground }, sprites, rows } = kit;
        const { windX, windZ, x, y, z, id } = craft;
        if (ground.isWater(x, z, y) || elements.rain > 0.5) {
            return;
        }
        const isSnowy = this.isSnowy(craft) || elements.snowfall > 0.05;
        this.angle += dt * (3.8 + craft.pressure * 4);
        const back = getReach(craft, windX, windZ) + 46;
        const half = getReach(craft, -windZ, windX) * 0.55;
        for (let i = 0; i < DANCERS; i++) {
            // The two eddies turn against each other.
            const eddy = i % 2 === 0 ? 1 : -1;
            const angle = eddy * this.angle * (1 + i * 0.07) + i * 1.9;
            const out = 20 + ((i * 11 + id * 5) % 17) + Math.sin(this.angle * 0.43 + i) * 9;
            const along = back + Math.cos(angle) * out;
            const across = eddy * half + Math.sin(angle) * out;
            const px = x + windX * along - windZ * across;
            const pz = z + windZ * along + windX * across;
            const py = ground.floorY(px, pz, y) + 8 + (0.5 + 0.5 * Math.sin(this.angle * 0.7 + i * 1.9)) * 58 * strength;
            if (isSnowy) {
                kit.draw(sprites.lump, (id + i) % 3, rows.snow, px, py, pz, 0, false, strength);
            }
            else {
                const frame = Math.floor(this.angle * 2.2 + i) % sprites.leaf.frames;
                kit.draw(sprites.leaf, ((id + i) % sprites.leaf.variants) * sprites.leaf.frames + frame, rows.master, px, py, pz, angle, false, strength);
            }
        }
    }
    private isSnowy({ x, y, z }: Craft): boolean {
        return this.kit.ctx.ground.surfaceAt(x, z, y) === Surface.Snow;
    }
}
/** How far beside the middle a stream line is. `along` counts in lengths of the hull from its centre. */
function getOffset(along: number, side: number, width: number): number {
    const free = side * width;
    const parting = width * PARTING * Math.exp(-along * along * CLOSING[along < 0 ? 0 : 1]);
    return Math.sign(side) * Math.sqrt(free * free + parting * parting);
}
/** World units from the centre of a hull to its edge in this direction. */
function getReach({ mover: { dirX, dirZ }, profile: { front, rear, side } }: Craft, x: number, z: number): number {
    return Math.abs(x * dirX + z * dirZ) * (front + rear) * 0.5 + Math.abs(x * dirZ - z * dirX) * side;
}
