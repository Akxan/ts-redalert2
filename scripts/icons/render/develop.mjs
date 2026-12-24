import { EFFECT, HERO, SKY } from './Tracer.mjs';
import { clamp, light, smooth, toScreen } from './math.mjs';

const OUTLINE = light('#0b0d18');

/** Smooths the scattered light without crossing edges, so few rays are enough. */
function smoothAmbient(film, passes) {
    const { width, height, kind, normal, point, depth } = film;
    let source = film.ambient, target = new Float32Array(source.length);
    const weights = [0.375, 0.25, 0.0625];
    for (let pass = 0; pass < passes; pass++) {
        const step = 1 << pass;
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                const p = y * width + x, q = p * 3;
                if (kind[p] === SKY) {
                    target[q] = source[q];
                    target[q + 1] = source[q + 1];
                    target[q + 2] = source[q + 2];
                    continue;
                }
                const nx = normal[q], ny = normal[q + 1], nz = normal[q + 2];
                const near = 1 / (depth[p] * 0.004 * step + 1e-6);
                let r = 0, g = 0, b = 0, sum = 0;
                for (let j = -2; j <= 2; j++) {
                    const v = y + j * step;
                    if (v < 0 || v >= height) {
                        continue;
                    }
                    for (let i = -2; i <= 2; i++) {
                        const u = x + i * step;
                        if (u < 0 || u >= width) {
                            continue;
                        }
                        const o = v * width + u, e = o * 3;
                        if (kind[o] === SKY) {
                            continue;
                        }
                        const same = nx * normal[e] + ny * normal[e + 1] + nz * normal[e + 2];
                        if (same < 0.5) {
                            continue;
                        }
                        // Distance from the plane of the middle pixel.
                        const off = Math.abs((point[e] - point[q]) * nx + (point[e + 1] - point[q + 1]) * ny + (point[e + 2] - point[q + 2]) * nz) * near;
                        if (off > 3) {
                            continue;
                        }
                        const w = weights[i < 0 ? -i : i] * weights[j < 0 ? -j : j] * same ** 8 * Math.exp(-off * off);
                        r += source[e] * w;
                        g += source[e + 1] * w;
                        b += source[e + 2] * w;
                        sum += w;
                    }
                }
                target[q] = sum > 0 ? r / sum : source[q];
                target[q + 1] = sum > 0 ? g / sum : source[q + 1];
                target[q + 2] = sum > 0 ? b / sum : source[q + 2];
            }
        }
        [source, target] = [target, source === film.ambient ? new Float32Array(source.length) : source];
    }
    return source;
}

/** Brighter on outer corners, darker in folds and behind silhouettes: the drawn look. */
function drawEdges(film, picture) {
    const { width, height, kind, normal, point, depth, surface } = film;
    const gain = new Float32Array(width * height).fill(1);
    const shine = new Float32Array(width * height);
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const p = y * width + x;
            if (kind[p] === SKY || kind[p] === EFFECT) {
                continue;
            }
            const weight = kind[p] === HERO ? 1 : 0.5;
            for (let side = 0; side < 2; side++) {
                const o = side ? p + width : p + 1;
                if ((side ? y + 1 >= height : x + 1 >= width) || kind[o] !== kind[p]) {
                    continue;
                }
                const a = p * 3, b = o * 3;
                const ex = point[a] - point[b], ey = point[a + 1] - point[b + 1], ez = point[a + 2] - point[b + 2];
                const same = normal[a] * normal[b] + normal[a + 1] * normal[b + 1] + normal[a + 2] * normal[b + 2];
                const across = Math.abs(ex * normal[a] + ey * normal[a + 1] + ez * normal[a + 2]);
                const acrossBack = Math.abs(ex * normal[b] + ey * normal[b + 1] + ez * normal[b + 2]);
                const unit = depth[p] / height;
                const jump = Math.min(across, acrossBack) / unit;
                if (jump > 1.6) {
                    // The farther side gets the dark line.
                    const far = depth[o] > depth[p] ? o : p;
                    gain[far] = Math.min(gain[far], 1 - 0.72 * weight * smooth(1.6, 5, jump));
                }
                else if (same < 0.88) {
                    const outer = ex * (normal[a] - normal[b]) + ey * (normal[a + 1] - normal[b + 1]) + ez * (normal[a + 2] - normal[b + 2]) > 0;
                    const k = weight * smooth(0.88, 0.5, same);
                    if (outer) {
                        shine[p] = Math.max(shine[p], k * 0.55);
                        shine[o] = Math.max(shine[o], k * 0.3);
                    }
                    else {
                        gain[p] = Math.min(gain[p], 1 - 0.5 * k);
                        gain[o] = Math.min(gain[o], 1 - 0.5 * k);
                    }
                }
                else if (surface[p] !== surface[o] && kind[p] === HERO) {
                    gain[o] = Math.min(gain[o], 0.8);
                }
            }
        }
    }
    for (let p = 0; p < width * height; p++) {
        const k = gain[p] * (1 + shine[p]);
        const add = shine[p] * 0.05 * gain[p];
        for (let c = 0; c < 3; c++) {
            picture[p * 3 + c] = picture[p * 3 + c] * k + add;
        }
    }
}

/** Dark line around the subject, `radius` pixels wide, softer towards the outside. */
function drawOutline(film, picture, radius, strength) {
    const { width, height, hero } = film;
    const reach = Math.ceil(radius + 1);
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const p = y * width + x;
            if (hero[p] > 0.99) {
                continue;
            }
            let near = 0;
            for (let j = -reach; j <= reach; j++) {
                for (let i = -reach; i <= reach; i++) {
                    const u = x + i, v = y + j;
                    if (u < 0 || v < 0 || u >= width || v >= height || film.kind[v * width + u] === EFFECT) {
                        continue;
                    }
                    const h = hero[v * width + u];
                    if (h > 0.4) {
                        near = Math.max(near, clamp(radius + 0.5 - Math.hypot(i, j)) * h);
                    }
                }
            }
            const k = near * (1 - hero[p]) * strength;
            for (let c = 0; c < 3; c++) {
                picture[p * 3 + c] += (OUTLINE[c] - picture[p * 3 + c]) * k;
            }
        }
    }
}

function blur(source, width, height, radius) {
    // Three box passes come close to a Gaussian.
    let from = source.slice(), to = new Float32Array(source.length);
    const run = (count, lines, step, line) => {
        for (let l = 0; l < lines; l++) {
            for (let c = 0; c < 3; c++) {
                let sum = 0;
                const at = (i) => from[(l * line + (i < 0 ? 0 : i >= count ? count - 1 : i) * step) * 3 + c];
                for (let i = -radius; i <= radius; i++) {
                    sum += at(i);
                }
                for (let i = 0; i < count; i++) {
                    to[(l * line + i * step) * 3 + c] = sum / (radius * 2 + 1);
                    sum += at(i + radius + 1) - at(i - radius);
                }
            }
        }
        [from, to] = [to, from];
    };
    for (let pass = 0; pass < 3; pass++) {
        run(width, height, 1, width);
        run(height, width, width, 1);
    }
    return from;
}

/** Light sources shine into the lens: soft halos and crisp stars, painted over everything. */
function drawGlares(film, picture, glares, camera) {
    const { width, height } = film;
    for (const { at, size, color, rays = 0, turn = 0, core = 0, thin = 26 } of glares) {
        const [sx, sy, depth] = camera.project(at);
        const x0 = ((sx + 1) / 2) * width, y0 = ((1 - sy) / 2) * height;
        const radius = (size / depth / camera.halfHeight / 2) * height;
        for (let y = Math.max(0, Math.floor(y0 - radius)); y < Math.min(height, y0 + radius); y++) {
            for (let x = Math.max(0, Math.floor(x0 - radius)); x < Math.min(width, x0 + radius); x++) {
                const u = (x + 0.5 - x0) / radius, v = (y + 0.5 - y0) / radius;
                const d = Math.hypot(u, v);
                if (d >= 1) {
                    continue;
                }
                let k;
                if (rays) {
                    const wave = Math.abs(Math.cos((Math.atan2(v, u) + turn) * (rays / 2)));
                    k = clamp((1 - d) ** 1.5 * wave ** (thin * d + 1) * 2.2) + clamp(1 - d * 5) * 1.5;
                }
                else {
                    k = (1 - d) ** 2.6 + (core ? clamp(1 - d / core) * 2 : 0);
                }
                // Whatever stands well in front of the light covers most of it.
                k *= film.depth[y * width + x] < depth * 0.93 ? 0.14 : 1;
                for (let c = 0; c < 3; c++) {
                    picture[(y * width + x) * 3 + c] += color[c] * k;
                }
            }
        }
    }
}

/** Narrow frame inside the picture. The subject stands in front of it. */
function drawFrame(film, picture, frame) {
    const { width, height, hero } = film;
    const unit = width / 240;
    const [outer, line, inner] = [light(frame.outer), light(frame.line), light(frame.outer)];
    const bright = light(frame.bright);
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const left = x, right = width - 1 - x, top = y, bottom = height - 1 - y;
            const d = Math.min(left, right, top, bottom) / unit;
            if (d >= 9) {
                continue;
            }
            const p = y * width + x;
            const keep = hero[p];
            let color, k;
            if (d < 2.5) {
                color = outer;
                k = 1;
            }
            else if (d < 5) {
                color = Math.min(left, top) < Math.min(right, bottom) ? bright : line;
                k = 1;
            }
            else {
                color = inner;
                k = 0.55 * (1 - (d - 5) / 4);
            }
            for (let c = 0; c < 3; c++) {
                const v = picture[p * 3 + c];
                picture[p * 3 + c] = v + (color[c] - v) * k * (1 - keep);
            }
        }
    }
}

/** Highlights roll off softly, colours stay rich. */
const curve = (v) => (v * (v * 1.9 + 0.18)) / (v * (v * 1.78 + 0.92) + 0.14);

/** Turns the measured light into an 8 bit picture of half the size. */
export function develop(film, scene) {
    const { width, height, direct, albedo, glow } = film;
    const { grade, camera } = scene;
    const ambient = smoothAmbient(film, 4);
    const picture = new Float32Array(width * height * 3);
    for (let i = 0; i < picture.length; i++) {
        picture[i] = direct[i] + albedo[i] * ambient[i];
    }
    drawEdges(film, picture);
    drawOutline(film, picture, scene.outline ?? 2.2, 0.92);
    for (let i = 0; i < picture.length; i++) {
        picture[i] += glow[i];
    }
    if (scene.frame) {
        drawFrame(film, picture, scene.frame);
    }
    const near = blur(glow, width, height, Math.round(width / 160)), far = blur(glow, width, height, Math.round(width / 40));
    for (let i = 0; i < picture.length; i++) {
        picture[i] += near[i] * 0.4 + far[i] * 0.55;
    }
    drawGlares(film, picture, scene.glares, camera);
    const w = width >> 1, h = height >> 1;
    const small = new Float32Array(w * h * 3);
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            const u = (x + 0.5) / w - 0.5, v = (y + 0.5) / h - 0.45;
            const corner = 1 - grade.vignette * smooth(0.28, 0.78, Math.hypot(u, v));
            for (let c = 0; c < 3; c++) {
                let sum = 0;
                for (const o of [0, 1, width, width + 1]) {
                    sum += toScreen(curve(picture[((y * 2) * width + x * 2 + o) * 3 + c] * grade.exposure * corner));
                }
                small[(y * w + x) * 3 + c] = sum / 4;
            }
        }
    }
    const out = new Uint8Array(w * h * 3);
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            const q = (y * w + x) * 3;
            const rgb = [0, 0, 0];
            for (let c = 0; c < 3; c++) {
                const v = small[q + c];
                const l = small[(y * w + Math.max(0, x - 1)) * 3 + c], r = small[(y * w + Math.min(w - 1, x + 1)) * 3 + c];
                const t = small[(Math.max(0, y - 1) * w + x) * 3 + c], b = small[(Math.min(h - 1, y + 1) * w + x) * 3 + c];
                rgb[c] = v + (v - (l + r + t + b) / 4) * grade.sharpen;
            }
            const grey = rgb[0] * 0.3 + rgb[1] * 0.59 + rgb[2] * 0.11;
            for (let c = 0; c < 3; c++) {
                const v = grey + (rgb[c] - grey) * grade.saturation;
                out[q + c] = Math.round(clamp((v - 0.45) * grade.contrast + 0.45) * 255);
            }
        }
    }
    return { width: w, height: h, rgb: out };
}
