import type { Bitmap } from "./Bitmap";
import { FIRE } from "./Palette";
import type { LaneId } from "./Stage";
import { PuffKind } from "./sprites/PuffArt";
import type { Puffs } from "./Puffs";
import type { World } from "./World";
/** Pieces with fewer pixels, or slower ones, make no noise. */
const LOUD_PIXELS = 30;
const LOUD_SPEED = 55;
interface Piece {
    art: Bitmap | undefined;
    lane: LaneId;
    x: number;
    y: number;
    vx: number;
    vy: number;
    angle: number;
    spin: number;
    floor: number;
    age: number;
    life: number;
    /** Seconds until the next puff of its trail, negative = no trail. */
    trail: number;
    resting: boolean;
}
/** Torn-off parts: they fly, tumble, bounce, come to rest and finally sink away. */
export class Debris {
    private readonly pieces: Piece[];
    private next = 0;
    constructor(private readonly world: World, private readonly puffs: Puffs, capacity: number) {
        this.pieces = Array.from({ length: capacity }, () => ({
            art: undefined, lane: 0, x: 0, y: 0, vx: 0, vy: 0, angle: 0, spin: 0, floor: 0, age: 0, life: 0, trail: -1, resting: false,
        }));
    }
    clear(): void {
        this.pieces.forEach((piece) => {
            piece.art = undefined;
        });
    }
    throw(art: Bitmap, lane: LaneId, x: number, y: number, vx: number, vy: number, floor: number, smoking: boolean): void {
        const { random } = this.world;
        const piece = this.pieces[this.next];
        this.next = (this.next + 1) % this.pieces.length;
        piece.art = art;
        piece.lane = lane;
        piece.x = x;
        piece.y = y;
        piece.vx = vx;
        piece.vy = vy;
        piece.angle = random.range(0, 6);
        piece.spin = random.range(5, 15) * random.sign();
        piece.floor = floor - Math.max(1, Math.round(Math.min(art.width, art.height) / 2)) + 1;
        piece.age = 0;
        piece.life = random.range(9, 16);
        piece.trail = smoking ? 0.02 : -1;
        piece.resting = false;
    }
    update(dt: number): void {
        const { random, wind } = this.world;
        for (let n = 0; n < this.pieces.length; n++) {
            const piece = this.pieces[n];
            if (!piece.art) {
                continue;
            }
            piece.age += dt;
            if (piece.age > piece.life) {
                piece.art = undefined;
                continue;
            }
            if (piece.trail >= 0 && (piece.trail -= dt) < 0) {
                piece.trail = piece.resting ? (piece.age > 5 ? -1 : 0.35) : 0.035;
                this.puffs.add(piece.resting ? PuffKind.Soot : PuffKind.Fire, piece.lane, piece.x, piece.y, piece.vx * 0.1 + wind * 0.1, piece.resting ? -11 : -4, 1, piece.resting ? 3 : 2.4, piece.resting ? 1.3 : 0.55);
            }
            if (piece.resting) {
                continue;
            }
            piece.vy += 190 * dt;
            piece.x += piece.vx * dt;
            piece.y += piece.vy * dt;
            piece.angle += piece.spin * dt;
            if (piece.y >= piece.floor && piece.vy > 0) {
                piece.y = piece.floor;
                if (piece.vy < 34) {
                    piece.resting = true;
                    // Long parts end up lying flat.
                    piece.angle = piece.art.width > piece.art.height * 1.5 ? Math.round(piece.angle / Math.PI) * Math.PI : piece.angle;
                    continue;
                }
                const pixels = piece.art.width * piece.art.height;
                if (pixels > LOUD_PIXELS && piece.vy > LOUD_SPEED) {
                    this.world.tell("debris", piece.lane, piece.x, Math.min(1, pixels / 160) * Math.min(1, piece.vy / 140));
                }
                piece.vy *= -0.38;
                piece.vx *= 0.62;
                piece.spin *= random.range(-0.7, 0.8);
            }
        }
    }
    draw(lane: LaneId): void {
        const { world } = this;
        const bank = world.stage.lanes[lane].bank;
        for (let n = 0; n < this.pieces.length; n++) {
            const piece = this.pieces[n];
            if (!piece.art || piece.lane !== lane) {
                continue;
            }
            const x = world.toScreen(piece.x, lane);
            // At the end of its life a part sinks into the mud row by row.
            const sink = Math.max(0, piece.age - piece.life + 1) * piece.art.height;
            world.frame.drawTurned(piece.art, x, piece.y + sink, piece.angle, bank);
            if (piece.trail >= 0 && !piece.resting) {
                world.frame.glow(x, Math.round(piece.y), FIRE + 5, bank);
            }
        }
    }
}
