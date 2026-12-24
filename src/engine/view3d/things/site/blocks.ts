/**
 * A building goes up in blocks. Which of them are there has to be known twice: the graphics card leaves out what has not come yet,
 * and here the pieces fall just where the walls go on. Both count with the same whole numbers.
 */
export interface Courses {
    /** Length of a block and height of a course, in world units. */
    long: number;
    high: number;
    /** What makes a block late, in world units: its height, its distance from `x`, `z`, and chance for whole groups of blocks. */
    up: number;
    reach: number;
    wave: number;
    x: number;
    z: number;
}
/** Keeps walls off the borders between two blocks: all corners of a model lie on steps of 0.4. */
export const BLOCK_OFFSET = 0.2;
/** Share of a course by which blocks come out of turn. */
export const BLOCK_CHANCE = 1.1;
/** 0..1, the same for a block every time. Whole numbers only. */
export function chance(x: number, y: number, z: number): number {
    let h = Math.imul(x, 0x8da6b343) ^ Math.imul(y, 0xd8163841) ^ Math.imul(z, 0xcb1ab31f);
    h = Math.imul(h ^ h >>> 15, 0x2c1b3c6d);
    h ^= h >>> 12;
    return (h & 0xffff) / 0xffff;
}
/** Every other course lies half a block further. */
export function bond(course: number): number {
    return (course & 1) * 0.5;
}
/** How far the work has to be for this block. */
export function findMoment({ long, high, up, reach, wave, x, z }: Courses, column: number, course: number, row: number): number {
    const shift = 0.5 - bond(course), dx = (column + shift) * long - x, dz = (row + shift) * long - z;
    return up * course * high + reach * Math.sqrt(dx * dx + dz * dz) + BLOCK_CHANCE * high * chance(column, course, row) + wave * chance(column >> 2, course >> 2, row >> 2);
}
/**
 * Vertex shader of a building with SITE: hands on what is the same for a whole part. The last number of `aLook` is below 0 and tells
 * which part of the poses is the first one that says how far the work is, see `SiteFigures`.
 */
export const SITE_VERTEX = {
    declare: `
/** How far the work is, how far it goes on while a block is fresh (below 0: hot), what makes a block late: height and distance. */
flat out vec4 vWork;
/** Where the part has its pivot in the finished model, and how late whole groups of blocks may be. */
flat out vec4 vRest;
/** Where the work begins, length and height of a block. */
flat out vec4 vGrid;`,
    main: `
    int work = int(-aLook.w - 0.5) + int(aPart.x);
    ivec2 there = ivec2((work & 255) * 3, work >> 8);
    vWork = texelFetch(uPoses, there, 0);
    vRest = texelFetch(uPoses, there + ivec2(1, 0), 0);
    vGrid = texelFetch(uPoses, there + ivec2(2, 0), 0);
    // An open house is seen from inside too. Where two faces of a wall share one place, the one that looks this way has to win.
    vec3 eye = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
    vec3 away = turned(aTurn, vec3(dot(a.xyz, aNormal), dot(b.xyz, aNormal), dot(c.xyz, aNormal)));
    place -= eye * step(dot(away, eye), 0.0) * 1.5;`,
};
export const SITE_FRAGMENT = {
    declare: `
flat in vec4 vWork;
flat in vec4 vRest;
flat in vec4 vGrid;
float blockChance(ivec3 cell) {
    uvec3 c = uvec3(cell);
    uint h = c.x * 0x8da6b343u ^ c.y * 0xd8163841u ^ c.z * 0xcb1ab31fu;
    h = (h ^ (h >> 15)) * 0x2c1b3c6du;
    h ^= h >> 12;
    return float(h & 0xffffu) / 65535.0;
}`,
    /** Goes before the shadow: what has not come yet throws none. */
    leaveOut: `
    vec3 block = vGrid.zwz, spot = (vPlace.xyz + vRest.xyz + ${BLOCK_OFFSET.toFixed(1)}) / block;
    float half_ = fract(floor(spot.y) * 0.5);
    spot += vec3(half_, 0.0, half_);
    ivec3 cell = ivec3(floor(spot));
    vec2 middle = (vec2(cell.xz) + 0.5 - half_) * block.x;
    float age = vWork.x - vWork.z * float(cell.y) * block.y - vWork.w * distance(middle, vGrid.xy)
        - ${BLOCK_CHANCE.toFixed(1)} * block.y * blockChance(cell) - vRest.w * blockChance(cell >> 2);
    if (age < 0.0) {
        discard;
    }`,
    /** Goes over the finished colour: a fresh block has bright edges, and what is not closed yet is raw inside. */
    paint: `
    if (gl_FrontFacing) {
        float fresh = age / abs(vWork.y);
        if (fresh < 1.0) {
            // In steps, as everything here has few colours.
            float bright = fresh < 0.22 ? 1.0 : fresh < 0.5 ? 0.62 : fresh < 0.75 ? 0.36 : 0.18;
            vec3 edges = (0.5 - abs(spot - vec3(cell) - 0.5)) * block, side = abs(vNormal);
            float edge = side.y > max(side.x, side.z) ? min(edges.x, edges.z) : side.x > side.z ? min(edges.y, edges.z) : min(edges.x, edges.y);
            vec3 light = vWork.y < 0.0 ? mix(vec3(0.95, 0.36, 0.10), vec3(1.0, 0.86, 0.52), bright) : mix(vec3(0.62, 0.78, 0.92), vec3(1.0, 1.0, 0.96), bright);
            float shine = edge < max(1.7, uPixel3.x * 0.8) ? bright : fresh < 0.22 ? 0.3 : 0.0;
            seen.color = mix(seen.color, light, shine);
            seen.glow = max(seen.glow, shine * 0.75);
        }
    }
    else {
        // Studs in the dark, one for every half block.
        float stud = step(0.8, fract((spot.x + spot.z) * 2.0));
        seen = Weathered(toneOf(${40}, 0.6 + 1.2 * stud) * vec3(0.92, 0.92, 1.0), 0.0, 0.0, 1.0);
    }`,
};
