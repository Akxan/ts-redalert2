import type { IndexedCanvas } from "../../core/IndexedCanvas";
import type { SpriteBank, SpriteRef } from "../../core/SpriteBank";
import { INK } from "../../core/VfxPalette";
import type { VfxRandom } from "../../core/VfxRandom";
const { ink, steel, smoke, fire, amber, blue, green, red } = INK;
export const RUN_FRAMES = 4;
export interface MachineSprites {
    /** Two links of a track from above, pointing to the right. */
    link: SpriteRef;
    /** Small discharge between two edges, drawn with the tones 1 to 8. */
    arc: SpriteRef;
    /** Somebody in flames who runs to the right: four steps, then the fall in two. */
    crew: SpriteRef;
    /** Lumps of ore. */
    ore: SpriteRef;
    /** The same of gems: blue, green and mixed. A red heap would look like blood. */
    gems: SpriteRef;
}
export function defineMachineSprites(bank: SpriteBank): MachineSprites {
    return {
        link: bank.define("wreck.link", { width: 9, height: 7, variants: 3 }, drawLink),
        arc: bank.define("wreck.arc", { width: 23, height: 15, variants: 9 }, (canvas, _frame, _variant, random) => drawArc(canvas, random)),
        crew: bank.define("wreck.crew", { width: 13, height: 15, frames: RUN_FRAMES + 2, variants: 2, lift: 6 }, drawCrew),
        ore: bank.define("wreck.ore", { width: 23, height: 12, variants: 4 }, (canvas, _frame, _variant, random) => drawLumps(canvas, [amber], random)),
        gems: bank.define("wreck.gems", { width: 23, height: 12, variants: 3 }, (canvas, _frame, variant, random) => drawLumps(canvas, [[blue], [green], [blue, green, red]][variant], random)),
    };
}
function drawLink(canvas: IndexedCanvas, _frame: number, variant: number): void {
    canvas.rect(0, 0, 9, 7, ink[1]);
    for (const x of [1, 5]) {
        canvas.rect(x, 1, 3, 5, variant === 2 ? steel[0] : ink[4]);
        canvas.rect(x, 1, 3, 1, variant ? steel[1] : steel[0]);
        canvas.set(x + 1, 3, ink[2]);
    }
}
function drawArc(canvas: IndexedCanvas, random: VfxRandom): void {
    const middle = canvas.height / 2;
    let y = middle + random.spread(4);
    for (let x = 1; x < canvas.width - 1;) {
        const nextX = Math.min(canvas.width - 2, x + random.int(2, 5));
        const nextY = Math.min(canvas.height - 2, Math.max(1, y + random.spread(6.5)));
        canvas.line(x, y + 1, nextX, nextY + 1, 4);
        canvas.line(x, y, nextX, nextY, 8);
        if (random.chance(0.3)) {
            canvas.line(nextX, nextY, nextX + random.spread(4), nextY + random.spread(6), 5);
        }
        x = nextX + (nextX >= canvas.width - 2 ? 2 : 0);
        y = nextY;
    }
}
/** Offsets of both feet and hands per step. */
const STEPS = [[-3, 3, 2, -2], [-1, 1, 1, 0], [3, -3, -2, 2], [1, -1, 0, 1]] as const;
function drawCrew(canvas: IndexedCanvas, frame: number, variant: number, random: VfxRandom): void {
    const x = 6;
    if (frame < RUN_FRAMES) {
        const [back, front, near, far] = STEPS[frame];
        const bob = frame % 2;
        canvas.line(x, 9 + bob, x + back, 13, ink[1]);
        canvas.line(x, 9 + bob, x + front, 13, smoke[0]);
        canvas.rect(x - 1, 5 + bob, 3, 5, smoke[0]);
        canvas.line(x, 5 + bob, x + near + 2, 3 + bob - variant, smoke[1]);
        canvas.line(x, 6 + bob, x + far - 1, 4 + bob, ink[1]);
        canvas.rect(x, 2 + bob, 2, 3, smoke[1]);
        burn(canvas, random, 0.5);
        return;
    }
    // On the knees, then flat on the ground.
    const isFlat = frame > RUN_FRAMES;
    canvas.rect(isFlat ? 2 : 4, isFlat ? 11 : 8, isFlat ? 9 : 4, isFlat ? 2 : 5, smoke[0]);
    canvas.rect(isFlat ? 10 : 7, isFlat ? 11 : 6, 2, 2, smoke[1]);
    burn(canvas, random, isFlat ? 0.25 : 0.45);
}
/** Flames stand on every upper edge of the figure. */
function burn(canvas: IndexedCanvas, random: VfxRandom, share: number): void {
    const shape = canvas.data.slice();
    canvas.paint((x, y, current) => {
        const below = shape[x + (y + 1) * canvas.width] || shape[x + (y + 2) * canvas.width];
        if (!current && below && random.chance(share + 0.2)) {
            return random.pick([fire[3], fire[4], fire[5]]);
        }
        return current && random.chance(share * 0.6) ? random.pick([fire[2], fire[3]]) : current;
    });
}
function drawLumps(canvas: IndexedCanvas, colors: readonly (readonly number[])[], random: VfxRandom): void {
    for (let i = 0; i < 26; i++) {
        const away = Math.sqrt(random.next());
        const angle = random.next() * Math.PI * 2;
        const x = Math.round(11 + Math.cos(angle) * away * 9);
        const y = Math.round(6 + Math.sin(angle) * away * 4);
        const tones = random.pick(colors);
        canvas.rect(x, y, 2, 2, tones[1]);
        canvas.set(x, y, random.pick([tones[3], tones[4], tones[2]]));
        canvas.set(x + 1, y + 1, tones[0]);
    }
}
