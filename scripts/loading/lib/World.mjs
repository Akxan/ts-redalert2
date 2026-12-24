import { cpus } from 'node:os';
import { Worker } from 'node:worker_threads';
import { Bvh } from '../../icons/render/Bvh.mjs';
import { DEGREE, normalize } from './math.mjs';
import { LAYERS, STRIDE } from './tracer.mjs';

const shared = (Type, source) => {
    const out = new Type(new SharedArrayBuffer(source.length * Type.BYTES_PER_ELEMENT));
    out.set(source);
    return out;
};

/** All things of a scene with their places. Distances in metres, `at` = [right, up, distance from the eye]. */
export class World {
    constructor({ width, height, camera, sun, lamps = [] }) {
        Object.assign(this, { width, height, camera, lamps });
        // Direction towards the sun, seen from the eye: `side` degrees to the right of the view, `up` above the horizon.
        const a = sun.side * DEGREE, b = sun.up * DEGREE, to = [Math.sin(a) * Math.cos(b), Math.sin(b), -Math.cos(a) * Math.cos(b)], side = normalize([-to[2], 0, to[0]]);
        this.sun = { to, side, up: [to[1] * side[2] - to[2] * side[1], to[2] * side[0] - to[0] * side[2], to[0] * side[1] - to[1] * side[0]], soft: sun.soft ?? 0.02 };
        this.meshes = [];
        this.sources = new Map();
        this.things = [];
        this.looks = [];
        this.pictures = new Map();
        /** Names of the planes from back to front. They become layers that move against each other. */
        this.planes = [];
        this.plane = 'scene';
    }

    /** Everything put from now on belongs to this plane. */
    set plane(name) {
        this.current = this.planes.indexOf(name);
        this.next = name;
    }

    #mesh(source) {
        let i = this.sources.get(source);
        if (i === undefined) {
            const bvh = new Bvh(source.positions, new Uint8Array(source.positions.length / 9)), nodes = bvh.nodes;
            let texels = null;
            if (source.picture) {
                texels = this.pictures.get(source.picture);
                if (!texels) {
                    this.pictures.set(source.picture, texels = shared(Uint8Array, source.picture.texels));
                }
            }
            i = this.meshes.push({
                bounds: shared(Float32Array, bvh.bounds.subarray(0, nodes * 6)), first: shared(Int32Array, bvh.first.subarray(0, nodes)), size: shared(Int32Array, bvh.size.subarray(0, nodes)), axis: shared(Uint8Array, bvh.axis.subarray(0, nodes)),
                data: shared(Float32Array, bvh.data), order: shared(Int32Array, bvh.order), normals: shared(Float32Array, source.normals), uv: shared(Float32Array, source.uv),
                texels, across: source.picture?.width ?? 0, paint: source.paint ? shared(Uint16Array, source.paint) : null,
                mirror: source.paints?.some((p) => p.mirror) ? source.paints.map((p) => p.mirror ?? null) : null,
            }) - 1;
            this.sources.set(source, i);
        }
        return i;
    }

    /**
     * Puts a thing into the picture. `yaw` = degrees around the upright axis (0 faces right, 90 away, 180 left),
     * `hidden` = only its shadow is seen, `dull` = water does not mirror it,
     * `pitch` lifts its nose, `roll` tips it over its length. Everything else describes how it is painted, see develop.mjs.
     */
    put(source, { at = [0, 0, 0], yaw = 0, pitch = 0, roll = 0, scale = 1, weight = 1, reach, casts = true, fine = false, hidden = false, dull = false, ...look } = {}) {
        const [cy, sy, cp, sp, cr, sr] = [yaw, pitch, roll].flatMap((v) => [Math.cos(v * DEGREE), Math.sin(v * DEGREE)]);
        const rows = (a, b) => a.map((row) => [0, 1, 2].map((c) => row[0] * b[0][c] + row[1] * b[1][c] + row[2] * b[2][c]));
        const r = rows(rows([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]], [[cp, -sp, 0], [sp, cp, 0], [0, 0, 1]]), [[1, 0, 0], [0, cr, -sr], [0, sr, cr]]);
        const t = [at[0], at[1], -at[2]], matrix = new Float64Array(12), inverse = new Float64Array(12);
        for (let i = 0; i < 3; i++) {
            for (let j = 0; j < 3; j++) {
                matrix[i * 4 + j] = r[i][j] * scale;
                inverse[i * 4 + j] = r[j][i] / scale;
            }
            matrix[i * 4 + 3] = t[i];
            inverse[i * 4 + 3] = -(r[0][i] * t[0] + r[1][i] * t[1] + r[2][i] * t[2]) / scale;
        }
        if (this.current < 0) {
            this.current = this.planes.push(this.next) - 1;
        }
        const mesh = this.#mesh(source), b = this.meshes[mesh].bounds, low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
        for (let k = 0; k < 8; k++) {
            const p = [b[k & 1 ? 3 : 0], b[k & 2 ? 4 : 1], b[k & 4 ? 5 : 2]];
            for (let i = 0; i < 3; i++) {
                const v = matrix[i * 4] * p[0] + matrix[i * 4 + 1] * p[1] + matrix[i * 4 + 2] * p[2] + matrix[i * 4 + 3];
                low[i] = Math.min(low[i], v);
                high[i] = Math.max(high[i], v);
            }
        }
        this.things.push({ mesh, matrix, inverse, scale, weight, casts, fine, hidden, dull, plane: this.current, reach: reach ?? 4 * scale, box: [...low, ...high] });
        this.looks.push({ name: source.name, paints: source.paints, at, scale, ...look });
        const placed = ([x, y, z]) => {
            const v = [0, 1, 2].map((k) => matrix[k * 4] * x + matrix[k * 4 + 1] * y + matrix[k * 4 + 2] * z + matrix[k * 4 + 3]);
            return [v[0], v[1], -v[2]];
        };
        return { placed, point: (name, i = 0) => placed(source.points[name][i]) };
    }

    /** Where a place lies in the picture. */
    project([x, y, d]) {
        const { camera } = this;
        return [camera.x + (camera.focus * (x - (camera.side ?? 0))) / d, camera.horizon - (camera.focus * (y - camera.eye)) / d];
    }

    /** The place at distance `d` that is seen at a pixel. */
    placeAt(px, py, d) {
        const { camera } = this;
        return [(camera.side ?? 0) + ((px - camera.x) / camera.focus) * d, camera.eye + ((camera.horizon - py) / camera.focus) * d, d];
    }

    /** Distance at which level ground of a height is seen in row `py`. */
    depthAt(py, height = 0) {
        return (this.camera.focus * (this.camera.eye - height)) / (py - this.camera.horizon);
    }

    #tree() {
        const { things } = this, bounds = [], child = [], item = [];
        const build = (list) => {
            const node = child.length, box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
            for (const i of list) {
                for (let k = 0; k < 3; k++) {
                    box[k] = Math.min(box[k], things[i].box[k]);
                    box[k + 3] = Math.max(box[k + 3], things[i].box[k + 3]);
                }
            }
            bounds.push(...box);
            child.push(0);
            item.push(list.length === 1 ? list[0] : -1);
            if (list.length > 1) {
                const wide = [0, 1, 2].map((k) => { const c = list.map((i) => things[i].box[k] + things[i].box[k + 3]); return Math.max(...c) - Math.min(...c); });
                const axis = wide.indexOf(Math.max(...wide)), sorted = [...list].sort((a, b) => things[a].box[axis] + things[a].box[axis + 3] - things[b].box[axis] - things[b].box[axis + 3]), half = sorted.length >> 1;
                build(sorted.slice(0, half));
                child[node] = child.length;
                build(sorted.slice(half));
            }
        };
        build(things.map((_, i) => i));
        return { bounds: shared(Float64Array, bounds), child: shared(Int32Array, child), item: shared(Int32Array, item) };
    }

    /** The part of the picture that the things of a plane can fill. */
    boundsOf(plane) {
        const box = [this.width, this.height, 0, 0];
        for (const { box: b, hidden, ...thing } of this.things) {
            if (thing.plane !== plane || hidden) {
                continue;
            }
            const far = -b[2], near = -b[5];
            if (near < 1) {
                return [0, 0, this.width, this.height];
            }
            for (const d of [near, far]) {
                for (const [x, y] of [[b[0], b[1]], [b[3], b[4]]]) {
                    const [px, py] = this.project([x, y, d]);
                    box[0] = Math.min(box[0], Math.floor(px) - 1);
                    box[1] = Math.min(box[1], Math.floor(py) - 1);
                    box[2] = Math.max(box[2], Math.ceil(px) + 1);
                    box[3] = Math.max(box[3], Math.ceil(py) + 1);
                }
            }
        }
        return [Math.max(0, box[0]), Math.max(0, box[1]), Math.min(this.width, box[2]), Math.min(this.height, box[3])];
    }

    /** Measures one plane of the picture in several threads. Returns the film, see tracer.mjs. */
    async trace({ plane = 0, samples = 4, rays = 4, jobs = Math.max(2, Math.floor(cpus().length / 3)), region = this.boundsOf(plane) } = {}) {
        const { width, height, camera, sun, meshes } = this;
        const film = new Float32Array(new SharedArrayBuffer(width * height * STRIDE * LAYERS * 4)), next = new Int32Array(new SharedArrayBuffer(4));
        const lamps = this.lamps.map((l) => ({ near: 3, reach: 20, power: 1, channel: 0, ...l, at: [l.at[0], l.at[1], -l.at[2]] }));
        const workerData = { stage: { width, height, camera, sun, lamps, samples, rays, meshes, instances: this.things.map(({ box, ...t }) => t), tree: this.#tree(), film, plane }, region, next };
        await Promise.all(Array.from({ length: jobs }, () => new Promise((finish, fail) => {
            const worker = new Worker(new URL('./worker.mjs', import.meta.url), { workerData });
            worker.on('error', fail);
            worker.on('exit', (code) => (code ? fail(new Error(`the tracer stopped with ${code}`)) : finish()));
        })));
        return film;
    }
}
