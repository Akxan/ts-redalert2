import type { IndexedCanvas } from "../core/IndexedCanvas";
import type { SpriteBank, SpriteRef } from "../core/SpriteBank";
import { INK } from "../core/VfxPalette";
import type { VfxRandom } from "../core/VfxRandom";
import { FLASK_INK, getUniformInk, LEATHER_INK, SKIN_INK, UNIFORMS } from "./people/uniforms";
/** What the arms of somebody do. The pictures are centred on his head. */
export enum Arms {
    HoldHat = 0,
    HoldHatTight = 1,
    BeforeFace = 2,
    OverHead = 3,
    OverHeadLow = 4,
    WipeStart = 5,
    WipeEnd = 6,
    Drink = 7,
    Flail = 8,
    FlailBack = 9
}
/** o, b, a, h = sleeve from its outline to its light side, s, d = skin, c, C = flask. */
const ARMS: Record<Arms, readonly string[]> = {
    [Arms.HoldHat]: [
        ".............", ".............", ".......ds....", "......dssao..", ".......ohaao.", "........ohao.", ".........oao.",
        ".........oao.", "........obao.", "........bao..", ".......obo...", ".............", ".............",
    ],
    [Arms.HoldHatTight]: [
        ".............", ".............", ".............", "......dss....", "......dshao..", ".......ohaao.", ".........hao.",
        ".........oao.", "........obao.", "........bao..", ".......obo...", ".............", ".............",
    ],
    [Arms.BeforeFace]: [
        ".............", ".............", ".............", ".............", "..dshhhao....", "..dsaaaaao...", "...oobbbaao..",
        ".........bao.", ".........bao.", "........obo..", ".......oo....", ".............", ".............",
    ],
    [Arms.OverHead]: [
        ".............", ".............", "....ssdss....", "...hsddssh...", "..hao...oah..", ".oao.....oao.", ".oa.......ao.",
        ".ob.......bo.", ".obo.....obo.", "..obo...obo..", "...oo...oo...", ".............", ".............",
    ],
    [Arms.OverHeadLow]: [
        ".............", ".............", ".............", "...hssdssh...", "..haddssdah..", ".oao.....oao.", ".oa.......ao.",
        ".obo.....obo.", "..obo...obo..", "...oo...oo...", ".............", ".............", ".............",
    ],
    [Arms.WipeStart]: [
        ".............", ".............", ".............", ".............", "......dshho..", "......dsaaao.", ".......oobao.",
        ".........bao.", "........obo..", ".......obo...", ".............", ".............", ".............",
    ],
    [Arms.WipeEnd]: [
        ".............", ".............", ".............", "...dshhho....", "...dsaaaao...", "....ooobaao..", ".........bao.",
        ".........bao.", "........obo..", ".......obo...", ".............", ".............", ".............",
    ],
    [Arms.Drink]: [
        ".............", ".............", "........CCc..", ".......CCcco.", ".......Cccs..", "......ccodso.", "..........ao.",
        ".........oao.", "........obao.", "........bo...", ".......oo....", ".............", ".............",
    ],
    [Arms.Flail]: [
        ".............", ".............", ".............", ".............", ".............", "ds...........", "dsho.........",
        ".ohao......s.", "..obao...ahsd", "...obo..oaao.", "....oo.obbo..", ".............", ".............",
    ],
    [Arms.FlailBack]: [
        ".............", ".............", ".............", ".............", "...........sd", ".........ohsd", "........oaho.",
        ".s......abo..", "dsha...obo...", ".oaao..oo....", "..obbo.......", ".............", ".............",
    ],
};
export const CLOTH_FRAMES = 4;
/** Half the length of a flying piece of cloth in pixels: the skirt of a coat, and a strap. */
export const CLOTH_REACH = [4, 3] as const;
export const ICICLES = 6;
/** How far an antenna can bend to one side, and its length in pixels. */
export const BENDS = 5;
export const MAST_LENGTHS = [9, 12, 15] as const;
export const TRICKLE_LENGTHS = [3, 5, 7, 9, 12] as const;
export const TRICKLE_FRAMES = 6;
export const TARP_FRAMES = 4;
const PUFF_FRAMES = 6;
/** Pieces of a thread of air from its head to its thin end, and pixels from one to the next. */
export const STREAM_PIECES = 4;
export const STREAM_LENGTH = 9;
const SURGE_FRAMES = 8;
/** Length and half the width of the light of one lamp, in pixels. It is drawn in slices, or its near end would sink into the ground. */
export const BEAM_LENGTH = 60;
export const BEAM_SLICES = 3;
const BEAM_WIDTH = 14;
export type ExposureSprites = ReturnType<typeof defineExposureSprites>;
export function defineExposureSprites(bank: SpriteBank) {
    return {
        arms: bank.define("exposure-arms", { width: 13, height: 13, frames: 10, variants: UNIFORMS }, drawArms),
        cloth: bank.define("exposure-cloth", { width: 13, height: 11, frames: CLOTH_FRAMES, variants: UNIFORMS * CLOTH_REACH.length }, drawCloth),
        hair: bank.define("exposure-hair", { width: 7, height: 5, variants: 3 }, drawHair),
        breath: bank.define("exposure-breath", { width: 9, height: 7, frames: PUFF_FRAMES, variants: 4 }, drawBreath),
        puff: bank.define("exposure-puff", { width: 9, height: 9, frames: PUFF_FRAMES, variants: 4 }, (...args) => drawPuff(...args, 0.15, 8)),
        fume: bank.define("exposure-fume", { width: 17, height: 13, frames: PUFF_FRAMES, variants: 5 }, (...args) => drawPuff(...args, 0.2, 6)),
        grit: bank.define("exposure-grit", { width: 17, height: 11, frames: PUFF_FRAMES, variants: 5 }, (...args) => drawPuff(...args, 0.35, 8)),
        bead: bank.define("exposure-bead", { width: 1, height: 3, frames: 3 }, (canvas, frame) => canvas.rect(0, 0, 1, 1 + frame, 7)),
        trickle: bank.define("exposure-trickle", { width: 1, height: 13, frames: TRICKLE_FRAMES, variants: TRICKLE_LENGTHS.length }, drawTrickle),
        crown: bank.define("exposure-crown", { width: 5, height: 5, frames: 3, variants: 2, lift: 1 }, drawCrown),
        pellet: bank.define("exposure-pellet", { width: 3, height: 3, variants: 4 }, drawPellet),
        icicle: bank.define("exposure-icicle", { width: 3, height: 9, variants: ICICLES }, drawIcicle),
        shard: bank.define("exposure-shard", { width: 5, height: 5, frames: 3, variants: 3 }, drawShard),
        glint: bank.define("exposure-glint", { width: 5, height: 5, frames: 3 }, drawGlint),
        mast: bank.define("exposure-mast", { width: 25, height: 33, frames: BENDS * 2 + 1, variants: MAST_LENGTHS.length },
            (canvas, frame, variant) => drawMast(canvas, frame - BENDS, MAST_LENGTHS[variant])),
        pennant: bank.define("exposure-pennant", { width: 9, height: 7, frames: CLOTH_FRAMES }, drawPennant),
        tarp: bank.define("exposure-tarp", { width: 13, height: 9, frames: TARP_FRAMES, variants: 3 }, drawTarp),
        lump: bank.define("exposure-lump", { width: 5, height: 5, variants: 4 }, drawLump),
        cushion: bank.define("exposure-cushion", { width: 7, height: 4, variants: 4 }, drawCushion),
        leaf: bank.define("exposure-leaf", { width: 5, height: 5, frames: 3, variants: 4 }, drawLeaf),
        stream: bank.define("exposure-stream", { width: STREAM_LENGTH + 2, height: 3, frames: STREAM_PIECES, variants: 3 }, drawStream),
        surge: bank.define("exposure-surge", { width: 25, height: 21, frames: SURGE_FRAMES, variants: 4, lift: 6 }, drawSurge),
        foam: bank.define("exposure-foam", { width: 13, height: 9, frames: 5, variants: 3 }, drawFoam),
        beam: bank.define("exposure-beam", { width: BEAM_LENGTH / BEAM_SLICES, height: BEAM_WIDTH * 2 + 1, variants: BEAM_SLICES }, drawBeam),
    } satisfies Record<string, SpriteRef>;
}
function drawArms(canvas: IndexedCanvas, pose: Arms, uniform: number): void {
    const inks: Record<string, number> = {
        o: getUniformInk(uniform, 0), b: getUniformInk(uniform, 1), a: getUniformInk(uniform, 2), h: getUniformInk(uniform, 3),
        s: SKIN_INK[2], d: SKIN_INK[1], c: FLASK_INK[0], C: FLASK_INK[2],
    };
    ARMS[pose].forEach((row, y) => [...row].forEach((letter, x) => canvas.set(x, y, inks[letter] ?? 0)));
}
/** Points to the right and beats up and down, the more the further out. */
function drawCloth(canvas: IndexedCanvas, frame: number, variant: number): void {
    const uniform = variant % UNIFORMS;
    const isCoat = variant < UNIFORMS;
    const length = CLOTH_REACH[isCoat ? 0 : 1] * 2 + 1;
    const middle = Math.floor(canvas.height / 2);
    const left = Math.floor((canvas.width - length) / 2);
    const phase = (frame / CLOTH_FRAMES) * Math.PI * 2;
    for (let x = 0; x < length; x++) {
        const share = x / (length - 1);
        const beat = Math.sin(phase - x * 0.8) * 1.9 * share;
        const swell = Math.cos(phase - x * 0.8);
        if (!isCoat) {
            canvas.set(left + x, Math.round(middle + beat), LEATHER_INK[swell > 0 ? 2 : 1]);
            continue;
        }
        const thick = Math.round(4.6 - share * 2.4);
        const top = Math.round(middle + beat - thick / 2);
        for (let i = 0; i < thick; i++) {
            const tone = i === thick - 1 ? 0 : i === 0 ? (swell > 0 ? 3 : 2) : swell > 0.3 ? 2 : 1;
            canvas.set(left + x, top + i, getUniformInk(uniform, tone));
        }
    }
}
/** The head of somebody whose helmet is gone. */
function drawHair(canvas: IndexedCanvas, _frame: number, variant: number): void {
    const [dark, light] = [[INK.smoke[0], INK.smoke[2]], [INK.earth[0], INK.earth[2]], [INK.earth[3], INK.earth[5]]][variant];
    canvas.rect(2, 0, 3, 1, light);
    canvas.rect(1, 1, 5, 1, dark);
    canvas.set(2, 1, light);
    canvas.rect(1, 2, 1, 1, dark);
    canvas.rect(2, 2, 3, 1, INK.skin[3]);
    canvas.set(5, 2, dark);
}
/**
 * A small cloud that grows, tears into shreds and is gone.
 * @param born Its age in the first picture, 0 = a ball and 1 = gone
 * @param brightest Tone of its light side
 */
function drawPuff(canvas: IndexedCanvas, frame: number, _variant: number, random: VfxRandom, born: number, brightest: number): void {
    const { width, height } = canvas;
    const age = born + ((1 - born) * frame) / (PUFF_FRAMES - 1);
    const reach = Math.min(width, height) / 2;
    const blobs = Array.from({ length: 7 }, (_, i) => {
        const angle = i * 0.9 + random.range(-0.5, 0.5);
        const far = (i === 0 ? 0 : random.range(0.3, 0.7)) * (0.3 + age);
        return {
            x: width / 2 + Math.cos(angle) * far * reach * (width / height), y: height / 2 + Math.sin(angle) * far * reach,
            r: reach * random.range(0.34, 0.62) * (0.85 - age * random.range(0.3, 0.75)),
        };
    });
    canvas.paint((x, y) => {
        let best = 0;
        let light = 0;
        for (const blob of blobs) {
            const inside = 1 - Math.hypot(x + 0.5 - blob.x, (y + 0.5 - blob.y) * 1.25) / blob.r;
            if (inside > best) {
                best = inside;
                light = (blob.x - x - 0.5 + (blob.y - y - 0.5) * 1.6) / blob.r;
            }
        }
        // Thin places tear open first.
        return best > 0 && (best > age * 0.3 || (x + y) % 2 === 0) ? Math.min(brightest, Math.max(4, Math.round(brightest - 1 + light * 1.2 - age * 1.4))) : 0;
    });
}
/** A small cloud in front of a mouth that grows and gets thin. */
function drawBreath(canvas: IndexedCanvas, frame: number, _variant: number, random: VfxRandom): void {
    const { width, height } = canvas;
    const age = frame / (PUFF_FRAMES - 1);
    canvas.paint((x, y) => {
        const out = Math.hypot((x + 0.5 - width / 2) / (1.5 + age * 2.9), (y + 0.5 - height / 2) / (1.1 + age * 2)) + random.spread(0.2);
        return out < 1 && random.next() > age * 0.35 ? (out < 0.55 ? 6 : 4) : 0;
    });
}
/** Water that runs down in beads, frame by frame one pixel further. */
function drawTrickle(canvas: IndexedCanvas, frame: number, variant: number, random: VfxRandom): void {
    const length = TRICKLE_LENGTHS[variant];
    const top = Math.floor((canvas.height - length) / 2);
    const offset = random.int(0, TRICKLE_FRAMES - 1);
    for (let y = 0; y < length; y++) {
        const beat = (y + offset + TRICKLE_FRAMES - frame) % TRICKLE_FRAMES;
        canvas.set(0, top + y, beat === 0 ? 7 : beat === 1 ? 5 : beat < 4 ? 3 : 0);
    }
}
function drawCrown(canvas: IndexedCanvas, frame: number, variant: number): void {
    if (frame === 0) {
        canvas.set(2, 4, 8);
        canvas.set(2, 3, 7);
        return;
    }
    const wide = frame === 1 ? 1 : 2;
    canvas.set(2 - wide, 4 - frame + (variant && frame > 1 ? 1 : 0), 7);
    canvas.set(2 + wide, 4 - frame, 7);
    if (frame === 1) {
        canvas.set(2, 4, 6);
    }
}
function drawPellet(canvas: IndexedCanvas, _frame: number, variant: number): void {
    const { snow } = INK;
    canvas.set(1, 1, snow[4]);
    if (variant > 0) {
        canvas.set(2, 1, snow[variant === 1 ? 2 : 3]);
    }
    if (variant > 1) {
        canvas.set(1, 2, snow[1]);
    }
    if (variant > 2) {
        canvas.set(2, 2, snow[0]);
    }
}
function drawIcicle(canvas: IndexedCanvas, _frame: number, variant: number): void {
    const { snow } = INK;
    const length = variant + 2;
    const top = Math.floor((canvas.height - length) / 2);
    for (let y = 0; y < length; y++) {
        canvas.set(1, top + y, y === length - 1 ? snow[4] : y % 3 === 1 ? snow[4] : snow[3]);
        if (length > 4 && y < length / 3) {
            canvas.set(2, top + y, snow[1]);
        }
    }
}
function drawShard(canvas: IndexedCanvas, view: number, variant: number): void {
    const { snow } = INK;
    const half = [2, 1, 1][variant];
    if (view === 2) {
        canvas.set(2, 2, snow[4]);
        return;
    }
    for (let i = -half; i <= half; i++) {
        canvas.set(2 + (view === 0 ? i : 0), 2 + (view === 0 ? 0 : i), i === half ? snow[2] : snow[4]);
    }
}
/** Light on ice, longer than it is high: a cross would look like a sign. */
function drawGlint(canvas: IndexedCanvas, frame: number): void {
    const { snow, steel } = INK;
    canvas.set(2, 2, snow[4]);
    for (let i = 1; i <= frame; i++) {
        canvas.set(2 - i, 2 + (i >> 1), i === 1 ? snow[3] : steel[2]);
        canvas.set(2 + i, 2 - (i >> 1), i === 1 ? snow[3] : steel[2]);
    }
    if (frame === 2) {
        canvas.set(2, 1, steel[3]);
        canvas.set(2, 3, steel[2]);
    }
}
/** Pixels to the side and up of a point on an antenna. `bend` runs from -BENDS to BENDS, `share` from its foot to its tip. */
export function bendMast(bend: number, length: number, share: number): { side: number; rise: number } {
    const angle = (bend / BENDS) * 1.25;
    const curve = angle * share;
    return { side: length * share * Math.sin(curve * 0.62), rise: length * share * Math.cos(curve * 0.72) };
}
function drawMast(canvas: IndexedCanvas, bend: number, length: number): void {
    const foot = Math.floor(canvas.height / 2);
    const middle = Math.floor(canvas.width / 2);
    const steps = length * 3;
    for (let i = 0; i <= steps; i++) {
        const { side, rise } = bendMast(bend, length, i / steps);
        canvas.set(Math.round(middle + side), Math.round(foot - rise), i < steps * 0.25 ? INK.ink[2] : i < steps * 0.7 ? INK.ink[4] : INK.steel[1]);
    }
}
function drawPennant(canvas: IndexedCanvas, frame: number): void {
    const phase = (frame / CLOTH_FRAMES) * Math.PI * 2;
    for (let x = 0; x < 6; x++) {
        const y = 3 + Math.round(Math.sin(phase - x * 1.1) * 1.4 * (x / 5));
        const { team } = INK;
        canvas.set(2 + x, y - 1, x < 4 ? team[4] : 0);
        canvas.set(2 + x, y, team[Math.cos(phase - x * 1.1) > 0 ? 3 : 2]);
        if (x < 2) {
            canvas.set(2 + x, y + 1, team[1]);
        }
    }
}
/** Loose corner of a tarpaulin that beats against the hull. */
function drawTarp(canvas: IndexedCanvas, frame: number, variant: number): void {
    const ramp = INK[(["olive", "earth", "smoke"] as const)[variant]];
    const lift = [0, 0.7, 1, 0.45][frame];
    for (let x = 0; x < 9; x++) {
        const share = x / 8;
        const rise = Math.sin(share * 2.4 + frame) * 1.3 * share + lift * share * share * 4;
        for (let i = 0; i < 3 - Math.floor(share * 1.6); i++) {
            canvas.set(2 + x, Math.round(5 - rise + i), ramp[i === 0 ? 3 : i === 1 ? 2 : 1]);
        }
    }
}
function drawLump(canvas: IndexedCanvas, _frame: number, variant: number): void {
    const rows = [["76", "54"], ["787", "654"], ["7", "5"], [".78.", "7765", "5443"]][variant];
    rows.forEach((row, y) => [...row].forEach((tone, x) => canvas.set(1 + x, 1 + y, Number(tone) || 0)));
}
/** Snow that the wind has packed against an edge. */
function drawCushion(canvas: IndexedCanvas, _frame: number, variant: number): void {
    const rows = [["..88...", ".78877.", "6776655", ".4..4.."], [".888...", "7888776", "5665554", "...4..."], ["...88..", "..78876", ".566654", "......."],
        [".88....", "7887...", "56654..", "......."]][variant];
    rows.forEach((row, y) => [...row].forEach((tone, x) => canvas.set(x, y, Number(tone) || 0)));
}
function drawLeaf(canvas: IndexedCanvas, view: number, variant: number): void {
    const [light, dark] = [[INK.olive[4], INK.olive[2]], [INK.amber[2], INK.amber[0]], [INK.earth[4], INK.earth[2]], [INK.olive[3], INK.earth[1]]][variant];
    const wide = [3, 2, 1][view];
    canvas.rect(1, 2, wide, 1, light);
    canvas.set(1 + wide, view === 0 ? 1 : 3, dark);
    if (view < 2) {
        canvas.set(2, 3, dark);
    }
}
/** Dust in the air that streams past, points to the right. The pieces overlap, so that they make one bent line. */
function drawStream(canvas: IndexedCanvas, piece: number, _variant: number, random: VfxRandom): void {
    const holes = [0.15, 0.3, 0.45, 0.65][piece];
    const last = canvas.width - 1;
    for (let x = 0; x <= last; x++) {
        const share = (piece + 1 - x / last) / STREAM_PIECES;
        if (random.next() >= holes) {
            canvas.set(x, 1, Math.round(8 - share * 3));
        }
        if (piece < 2 && x < last - 1 && random.next() >= holes + 0.25) {
            canvas.set(x, 2, 5 - piece);
        }
    }
}
/** Water that is thrown up in jets, falls apart into drops and comes down. */
function drawSurge(canvas: IndexedCanvas, frame: number, _variant: number, random: VfxRandom): void {
    const time = (frame + 0.6) / SURGE_FRAMES;
    const { width, height } = canvas;
    const jets = Array.from({ length: 9 }, () => ({ angle: random.spread(0.95), speed: random.range(0.55, 1), size: random.range(1.3, 2.5) }));
    const drops = jets.flatMap(({ angle, speed, size }) => Array.from({ length: 5 }, (_, i) => {
        // The tip of a jet flies furthest, the water behind it follows more slowly.
        const pace = speed * (1 - i * 0.15) * height * 2.1;
        const x = width / 2 + Math.sin(angle + random.spread(0.08)) * pace * time * 0.72;
        const y = height - 1 - Math.cos(angle) * pace * time + height * 2.05 * time * time;
        return { x, y, r: size * (0.75 + i * 0.12) * (1 - time * 0.72) };
    }));
    for (const { x, y, r } of drops.sort((one, other) => one.y - other.y)) {
        const reach = Math.ceil(r);
        for (let dy = -reach; dy <= reach; dy++) {
            for (let dx = -reach; dx <= reach; dx++) {
                const far = Math.hypot(dx, dy) / Math.max(0.6, r);
                if (far <= 1) {
                    canvas.set(x + dx, y + dy, dy < 0 || r < 0.9 ? 8 : dx > 0 && far > 0.5 ? 5 : 7);
                }
            }
        }
    }
}
function drawFoam(canvas: IndexedCanvas, frame: number, _variant: number, random: VfxRandom): void {
    const holes = frame / 5;
    for (let i = 0; i < 26; i++) {
        const angle = random.range(0, Math.PI * 2);
        const far = Math.sqrt(random.next());
        const x = 6.5 + Math.cos(angle) * far * (3.5 + frame * 0.6);
        const y = 4.5 + Math.sin(angle) * far * (2 + frame * 0.4);
        if (random.next() > holes) {
            canvas.set(x, y, far > 0.7 ? 6 : 8);
        }
    }
}
/** Seen from above: a lamp at the left end throws its light to the right. */
function drawBeam(canvas: IndexedCanvas, _frame: number, slice: number): void {
    const middle = Math.floor(canvas.height / 2);
    canvas.paint((x, y) => {
        const along = (slice * canvas.width + x + 0.5) / BEAM_LENGTH;
        const side = Math.abs(y - middle) / (1.5 + along * (middle - 1.5));
        const light = (1 - side * side) * Math.min(1, along * 9) * Math.pow(1 - along, 1.25);
        return light > 0.02 ? Math.min(6, Math.ceil(light * 6.4)) : 0;
    });
}
