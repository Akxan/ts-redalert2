import * as THREE from "three";
import { hash } from "@/engine/view3d/things/hash";
import { MOST_HULLS } from "./dustShader";
import { smooth, type IronContext } from "./IronContext";
import type { IronDust } from "./IronDust";
import { halfOf, middleOf } from "./middleOf";
import type { Shells } from "./Shells";
/** Filings around every hull by quality level, from Auto to Ultra. */
const FILINGS = [0, 0, 20, 42, 80, 130];
const middle = new THREE.Vector3();
/** Iron filings that circle everything that is protected. */
export class Orbits {
    constructor(private readonly ctx: IronContext, private readonly shells: Shells) { }
    update(dust: IronDust): void {
        const { hulls, crowds, stage } = dust, each = FILINGS[this.ctx.quality.tier];
        let count = 0;
        for (const { thing, figure, shell, isInView, age, flare, left } of each ? this.shells.guards.values() : []) {
            if (!figure || !shell || !isInView || age < 0.4 || count >= MOST_HULLS) {
                continue;
            }
            const { girth, height } = halfOf(figure);
            middleOf(figure, middle);
            hulls[count].set(middle.x, middle.y, middle.z, girth + 20);
            // They come one after the other, and lose their way when the field fails.
            crowds[count++].set(height, smooth(0.4, 1.4, age) * (1 - shell.shed) * (0.35 + 0.65 * smooth(0, 40, left)), hash(thing.id ?? 0, 11), Math.min(1, flare));
        }
        for (let i = count; i < MOST_HULLS && crowds[i].y; i++) {
            crowds[i].y = 0;
        }
        stage.x = Math.max(1, each);
        dust.count = count * each;
    }
}
