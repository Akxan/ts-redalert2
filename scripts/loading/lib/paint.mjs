import { World } from './World.mjs';
import { develop } from './develop.mjs';
import { choosePalette, clean, toIndices } from './picture.mjs';
import { paintSky } from './sky.mjs';
import { F, LAYERS, STRIDE } from './tracer.mjs';
import { clamp } from './math.mjs';

/** What a pixel is made of, for the effects of the running picture. */
export const MATTER = { none: 0, water: 1, lamp: 2, ground: 3, cloth: 4 };
/** Steps of depth in the guide of a plane, the nearest one is 1. */
export const DEPTHS = 31;

/**
 * Builds, measures and paints one scene. Returns its planes from back to front, each { name, x, y, width, height, indices }
 * with 0 for nothing, and the palette (OKLab) of indices 1 and up. Extra planes: `name.light` = the same under the light of
 * scene.lights[light], only where that differs; `name.guide` = matter + 8 * depth step.
 */
export async function paint(scene, { samples = 5, jobs, only, log = () => { } } = {}) {
    const [width, height] = scene.size, size = { width, height, horizon: scene.camera.horizon };
    const world = new World({ width, height, camera: scene.camera, sun: scene.sun, lamps: scene.lamps });
    scene.build(world);
    log(`${world.things.length} things, ${world.meshes.length} meshes`);
    const raw = [], sky = await paintSky(size, scene.sky, { jobs });
    if (!only || only.includes('sky')) {
        const base = await paintSky(size, scene.sky, { jobs, plane: '' });
        raw.push(cut('sky', base.lab, null, width, base.rows, 0));
    }
    for (const plane of new Set((scene.sky.clouds ?? []).map((c) => c.plane).filter((name) => name && (!only || only.includes(name))))) {
        const margin = scene.sky.margin ?? 64, art = await paintSky(size, scene.sky, { jobs, plane, x0: -margin, width: width + margin * 2 });
        raw.push(cut(plane, art.lab, art.cover, art.width, art.rows, -margin));
    }
    log('sky');
    const step = STRIDE * LAYERS;
    for (const [i, name] of world.planes.entries()) {
        if (only && !only.includes(name)) {
            continue;
        }
        const film = await world.trace({ plane: i, samples, rays: scene.rays ?? 5, jobs });
        const lit = scene.lights ?? {}, dark = (scene.lamps ?? []).reduce((all, l) => { all[l.channel ?? 0] = 1; return all; }, [0, 0, 0, 0]);
        for (const channels of Object.values(lit)) {
            channels.forEach((k, c) => { if (k) dark[c] = 0; });
        }
        const base = develop({ film, world, sky, mood: scene.mood, lights: dark });
        scene.finish?.({ name, film, world, ...base });
        raw.push(cut(name, base.lab, base.solid, width, height, 0));
        for (const [light, channels] of Object.entries(lit)) {
            const other = develop({ film, world, sky, mood: scene.mood, lights: dark.map((k, c) => k + (channels[c] ?? 0)) }), differs = new Uint8Array(width * height);
            let any = false;
            for (let p = 0; p < differs.length; p++) {
                if (base.solid[p] && Math.hypot(base.lab[p * 3] - other.lab[p * 3], base.lab[p * 3 + 1] - other.lab[p * 3 + 1], base.lab[p * 3 + 2] - other.lab[p * 3 + 2]) > 0.014) {
                    differs[p] = 1;
                    any = true;
                }
            }
            if (any) {
                raw.push(cut(`${name}.${light}`, other.lab, differs, width, height, 0));
            }
        }
        if (scene.guides?.includes(name)) {
            raw.push({ ...cut(`${name}.guide`, base.lab, base.solid, width, height, 0), guide: guideOf(film, base.solid, world, step) });
        }
        log(name);
    }
    if (scene.marker && (!only || only.includes('marker'))) {
        for (let i = 0; i < (scene.marker.frames ?? 1); i++) {
            const { lab, solid } = await paintMarker(scene, i, { samples: Math.max(4, samples), jobs });
            raw.push(cut(i ? `marker.${i}` : 'marker', lab, solid, ...MARKER, 0));
        }
        log('marker');
    }
    // One palette for everything that is seen together.
    const colored = raw.filter((p) => !p.guide), count = colored.reduce((sum, p) => sum + p.solid.length, 0), lab = new Float32Array(count * 3), mask = new Uint8Array(count);
    let at = 0;
    for (const p of colored) {
        lab.set(p.lab, at * 3);
        mask.set(p.solid, at);
        at += p.solid.length;
    }
    const palette = choosePalette(lab, scene.colors ?? 112, { mask });
    log('palette');
    const planes = raw.map(({ name, x, y, width: w, height: h, lab: own, solid, guide }) => {
        const indices = new Uint8Array(w * h);
        if (guide) {
            for (let j = 0; j < h; j++) {
                for (let i = 0; i < w; i++) {
                    indices[j * w + i] = guide[(y + j) * width + x + i];
                }
            }
        }
        else {
            const found = clean(toIndices(own, palette, solid), w, h, palette, { solid });
            for (let i = 0; i < indices.length; i++) {
                indices[i] = solid[i] ? found[i] + 1 : 0;
            }
        }
        return { name, x, y, width: w, height: h, indices };
    });
    log('done');
    return { width, height, world, palette, planes, points: scene.points?.(world) ?? {} };
}

/** Room of the marker in pixels; the middle of the lowest row stands on the way. */
const MARKER = [128, 64];
/**
 * What travels along the gauge, seen from the side: scene.marker = { scale: pixels per metre, frames, put(world, frame), sun, mood }.
 * Things stand at distance MARKER_FAR on height 0 and face to the right.
 */
export const MARKER_FAR = 400;
async function paintMarker(scene, frame, { samples, jobs }) {
    const [width, height] = MARKER, { scale, put, sun, mood } = scene.marker;
    const world = new World({ width, height, camera: { x: width / 2, horizon: height, focus: scale * MARKER_FAR, eye: 0 }, sun: sun ?? { side: -62, up: 44, soft: 0.02 } });
    put(world, frame);
    const film = await world.trace({ samples, rays: 6, jobs }), sky = { rows: 1, lab: new Float32Array(width * 3) };
    return develop({ film, world, sky, mood: { key: ['#fff0d8', 3.4], zenith: ['#8a92c8', 0.9], side: ['#8a86b8', 0.7], ground: ['#7a5a6a', 0.35], rim: '#fff0c8', line: '#100e1c', steps: 26, ...mood, haze: () => [0, [0, 0, 0]] } });
}

/** The smallest rectangle that holds everything solid. */
function cut(name, lab, solid, width, height, left) {
    let [x0, y0, x1, y1] = solid ? [width, height, 0, 0] : [0, 0, width, height];
    for (let y = 0; solid && y < height; y++) {
        for (let x = 0; x < width; x++) {
            if (solid[y * width + x]) {
                x0 = Math.min(x0, x);
                x1 = Math.max(x1, x + 1);
                y0 = Math.min(y0, y);
                y1 = Math.max(y1, y + 1);
            }
        }
    }
    if (x1 <= x0) {
        return { name, x: 0, y: 0, width: 0, height: 0, lab: new Float32Array(0), solid: new Uint8Array(0) };
    }
    const w = x1 - x0, h = y1 - y0, own = new Float32Array(w * h * 3), full = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
        const from = (y0 + y) * width + x0;
        own.set(lab.subarray(from * 3, (from + w) * 3), y * w * 3);
        solid ? full.set(solid.subarray(from, from + w), y * w) : full.fill(1, y * w, (y + 1) * w);
    }
    return { name, x: x0 + left, y: y0, width: w, height: h, lab: own, solid: full };
}

function guideOf(film, solid, { looks }, step) {
    const out = new Uint8Array(solid.length);
    let near = Infinity, far = 0;
    for (let i = 0; i < out.length; i++) {
        if (film[i * step]) {
            near = Math.min(near, film[i * step + F.depth]);
            far = Math.max(far, film[i * step + F.depth]);
        }
    }
    for (let i = 0; i < out.length; i++) {
        const a = i * step;
        if (!film[a]) {
            continue;
        }
        const look = looks[film[a] - 1], surface = film[a + F.surface], paint = look.paints?.[surface];
        const shines = surface >= 1240 || paint?.glow || paint?.light?.(film[a + F.u], film[a + F.v], film[a + F.x], film[a + F.y], film[a + F.depth]);
        // Dry places of a wet street stay still.
        const wet = paint?.mirror && !(paint.wet?.(film[a + F.x], film[a + F.depth]) < 0.35);
        const matter = look.matter ?? (wet ? 'water' : shines ? 'lamp' : film[a + F.ny] > 0.8 ? 'ground' : 'none');
        out[i] = MATTER[matter] + 8 * (1 + Math.round(clamp(Math.log(film[a + F.depth] / near) / Math.log(far / near)) * (DEPTHS - 1)));
    }
    return out;
}
