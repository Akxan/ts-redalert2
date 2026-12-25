import { GLOW_INDEX, TEAM_START, type RampName } from "@/engine/view3d/model/MasterPalette";
import { bayer, createNoise, lumpyOutline, type IndexedCanvas } from "../../core/IndexedCanvas";
import type { VfxRandom } from "../../core/VfxRandom";
import { around, blacken, breach, crack, crackAround, MATERIALS, ramp, Stage, type Look, type Measure, type Painter } from "./markPainters";
const TAU = Math.PI * 2;
const [steel, gun, soot, stone, cream, white, rust, leaf, violet, glass, timber, sand, brick] =
    (["steel", "gun", "asphalt", "stone", "cream", "white", "brick", "leaf", "violet", "glass", "timber", "sand", "brick"] as const).map(ramp);
const { fire, flame, hot, acid } = GLOW_INDEX;
/** Width and height of a brick, and of a tile on a roof, in texels. */
const BRICK = [6, 3] as const;
const TILE = [5, 5] as const;
/** Lets an outline run along the courses of a wall: every brick is there or it is gone. */
const alongCourses = ([wide, high]: readonly [number, number]) => (measure: Measure): Measure => (x, y) => {
    const row = Math.floor(y / high), shift = row & 1 ? wide / 2 : 0;
    return measure((Math.floor((x + shift) / wide) + 0.5) * wide - shift, (row + 0.5) * high);
};
/** Lead that has burst on armour: a grey star, in its middle the bare metal. */
function paintSpeck(canvas: IndexedCanvas, { random }: Look): void {
    const { width, height } = canvas, reach = width * 0.48, rays = random.int(6, 9), start = random.next();
    const lengths = Array.from({ length: rays }, () => random.range(0.45, 1));
    canvas.paint((x, y) => {
        const across = (x + 0.5 - width / 2) / reach, down = (y + 0.5 - height / 2) / reach, distance = Math.hypot(across, down);
        const at = ((Math.atan2(down, across) / TAU + start + 2) % 1) * rays, ray = Math.floor(at), beside = Math.abs(at - ray - 0.5) * 2;
        if (distance < 0.3) {
            return distance < 0.17 ? steel[5] : down < 0 ? gun[3] : steel[4];
        }
        return distance < 0.3 + 0.7 * lengths[ray] * (1 - beside) ? distance < 0.62 ? steel[3] : gun[4] : 0;
    });
}
/** Furrow of a shot that has slid along the plate from the left to the right: torn paint, bright bottom, a lip on both sides. */
function paintGroove(canvas: IndexedCanvas, { stuff, random, stage }: Look): void {
    const { width, height } = canvas, noise = createNoise(random), tilt = random.spread(0.05), wall = MATERIALS[stuff], isWall = stuff !== "hull" && stuff !== "thin";
    const [bottom, lip, shade] = isWall ? [wall.middle, wall.light, wall.dark] : [steel[5], steel[6], gun[1]];
    canvas.paint((x, y) => {
        const along = (x + 0.5) / width, side = (y + 0.5 - height / 2 - (along - 0.5) * width * tilt) / (height / 2);
        // It digs in quickly and runs out slowly.
        const wide = Math.min(1, along * 7) * Math.min(1, (1 - along) * 1.7) * (0.62 + 0.38 * noise(x * 0.22, 3));
        const out = Math.abs(side) / Math.max(0.01, wide * 0.72);
        if (out > 1.28 || wide < 0.12) {
            // Loose scratches beside it and behind it.
            return along > 0.3 && Math.abs(side) < 0.62 && noise(x * 0.12, y * 2.6) > 0.79 ? isWall ? wall.light : steel[4] : 0;
        }
        if (out > 0.92) {
            return side < 0 ? noise(x * 0.4, 9) > 0.35 ? shade : 0 : lip;
        }
        if (stage !== Stage.Cold && along > 0.12 && along < (stage === Stage.Hot ? 0.8 : 0.55) && out < 0.5) {
            return stage === Stage.Hot ? out < 0.25 ? hot : flame : fire;
        }
        return side < -0.12 * wide ? isWall ? wall.dark : gun[3] : noise(x * 0.18, y * 2.4) > 0.52 ? bottom : isWall ? wall.dark : steel[4];
    });
}
/** Paint that has boiled in a fire: bubbles, soot, and bare metal in the colours of the heat where it has come off. */
function paintBlister(canvas: IndexedCanvas, { random, stage }: Look): void {
    const { width, height } = canvas, clouds = createNoise(random), grain = createNoise(random);
    const inside = around(width / 2, height * 0.56, width * 0.46, height * 0.42, lumpyOutline(random, 0.22, 5));
    canvas.paint((x, y) => {
        const depth = 1.05 - inside(x, y) + (clouds(x * 0.21, y * 0.16) - 0.5) * 0.85, bubble = grain(x * 0.55, y * 0.55);
        if (depth < 0.14) {
            return depth > 0.02 && bubble > 0.66 ? soot[3] : 0;
        }
        if (stage === Stage.Hot && depth > 0.3 && bubble > 0.6) {
            return bubble > 0.72 ? flame : fire;
        }
        if (stage === Stage.Warm && depth > 0.45 && bubble > 0.72) {
            return fire;
        }
        if (depth > 0.62) {
            return bubble > 0.55 ? rust[3] : bubble > 0.42 ? steel[2] : bubble > 0.3 ? violet[2] : gun[1];
        }
        return bubble > 0.68 ? soot[4] : bubble > 0.5 ? soot[2] : depth > 0.3 ? soot[0] : soot[1];
    });
}
/** Colours that radiation has bleached, thinner towards the edge. Dust that still shines lies in it. */
function paintBleach(canvas: IndexedCanvas, { random, stage }: Look): void {
    const { width, height } = canvas, clouds = createNoise(random), grain = createNoise(random);
    const inside = around(width / 2, height / 2, width * 0.47, height * 0.47, lumpyOutline(random, 0.25, 4));
    canvas.paint((x, y) => {
        const depth = 1 - inside(x, y) + (clouds(x * 0.16, y * 0.16) - 0.5) * 0.5;
        if (depth <= 0) {
            return 0;
        }
        const speck = grain(x * 0.8, y * 0.8);
        if (stage !== Stage.Cold && speck > (stage === Stage.Hot ? 0.87 : 0.92)) {
            return acid;
        }
        return bayer(x, y) < Math.min(0.2, depth * 0.3) && speck > 0.3 ? speck > 0.7 ? cream[5] : stone[5] : 0;
    });
}
/** Eaten away and run down in several streams. */
function paintAcid(canvas: IndexedCanvas, { random, stage, stuff }: Look): void {
    const { width, height } = canvas, noise = createNoise(random), top = height * 0.26, isWall = stuff !== "hull" && stuff !== "thin", wall = MATERIALS[stuff];
    const inside = around(width / 2, top, width * 0.42, height * 0.2, lumpyOutline(random, 0.3, 5));
    const streams = Array.from({ length: random.int(3, 5) }, () => ({ x: width / 2 + random.spread(width * 0.34), length: random.range(0.35, 0.72) * height, wide: random.range(1, 2.2) }));
    canvas.paint((x, y) => {
        const stream = streams.find((one) => Math.abs(x + 0.5 - one.x - (noise(one.x, y * 0.2) - 0.5) * 3) < one.wide * (1 - 0.5 * Math.max(0, y - top) / one.length));
        const isWet = !!stream && y > top && y < top + stream.length, depth = 1 - inside(x, y);
        if (depth < 0 && !isWet) {
            return depth > -0.22 && noise(x * 0.6, y * 0.6) > 0.55 ? leaf[1] : 0;
        }
        const pit = noise(x * 0.45, y * 0.45);
        if (stage !== Stage.Cold && pit > (stage === Stage.Hot ? 0.45 : 0.68)) {
            return acid;
        }
        return depth > 0.16 || isWet && y < top + stream!.length * 0.6 ? pit > 0.6 ? isWall ? wall.light : steel[5] : pit > 0.38 ? isWall ? wall.middle : rust[3] : gun[1] : leaf[2];
    });
}
/** Plates that sound has shaken: the paint has cracked along rings. */
function paintRipple(canvas: IndexedCanvas, { random }: Look): void {
    const { width, height } = canvas, noise = createNoise(random), rings = random.int(3, 4), outline = lumpyOutline(random, 0.09, 3);
    canvas.paint((x, y) => {
        const across = (x + 0.5 - width / 2) / (width * 0.47), down = (y + 0.5 - height / 2) / (height * 0.47), angle = Math.atan2(down, across);
        const distance = Math.hypot(across, down) / outline(angle), wave = (distance * rings) % 1, gap = noise(Math.cos(angle) * 3 + 8, Math.sin(angle) * 3 + distance * 5);
        if (distance > 1 || gap < 0.42 + distance * 0.2) {
            return 0;
        }
        const edge = 1.4 * rings / (width * 0.47);
        return wave < edge * 0.8 ? down > 0 ? steel[4] : gun[2] : 0;
    });
    crackAround(canvas, random, 1, 1, random.int(2, 3), width * 0.12, { light: steel[4], middle: steel[3], dark: gun[1], bar: steel[2] });
}
/** Long parallel scratches, some of them broken off. */
function paintScrape(canvas: IndexedCanvas, { random, stuff }: Look): void {
    const { width, height } = canvas, { light, middle, dark } = MATERIALS[stuff], noise = createNoise(random), count = random.int(4, 6), isMetal = stuff === "hull" || stuff === "thin";
    for (let n = 0; n < count; n++) {
        const y = height * ((n + 0.5 + random.spread(0.3)) / count), from = random.range(0, width * 0.24), to = width * random.range(0.6, 1), bend = random.spread(0.05), isDeep = random.chance(0.4);
        for (let x = Math.floor(from); x < to; x++) {
            const row = Math.round(y + (x - from) * bend + (noise(x * 0.08, n * 7) - 0.5) * 2.4);
            if (noise(x * 0.3, n * 5) > 0.82) {
                continue;
            }
            canvas.set(x, row, isMetal ? isDeep ? steel[5] : steel[3] : isDeep ? light : middle);
            if (isDeep && noise(x * 0.2, n * 3) > 0.45) {
                canvas.set(x, row - 1, dark);
            }
        }
    }
}
/** Hole of a bullet in a thin sheet: black, its edge pushed in and bright. */
function paintPuncture(canvas: IndexedCanvas, { random, stage }: Look): void {
    const { width, height } = canvas, reach = width * 0.24, inside = around(width / 2, height / 2, reach, reach, lumpyOutline(random, 0.14, 5)), flake = lumpyOutline(random, 0.35, 5);
    canvas.paint((x, y) => {
        const distance = inside(x, y), down = y + 0.5 - height / 2;
        return distance < 1 ? stage === Stage.Hot && distance > 0.6 ? flame : gun[0] : distance < 1.55 ? down > 0 ? steel[6] : steel[2]
            : distance < 2.1 * flake(Math.atan2(down, x + 0.5 - width / 2)) ? steel[4] : 0;
    });
}
/** A thin sheet does not break out in a round hole: it tears into a star. */
function paintTear(canvas: IndexedCanvas, look: Look): void {
    const { random, stage } = look, { width, height } = canvas, points = random.int(5, 7), start = random.next(), centerY = height * 0.54;
    blacken(canvas, random, width / 2, centerY + height * 0.2, width * 0.4, height * 0.56, 0.6);
    const lengths = Array.from({ length: points }, () => random.range(0.55, 1)), reach = width * 0.36;
    const measure = (x: number, y: number) => {
        const across = (x + 0.5 - width / 2) / reach, down = (y + 0.5 - centerY) / (reach * 0.88), at = ((Math.atan2(down, across) / TAU + start + 2) % 1) * points, point = Math.floor(at);
        const beside = Math.abs(at - point - 0.5) * 2;
        return Math.hypot(across, down) / (0.34 + 0.66 * lengths[point] * (1 - beside) ** 1.4);
    };
    canvas.paint((x, y) => {
        const distance = measure(x, y), isLow = !(measure(x, y + 1.5) < 1);
        if (distance < 1) {
            return stage === Stage.Hot && distance > 0.55 ? distance > 0.8 ? fire : flame : stage === Stage.Warm && distance > 0.82 ? fire : gun[distance > 0.7 ? 1 : 0];
        }
        return distance < 1.2 ? isLow ? steel[5] : steel[3] : distance < 1.55 && bayer(x, y) < 0.45 ? steel[3] : 0;
    });
}
/** Glass that still holds: a small hole and cracks around it that catch the light. */
function paintStar(canvas: IndexedCanvas, { random }: Look): void {
    const { width, height } = canvas, x = width / 2, y = height / 2, rays = random.int(7, 10), start = random.next() * TAU;
    const angles = Array.from({ length: rays }, (_, i) => start + (i + random.spread(0.3)) / rays * TAU), lengths = angles.map(() => random.range(0.45, 0.95) * width / 2);
    angles.forEach((angle, i) => {
        canvas.line(x, y, x + Math.cos(angle) * lengths[i], y + Math.sin(angle) * lengths[i], glass[7]);
        const next = angles[(i + 1) % rays];
        for (const share of [0.32, 0.62]) {
            const at = share * width / 2;
            if (at < lengths[i] && at < lengths[(i + 1) % rays] && random.chance(0.75)) {
                canvas.line(x + Math.cos(angle) * at, y + Math.sin(angle) * at, x + Math.cos(next) * at, y + Math.sin(next) * at, glass[6]);
            }
        }
    });
    canvas.ellipse(x, y, 1.8, 1.8, white[7]);
    canvas.rect(Math.round(x) - 1, Math.round(y) - 1, 2, 2, gun[0]);
}
/** A broken pane: the dark behind it, and splinters that still stand in the frame. */
function paintPane(canvas: IndexedCanvas, { random, stage }: Look): void {
    const { width, height } = canvas, noise = createNoise(random), count = random.int(9, 13), start = random.next();
    const teeth = Array.from({ length: count }, () => random.range(0.05, 0.62));
    canvas.paint((x, y) => {
        const across = (x + 0.5 - width / 2) / (width * 0.48), down = (y + 0.5 - height / 2) / (height * 0.48), edge = Math.max(Math.abs(across), Math.abs(down));
        if (edge > 1) {
            return 0;
        }
        const at = ((Math.atan2(down, across) / TAU + start + 2) % 1) * count, tooth = Math.floor(at), beside = Math.abs(at - tooth - 0.5) * 2, long = teeth[tooth] * (1 - beside);
        if (1 - edge < long) {
            // The edge of a splinter shines.
            return 1 - edge > long - 0.09 ? glass[7] : noise(x * 0.4, y * 0.4) > 0.55 ? glass[4] : glass[3];
        }
        return stage !== Stage.Cold && down > 0.2 && noise(x * 0.35, y * 0.35) > (stage === Stage.Hot ? 0.4 : 0.6) ? fire : down < -0.7 ? gun[0] : noise(x * 0.3, y * 0.3) > 0.7 ? gun[2] : gun[1];
    });
}
/** Torn cloth or a cut tyre: a dark slit with frayed edges. */
function paintSlit(canvas: IndexedCanvas, { stuff, random }: Look): void {
    const { width, height } = canvas, { light, middle } = MATERIALS[stuff], noise = createNoise(random), tilt = random.spread(0.25);
    canvas.paint((x, y) => {
        const along = (x + 0.5 - width / 2) / (width * 0.46), side = (y + 0.5 - height / 2 - along * height * tilt) / (height * 0.5), wide = Math.sqrt(Math.max(0, 1 - along * along)) * (0.35 + 0.4 * noise(x * 0.3, 5));
        const out = Math.abs(side) / Math.max(0.01, wide);
        return wide < 0.05 ? 0 : out < 0.8 ? gun[0] : out < 1.25 ? side > 0 ? light : middle : out < 2 && noise(x * 1.1, 2) > 0.72 ? light : 0;
    });
}
/** Bricks whose faces have burst off, along their courses. */
function paintChippedBricks(canvas: IndexedCanvas, look: Look): void {
    const { stuff, random } = look, { width, height } = canvas, cells = stuff === "tile" ? TILE : BRICK, { light, middle, dark } = MATERIALS[stuff];
    const reach = width * random.range(0.36, 0.46), measure = around(width / 2, height / 2, reach, reach * 0.86, lumpyOutline(random, 0.22, 5)), settled = alongCourses(cells)(measure), noise = createNoise(random);
    canvas.paint((x, y) => {
        const distance = settled(x, y), row = Math.floor(y / cells[1]), shift = row & 1 ? cells[0] / 2 : 0;
        if (distance > 1) {
            return measure(x, y) < 1.12 && noise(x * 0.8, y * 0.8) > 0.62 ? light : 0;
        }
        if (stuff === "tile") {
            // Battens lie across the dark of the loft where tiles are missing.
            const line = y % cells[1];
            return line === 1 ? light : line === 2 ? middle : settled(x, y - 2) > 1 ? gun[0] : noise(x * 0.4, y * 0.4) > 0.7 ? gun[2] : dark;
        }
        const isJoint = y % cells[1] === 0 || Math.floor(x + shift) % cells[0] === 0;
        return isJoint ? dark : distance < 0.5 && noise(x * 0.4, y * 0.4) > 0.45 ? dark : (y + 1) % cells[1] === 0 || noise(x * 0.6, y * 0.6) > 0.6 ? light : middle;
    });
}
/** Plaster that has fallen off in a piece with a sharp edge, the bricks behind it show. */
function paintBarePlaster(canvas: IndexedCanvas, look: Look): void {
    const { random } = look, { width, height } = canvas, noise = createNoise(random), [wide, high] = BRICK;
    const reach = width * random.range(0.4, 0.47), inside = around(width / 2, height / 2, reach, reach * 0.9, lumpyOutline(random, 0.3, 6));
    if (width > 14) {
        crackAround(canvas, random, reach * 0.9, reach * 0.8, random.int(2, 4), width * 0.24, { light: cream[7], middle: cream[5], dark: stone[1], bar: 0 });
    }
    canvas.paint((x, y) => {
        const distance = inside(x, y);
        if (distance > 1) {
            return 0;
        }
        if (distance > 0.8) {
            return y < height / 2 ? stone[2] : cream[7];
        }
        const row = Math.floor(y / high), shift = row & 1 ? wide / 2 : 0, isJoint = y % high === 0 || Math.floor(x + shift) % wide === 0;
        return isJoint ? stone[4] : noise(x * 0.5, y * 0.5) > 0.5 ? brick[4] : brick[3];
    });
    if (random.chance(0.6)) {
        canvas.rect(Math.floor(width / 2), Math.floor(height / 2), 2, 2, gun[0]);
    }
}
function paintBrokenCourses(canvas: IndexedCanvas, look: Look): void {
    const isWide = canvas.width > 36;
    breach(canvas, look, canvas.width * (isWide ? 0.4 : 0.36), canvas.height * (isWide ? 0.38 : 0.36), look.stuff === "tile" ? 3 : 0, alongCourses(look.stuff === "tile" ? TILE : BRICK));
}
/** Splinters lie along the grain around a small hole. */
function paintSplintered(canvas: IndexedCanvas, { random }: Look): void {
    const { width, height } = canvas;
    for (let n = random.int(6, 9); n > 0; n--) {
        const y = Math.round(height / 2 + random.spread(height * 0.3)), length = random.range(0.3, 0.75) * width, from = width / 2 - length * random.range(0.25, 0.75);
        canvas.line(from, y, from + length, y + random.spread(0.8), random.chance(0.5) ? timber[7] : timber[5]);
    }
    canvas.ellipse(width / 2, height / 2, width * 0.13, height * 0.13, gun[0]);
    canvas.set(width / 2, height / 2 + height * 0.16, timber[7]);
}
/** A sandbag has burst, its sand runs down. */
function paintBurstBag(canvas: IndexedCanvas, { random }: Look): void {
    const { width, height } = canvas, noise = createNoise(random), top = height * 0.3, reach = width * 0.2;
    canvas.paint((x, y) => {
        const below = (y - top) / (height - top), wide = reach * (0.5 + 1.5 * Math.max(0, below)), side = Math.abs(x + 0.5 - width / 2) / wide;
        if (Math.hypot((x + 0.5 - width / 2) / reach, (y + 0.5 - top) / (reach * 0.6)) < 1) {
            return gun[1];
        }
        return below > 0 && side < 1 - 0.4 * noise(x * 0.4, y * 0.2) ? noise(x * 0.9, y * 0.5) > 0.5 ? sand[7] : sand[5] : 0;
    });
}
/** A round burst in the paint around a spot of bare metal that has been pressed in. */
function paintBuckle(canvas: IndexedCanvas, { random }: Look): void {
    const { width, height } = canvas, noise = createNoise(random), inside = around(width / 2, height / 2, width * 0.42, height * 0.38, lumpyOutline(random, 0.2, 4));
    canvas.paint((x, y) => {
        const distance = inside(x, y), down = y + 0.5 - height / 2;
        return distance > 1 || bayer(x, y) > 0.7 ? 0 : distance > 0.86 ? down < 0 ? gun[2] : noise(x * 0.5, y * 0.5) > 0.4 ? steel[5] : 0 : noise(x * 0.4, y * 0.4) > 0.7 ? steel[3] : distance < 0.3 ? gun[3] : 0;
    });
    crease(canvas, random);
    crease(canvas, random);
}
/** A fold in a sheet: a dark line with a bright one below it. */
function crease(canvas: IndexedCanvas, random: VfxRandom): void {
    const angle = random.next() * Math.PI, reach = canvas.width * random.range(0.28, 0.46);
    crack(canvas, random, canvas.width / 2 - Math.cos(angle) * reach, canvas.height / 2 - Math.sin(angle) * reach, angle, reach * 2, gun[2], steel[5]);
}
/** Torn metal: still painted where it holds on (left), bent and burnt at its free end. */
function paintScrap(canvas: IndexedCanvas, { random, stage }: Look): void {
    const { width, height } = canvas, noise = createNoise(random);
    canvas.paint((x, y) => {
        const along = (x + 0.5) / width, grain = noise(x * 0.5, y * 0.5), isEdge = y === 0 || y === height - 1;
        if (stage !== Stage.Cold && along > (stage === Stage.Hot ? 0.35 : 0.7) + grain * 0.2) {
            return stage === Stage.Hot && along > 0.75 ? hot : stage === Stage.Hot ? flame : fire;
        }
        return isEdge || along > 0.9 ? steel[6] : along < 0.3 && grain > 0.4 ? gun[4] : grain > 0.66 ? rust[2] : grain > 0.35 ? steel[3] : gun[2];
    });
}
/** The outside of a torn plate in one of the paints, scratched and black at its free end. @param paint Left out for the colour of the owner, whose tones run from light to dark */
export function paintSheet(paint: RampName | undefined): Painter {
    const tones = paint ? ramp(paint) : Array.from({ length: 8 }, (_, tone) => TEAM_START + 13 - tone);
    return (canvas, { random }) => {
        const { width, height } = canvas, noise = createNoise(random);
        canvas.paint((x, y) => {
            const along = (x + 0.5) / width, grain = noise(x * 0.45, y * 0.45);
            return along + grain * 0.5 > 1.12 ? soot[1] : y === 0 || y === height - 1 ? tones[5] : grain > 0.78 ? steel[4] : grain > 0.45 ? tones[4] : tones[3];
        });
    };
}
export const FINE_PAINTERS = {
    scrap: paintScrap, speck: paintSpeck, groove: paintGroove, blister: paintBlister, bleach: paintBleach, acid: paintAcid, ripple: paintRipple, scrape: paintScrape, puncture: paintPuncture, tear: paintTear,
    star: paintStar, pane: paintPane, slit: paintSlit, bricks: paintChippedBricks, plaster: paintBarePlaster, courses: paintBrokenCourses, splintered: paintSplintered, sandbag: paintBurstBag,
    buckle: paintBuckle,
} satisfies Record<string, Painter>;
