import { hash } from '@/engine/view3d/things/hash';
import { viewFrame } from '../../core/ViewFrame';
import type { VfxContext } from '../../core/VfxContext';
import { PixelStrokes } from '../../energy/PixelStrokes';
/** Strokes on all of the map at once, two for each piece of a fissure. */
const CAPACITY = 1600;
/** With the lines on the ground: after the pictures of the map, before all that stands on it. */
const ORDER = -0.45;
/** Pixels by which a fissure is in front of the picture of the rock it runs through. */
const NEARER = 14, NEARER_ROCK = 26;
/** Fissures of a wall for each stage, how far they run up or down as a share of its height, and their width in pixels. */
const FISSURES = [0, 3, 7, 12], REACH = [0, 0.4, 0.7, 1], WIDTHS = [0, 1, 1.4, 2.1];
/** The same for a boulder, whose fissures run out from a point on its side. */
const SPLITS = [0, 3, 5], SPLIT_WIDTHS = [0, 1, 1.9];
/** World units between two bends of a fissure, how far it bends aside, and how far behind the edge the land tears. */
const BEND = 34, ASIDE = 15, TORN = 26;
/** Radius and height of a boulder as its picture has it, in world units. */
const BOULDER = 74, BOULDER_HIGH = 86;
/** Stages per second at which fissures grow. */
const GROWTH = 2.6;
const DARK = [0x1f, 0x1a, 0x15], LIP = [0xb4, 0xa8, 0x92], LIP_COVERAGE = 0.45;
/** From, to, width, and at which stage it is there: the first stage goes from 0 to 1. */
const FLOATS = 8;
interface Fissures {
    readonly x: number;
    readonly z: number;
    /** Pieces of all fissures up to the stage it has reached, `FLOATS` for each. */
    lines: number[];
    nearer: number;
    stage: number;
    shown: number;
}
type Add = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, width: number, from: number) => void;
/** Fissures in rock for the classic view, whose cliffs and boulders are pictures. They stay until the rock falls. */
export class ClassicCracks {
    private readonly strokes = new PixelStrokes(CAPACITY, ORDER, true);
    private readonly rocks = new Map<number, Fissures>();
    private isStale = false;
    private light = -1;
    constructor(private readonly ctx: VfxContext) {
        ctx.root.add(this.strokes.mesh);
    }
    /**
     * @param rx The cell above the wall
     * @param outX Way out of the wall, one of its parts is 0
     */
    wall(rx: number, ry: number, outX: number, outZ: number, low: number, top: number, stage: number): void {
        const x = (rx + 0.5 + outX * 0.5) * 256 + outX * 3, z = (ry + 0.5 + outZ * 0.5) * 256 + outZ * 3, high = top - low;
        this.keep(this.keyOf(rx, ry, outX > 0 ? 1 : outZ > 0 ? 2 : outX < 0 ? 3 : 4), x, z, stage, NEARER, (add) => {
            const at = (along: number, up: number) => [x - outZ * along, low + up, z + outX * along] as const;
            // The other walls turn their back to the viewer, only the torn edge of the land shows.
            for (let n = 0; n < (outX + outZ > 0 ? FISSURES[stage] : 0); n++) {
                const luck = (kind: number) => hash(rx * 5 + outX, ry * 5 + outZ, n * 64 + kind), since = FISSURES.findIndex((count) => count > n), way = luck(0) < 0.65 ? -1 : 1;
                let along = (luck(1) - 0.5) * 230, up = high * (way < 0 ? 0.55 + 0.42 * luck(2) : 0.06 + 0.4 * luck(2));
                const pieces = Math.max(2, Math.round(high * REACH[stage] * (0.5 + 0.5 * luck(3)) / BEND)), lean = (luck(4) - 0.5) * 16;
                for (let i = 0; i < pieces; i++) {
                    const nextUp = up + way * BEND * (0.7 + 0.6 * luck(5 + i * 3)), next = Math.max(-126, Math.min(126, along + lean + (luck(6 + i * 3) - 0.5) * 2 * ASIDE));
                    if (nextUp < 3 || nextUp > high - 2) {
                        break;
                    }
                    const width = WIDTHS[stage + 1 - since] * (1 - 0.5 * i / pieces);
                    add(...at(along, up), ...at(next, nextUp), width, since - 1 + i / pieces);
                    // Some of them fork.
                    if (stage > 1 && luck(7 + i * 3) < 0.28) {
                        add(...at(next, nextUp), ...at(next + (luck(40 + i) < 0.5 ? -1 : 1) * 24, nextUp + way * 16), 1, since - 0.5);
                    }
                    along = next;
                    up = nextUp;
                }
            }
            if (stage > 2) {
                // The land above tears off right behind the edge.
                for (let along = -128, back = TORN; along < 128; along += 32) {
                    const next = TORN * (0.6 + 0.9 * hash(rx * 9 + along, ry, 31));
                    add(x - outZ * along - outX * back, top + 2, z + outX * along - outZ * back, x - outZ * (along + 32) - outX * next, top + 2, z + outX * (along + 32) - outZ * next, 1.8, 2);
                    back = next;
                }
            }
        });
    }
    /** @param y Of the ground it lies on */
    boulder(rx: number, ry: number, y: number, stage: number): void {
        const x = (rx + 0.5) * 256, z = (ry + 0.5) * 256;
        // Its picture has one side: the one to the viewer, half to the right along x and half to the left along z.
        const at = (right: number, up: number) => {
            const out = Math.sqrt(Math.max(0, 1 - right * right)) * 0.7;
            return [x + (right * 0.707 + out * 0.707) * BOULDER, y + up * BOULDER_HIGH, z + (out * 0.707 - right * 0.707) * BOULDER] as const;
        };
        this.keep(this.keyOf(rx, ry, 0), x, z, stage, NEARER_ROCK, (add) => {
            const midRight = (hash(rx, ry, 2) - 0.5) * 0.5, midUp = 0.5 + 0.25 * hash(rx, ry, 3), turn = hash(rx, ry, 4) * 6.28;
            for (let n = 0; n < SPLITS[stage]; n++) {
                const since = n < SPLITS[1] ? 1 : 2, angle = turn + (n < SPLITS[1] ? n * 2.1 : (n - 3) * 2.6 + 1) + hash(rx, ry, 10 + n) * 0.6;
                let right = midRight, up = midUp;
                for (let i = 0; i < 4; i++) {
                    const bent = angle + (hash(rx, ry, 20 + n * 8 + i) - 0.5) * 1.1, nextRight = right + Math.cos(bent) * 0.24, nextUp = up + Math.sin(bent) * 0.24;
                    if (Math.hypot(nextRight, (nextUp - 0.42) * 1.6) > 0.86) {
                        break;
                    }
                    add(...at(right, up), ...at(nextRight, nextUp), SPLIT_WIDTHS[stage + 1 - since] * (1 - 0.12 * i), since - 1 + i / 4);
                    right = nextRight;
                    up = nextUp;
                }
            }
        });
    }
    /** Rocky ground tears around the middle of its cell. */
    floor(rx: number, ry: number, stage: number): void {
        const x = (rx + 0.5) * 256, z = (ry + 0.5) * 256, { ground } = this.ctx;
        this.keep(this.keyOf(rx, ry, 0), x, z, stage, 3, (add) => {
            for (let n = 0; n < 3 + 2 * stage; n++) {
                const angle = n * 2.4 + hash(rx, ry, n), since = n < 5 ? 0 : 1;
                for (let i = 0, px = x, pz = z; i < 3; i++) {
                    const bent = angle + (hash(rx, ry, 30 + n * 4 + i) - 0.5) * 1.2, nx = px + Math.cos(bent) * 38, nz = pz + Math.sin(bent) * 38;
                    add(px, ground.groundY(px, pz) + 2, pz, nx, ground.groundY(nx, nz) + 2, nz, i ? 1 : 1.6, since + i / 3);
                    px = nx;
                    pz = nz;
                }
            }
        });
    }
    /** The rock on a cell or the walls around it have gone. */
    remove(rx: number, ry: number): void {
        for (let side = 0; side < 5; side++) {
            this.isStale = this.rocks.delete(this.keyOf(rx, ry, side)) || this.isStale;
        }
    }
    update(dt: number): void {
        const { rocks, strokes, ctx: { light } } = this, isClassic = viewFrame.isClassic && !viewFrame.isSolid;
        if (!isClassic) {
            // The 3D view paints its rock itself.
            strokes.mesh.visible = false;
            this.isStale = rocks.size > 0;
            return;
        }
        for (const rock of rocks.values()) {
            if (rock.shown < rock.stage) {
                rock.shown = Math.min(rock.stage, rock.shown + dt * GROWTH);
                this.isStale = this.isStale || dt > 0;
            }
        }
        if (this.isStale || (rocks.size && this.light !== light.version)) {
            this.isStale = false;
            this.light = light.version;
            this.draw();
        }
    }
    clear(): void {
        this.isStale = this.rocks.size > 0;
        this.rocks.clear();
    }
    dispose(): void {
        this.rocks.clear();
        this.strokes.mesh.removeFromParent();
        this.strokes.dispose();
    }
    private keep(key: number, x: number, z: number, stage: number, nearer: number, trace: (add: Add) => void): void {
        const lines: number[] = [], old = this.rocks.get(key);
        if (stage < 1 || (old && old.stage >= stage)) {
            return;
        }
        trace((...line) => lines.push(...line));
        this.rocks.set(key, { x, z, lines, nearer, stage, shown: old?.shown ?? 0 });
    }
    private draw(): void {
        const { strokes, ctx: { light } } = this;
        strokes.begin();
        for (const { x, z, lines, nearer, shown } of this.rocks.values()) {
            const tint = light.tintAt(x, z), dark = mixed(DARK, tint), lip = mixed(LIP, tint);
            for (let i = 0; i < lines.length; i += FLOATS) {
                if (lines[i + 7] < shown) {
                    const x0 = lines[i], y0 = lines[i + 1], z0 = lines[i + 2], x1 = lines[i + 3], y1 = lines[i + 4], z1 = lines[i + 5], width = lines[i + 6];
                    // The right lip of a wide fissure catches the light.
                    if (width > 1.2) {
                        strokes.add(x0 + 7, y0, z0 - 7, x1 + 7, y1, z1 - 7, 1, lip, LIP_COVERAGE, nearer);
                    }
                    strokes.add(x0, y0, z0, x1, y1, z1, width, dark, 1, nearer + 1);
                }
            }
        }
        strokes.end();
    }
    private keyOf(rx: number, ry: number, side: number): number {
        return (rx + ry * this.ctx.ground.width) * 5 + side;
    }
}
/** @param tint As the light grid has it, 128 is neutral */
function mixed([red, green, blue]: readonly number[], tint: number): number {
    const part = (value: number, shift: number) => Math.min(255, value * ((tint >> shift) & 255) >> 7) << 16 - shift;
    return part(red, 0) | part(green, 8) | part(blue, 16);
}
