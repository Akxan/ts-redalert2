import { Ring, type GroundZero } from "../core/GroundZeros";
import { slowDown, sweepOff, throwOut } from "./death/blastThrow";
import type { WreckTools } from "./WreckTools";
/** Soot on old wrecks that the fire has reached, of 255, and how much longer they lie where they come down. */
const BLACK = 220;
const KEEP_SECONDS = 30;
/** What the strongest explosions do to that which lay on the ground before: it is thrown out of the hole or swept outwards. The hole stays empty. */
export class CoreSweep {
    constructor(private tools: WreckTools) {
        const { ctx: { zeros, decals }, solids, fires } = tools;
        zeros.onClear.on(({ x, z, radius, isHidden }) => {
            decals.sweep(x, z, radius, isHidden);
            fires.sweep(x, z, radius);
            solids.level(x, z, radius);
            for (const piece of solids.around(x, z, radius)) {
                if (isHidden && piece.isFixed) {
                    solids.remove(piece);
                }
                else if (piece.body.isAsleep) {
                    piece.keep = Math.min(piece.keep, piece.restedFor);
                }
            }
        });
        zeros.onStrike.on((zero) => this.scatter(zero));
    }
    private scatter(zero: GroundZero): void {
        const { ctx: { random }, solids } = this.tools;
        for (const piece of solids.around(zero.x, zero.z, zero.flat)) {
            const { body, wear, isFixed } = piece;
            if (isFixed) {
                piece.keep = Math.min(piece.keep, piece.restedFor);
                continue;
            }
            const isInHole = zero.ringAt(body.x, body.z) === Ring.Core;
            wear.soot = Math.max(wear.soot, BLACK);
            piece.letGo({
                ...slowDown(isInHole ? throwOut(zero, body, random, random.range(40, 800), random.range(1, 4)) : sweepOff(zero, body, random, 0.6, random.range(60, 200), random.range(0.6, 2))),
                keep: Math.max(piece.keep, piece.restedFor + KEEP_SECONDS),
            });
        }
    }
}
