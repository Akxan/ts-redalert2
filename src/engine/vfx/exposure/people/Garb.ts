import type { ExposureKit } from "../ExposureKit";
import { Arms, CLOTH_FRAMES, CLOTH_REACH } from "../exposureSprites";
import { Act, type Acts } from "./Acts";
import { CHEST_HEIGHT, HIP_HEIGHT, type Figure } from "./Figure";
import type { Traits } from "./Traits";
import { UNIFORMS } from "./uniforms";
interface Point {
    x: number;
    y: number;
    z: number;
}
/** World place of a pixel of the picture. */
type Placing = (right: number, up: number) => Point;
/** Cloth moves above this pressure of the wind, and flies level above the other. */
const STIRRING = 0.1;
const LEVEL = 0.55;
/** Pixels it reaches into the body. */
const SEAM = 1.5;
/** Radians that hanging cloth points down. */
const HANGING = 1.15;
/** Beats per second in a light wind, and what a storm adds. */
const BEAT = 5;
const STORM_BEAT = 15;
/** Pictures per second of arms that move. */
const ARM_PACE = 5;
/** What somebody wears and what his arms do: drawn over the picture that the game has of him. */
export class Garb {
    /** @param uniform Colour of what he wears, see `readUniform` */
    constructor(private readonly kit: ExposureKit, private readonly traits: Traits, private readonly uniform: number) { }
    /** @param turn Direction of the wind on the screen, radians clockwise from the right */
    showCloth({ hip, chest, top, foot }: Figure, place: Placing, pressure: number, turn: number): void {
        if (pressure < STIRRING) {
            return;
        }
        const { kit, traits, uniform } = this;
        const { sprites, rows, elements } = kit;
        const level = Math.min(1, (pressure - STIRRING) / (LEVEL - STIRRING));
        const isLeft = Math.cos(turn) < 0;
        const slope = Math.asin(Math.sin(turn)) * 0.7;
        const beat = Math.sin(elements.time * 11 + traits.phase * 30) * 0.2;
        const down = slope + (HANGING - slope) * (1 - level) * 0.9 + beat;
        const isCoat = traits.cloth === 0;
        const reach = CLOTH_REACH[traits.cloth] - 0.5;
        const height = foot + (top - foot) * (isCoat ? HIP_HEIGHT : CHEST_HEIGHT);
        const [left, right] = isCoat ? hip : chest;
        // It begins below the outline of the body, so that nothing floats beside him.
        const side = (isLeft ? left + SEAM : right - SEAM) + (isLeft ? -1 : 1) * Math.cos(down) * reach;
        const { x, y, z } = place(side, height - Math.sin(down) * reach);
        const frame = Math.floor((elements.time * (BEAT + STORM_BEAT * pressure) + traits.phase * CLOTH_FRAMES) % CLOTH_FRAMES);
        kit.stick(sprites.cloth, (uniform + traits.cloth * UNIFORMS) * CLOTH_FRAMES + frame, rows.uniform, x, y, z,
            isLeft ? -down : down, isLeft, 1, 1);
    }
    showHair({ headX, top }: Figure, place: Placing, id: number): void {
        const { sprites, rows } = this.kit;
        const { x, y, z } = place(headX, top - 1);
        this.kit.stick(sprites.hair, id % sprites.hair.variants, rows.master, x, y, z);
    }
    /** @param turn Direction of the wind on the screen, he holds his arm against it */
    showArms({ headX, headY }: Figure, place: Placing, { current, age, progress }: Acts, turn: number): void {
        const arms = findArms(current, age, progress);
        if (arms === undefined) {
            return;
        }
        const { kit: { sprites, rows }, uniform, traits } = this;
        const { x, y, z } = place(headX, headY);
        const isFlipped = current === Act.ShieldFace ? Math.cos(turn) < 0 : traits.isLeftHanded;
        this.kit.stick(sprites.arms, uniform * sprites.arms.frames + arms, rows.uniform, x, y, z, 0, isFlipped);
    }
}
function findArms(act: Act, age: number, progress: number): Arms | undefined {
    const isSecond = Math.floor(age * ARM_PACE) % 2 === 1;
    switch (act) {
        case Act.HoldHat:
            return isSecond ? Arms.HoldHatTight : Arms.HoldHat;
        case Act.ShieldFace:
            return Arms.BeforeFace;
        case Act.Cover:
            return isSecond ? Arms.OverHeadLow : Arms.OverHead;
        case Act.WipeBrow:
            return progress < 0.25 || progress > 0.8 ? Arms.WipeStart : isSecond ? Arms.WipeEnd : Arms.WipeStart;
        case Act.Drink:
            return Arms.Drink;
        case Act.Slip:
            return isSecond ? Arms.FlailBack : Arms.Flail;
        case Act.Fall:
            return progress < 0.12 ? Arms.Flail : undefined;
        default:
            return undefined;
    }
}
