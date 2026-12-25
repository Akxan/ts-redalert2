// Runs in the browser: draws models out of finished packs the way the game shows them. Called by preview.mjs.
// Everything is in world units; y is up.
(() => {
    const VERTEX = `#version 300 es
        layout(location=0) in vec3 aPosition; layout(location=1) in uvec2 aPart; layout(location=2) in vec3 aNormal; layout(location=3) in vec2 aTexel;
        uniform sampler2D uParts; uniform mat4 uView;
        out vec3 vNormal; out vec2 vTexel; flat out uint vKind;
        void main() {
            int p = int(aPart.x);
            mat4 m = mat4(texelFetch(uParts, ivec2(0, p), 0), texelFetch(uParts, ivec2(1, p), 0), texelFetch(uParts, ivec2(2, p), 0), texelFetch(uParts, ivec2(3, p), 0));
            float shown = m[3].w; m[3].w = 1.0;
            vNormal = mat3(m) * aNormal; vTexel = aTexel; vKind = aPart.y & 7u;
            gl_Position = shown > 0.5 ? uView * (m * vec4(aPosition * 0.4, 1.0)) : vec4(2.0, 2.0, 2.0, 1.0);
        }`;
    const SURFACE = `#version 300 es
        precision highp float; precision highp int;
        in vec3 vNormal; in vec2 vTexel; flat in uint vKind;
        uniform sampler2D uPicture; uniform int uLevel;
        layout(location=0) out vec4 oSpot; layout(location=1) out vec4 oNormal;
        void main() {
            vec4 q = texelFetch(uPicture, ivec2(vTexel) >> uLevel, uLevel);
            if (q.r == 0.0) discard;
            oSpot = vec4(q.rg, float(vKind) / 255.0, 1.0);
            oNormal = vec4(normalize(vNormal) * 0.5 + 0.5, gl_FrontFacing ? 1.0 : 0.0);
        }`;
    const SCREEN = '#version 300 es\nvoid main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4.0 - 1.0, 0.0, 1.0); }';
    const LIGHT = `#version 300 es
        precision highp float; precision highp int;
        uniform sampler2D uSpot, uNormal, uDepth, uShadow, uPalette;
        uniform vec3 uRight, uUp, uBack, uCenter, uSun; uniform vec2 uSize; uniform float uScale, uDeep, uAge, uSnow, uWet, uNight; uniform bool uGround; uniform mat4 uSunView;
        out vec4 oColor;
        float hash(vec2 p) { return fract(sin(dot(floor(p), vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p) { vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(p), hash(p + vec2(1, 0)), f.x), mix(hash(p + vec2(0, 1)), hash(p + vec2(1, 1)), f.x), f.y); }
        vec3 tone(int first, float t) { return texelFetch(uPalette, ivec2(first + int(clamp(floor(t + 0.5), 0.0, 7.0)), 0), 0).rgb; }
        float depthAt(ivec2 p) { return uDeep * (1.0 - 2.0 * texelFetch(uDepth, p, 0).r); }
        bool solid(ivec2 p) { return texelFetch(uSpot, p, 0).a > 0.5; }
        vec2 plane(ivec2 p) { return (vec2(p) + 0.5 - uSize * 0.5) / uScale; }
        float groundDepth(vec2 q) { return -(uCenter.y + uUp.y * q.y) / uBack.y; }
        float lit(vec3 p, vec3 n) {
            vec4 s = uSunView * vec4(p + n * 2.5 + uSun * 1.5, 1.0); vec3 c = s.xyz * 0.5 + 0.5; vec2 size = vec2(textureSize(uShadow, 0));
            float sum = 0.0;
            for (int i = 0; i < 4; i++) sum += texture(uShadow, c.xy + (vec2(i & 1, i >> 1) - 0.5) * 0.7 / size).r < c.z - 0.0006 ? 0.0 : 1.0;
            return sum >= 2.0 ? 1.0 : 0.0;
        }
        // Colours of the ramps (see palette.mjs); the first index of each is filled in by the caller.
        const int RUST = /*brick*/0, COPPER = /*copper*/0, SNOW = /*snow*/0, FIELD = /*field*/0, TEAL = /*teal*/0, LEAF = /*leaf*/0;
        int classOf(int i, int kind) { return kind > 0 ? kind : texelFetch(uPalette, ivec2(i, 2), 0).r == 0.0 ? 4 : int(texelFetch(uPalette, ivec2(i, 2), 0).r * 255.0 + 0.5); }
        void main() {
            ivec2 at = ivec2(gl_FragCoord.xy); vec2 q = plane(at); bool body = solid(at);
            float d = body ? depthAt(at) : groundDepth(q); vec3 p = uCenter + uRight * q.x + uUp * q.y + uBack * d;
            vec3 n = vec3(0, 1, 0), color; float gloss = 0.0, own = 0.0, order = 0.0, sky = 1.0; bool holds = true;
            if (body) {
                vec4 spot = texelFetch(uSpot, at, 0); n = normalize(texelFetch(uNormal, at, 0).xyz * 2.0 - 1.0);
                int index = int(spot.r * 255.0 + 0.5), g = int(spot.g * 255.0 + 0.5), kind = classOf(index, int(spot.b * 255.0 + 0.5));
                order = float(g >> 4); sky = float(g & 15) / 15.0;
                color = texelFetch(uPalette, ivec2(index, 0), 0).rgb; vec4 more = texelFetch(uPalette, ivec2(index, 1), 0);
                own = more.r; gloss = more.g; holds = more.a > 0.5;
                float reach = uAge * 0.72, stage = order > 0.0 ? (order - 15.0 * (1.0 - reach)) / 15.0 : -1.0;
                if (stage > 0.0) {
                    float bright = dot(color, vec3(0.3, 0.59, 0.11));
                    if (kind == 1) { color = stage < 0.1 ? mix(color, tone(COPPER, 3.0 + bright * 3.0), 0.55) : stage < 0.32 ? tone(RUST, 3.0 + bright * 2.0) : stage < 0.52 ? tone(COPPER, 2.0 + bright * 2.0) : tone(RUST, 1.0 + bright * 1.6); gloss = 0.0; }
                    else if (kind == 5) { color = mix(color, tone(TEAL, 3.4 + bright * 4.0) + vec3(0.03, 0.1, 0.0), stage < 0.12 ? 0.4 : 0.8); gloss = 0.0; }
                    else if (kind == 2) color = p.y < 60.0 && stage > 0.22 && sky < 0.95 ? mix(color, tone(LEAF, 2.0 + bright * 2.4), 0.5) : color * (stage < 0.2 ? vec3(0.86, 0.84, 0.82) : vec3(0.72, 0.7, 0.69));
                    else if (kind == 3) color = mix(color, vec3(bright * 0.82), 0.55) * (stage < 0.2 ? 0.94 : 0.8);
                }
                float wet = uWet * smoothstep(0.1, 0.5, sky) * (n.y > 0.5 ? 1.0 : 0.45 + 0.55 * step(9.0, order));
                color *= mix(vec3(1), vec3(0.66, 0.69, 0.76), wet); gloss = max(gloss, wet * (n.y > 0.5 ? 0.9 : 0.5));
                float lies = clamp((n.y - 0.3) * 2.4, 0.0, 1.0) * sky; if (!holds) lies = 0.0;
                if (uSnow > 0.0 && lies > 1.02 - uSnow * 1.1 - (order / 15.0 - 0.5) * 0.34) { color = tone(SNOW, 5.0 + (order > 9.0 ? 1.0 : 0.0) + step(0.9, n.y)); gloss = 0.0; }
            }
            else {
                float blade = hash(vec2(at.x, floor(float(at.y) / 3.0 + hash(vec2(at.x, 3.0)) * 3.0))), lush = noise(p.xz / 90.0) * 0.6 + noise(p.xz / 31.0 + 7.0) * 0.4;
                color = tone(FIELD, 2.6 + lush * 3.0 + (blade - 0.5) * 2.2);
                if (uSnow > 0.0 && noise(p.xz / 22.0) * 0.4 + lush * 0.6 < uSnow * 1.1) color = tone(SNOW, 5.4 + blade);
                color *= mix(1.0, 0.82, uWet);
            }
            float sun = max(dot(n, uSun), 0.0) * (body || uGround ? lit(p, n) : 1.0);
            int level = body ? sun < 0.1 ? 0 : sun < 0.4 ? 1 : sun < 0.74 ? 2 : 3 : sun < 0.1 ? 0 : 3;
            vec3 light = level == 0 ? vec3(0.5, 0.52, 0.72) + max(n.y, 0.0) * 0.07 : level == 1 ? vec3(0.76, 0.74, 0.82) : level == 2 ? vec3(0.96, 0.93, 0.9) : vec3(1.12, 1.07, 0.96);
            if (uNight > 0.0) light = mix(light, light * vec3(0.2, 0.24, 0.42), uNight);
            vec3 lamps = color; color *= light;
            float shine = pow(max(dot(n, normalize(uSun + uBack)), 0.0), 18.0) * gloss * float(level > 0) * (1.0 - uNight);
            if (shine > 0.12) color = mix(color, vec3(1.0, 0.98, 0.9), shine > 0.35 ? 0.55 : 0.25);
            color = mix(color, lamps * 1.05, own);
            // Outlines where something stands in front of something farther away, light on edges that catch it.
            const ivec2 NEXT[4] = ivec2[4](ivec2(1, 0), ivec2(-1, 0), ivec2(0, 1), ivec2(0, -1));
            float line = 0.0; bool edge = false;
            for (int i = 0; i < 4; i++) {
                ivec2 b = at + NEXT[i];
                if (b.x < 0 || b.y < 0 || b.x >= int(uSize.x) || b.y >= int(uSize.y) || !solid(b)) continue;
                float other = depthAt(b);
                if (!body) { if (other > d + 14.0) line = 1.0; }
                else {
                    if (other > d + max(16.0, 26.0 / uScale / 3.0)) line = max(line, 0.72);
                    vec3 m = texelFetch(uNormal, b, 0).xyz * 2.0 - 1.0;
                    if (NEXT[i].y == -1 && dot(m, n) < 0.7 && abs(other - d) < 9.0 && n.y > m.y + 0.3) edge = true;
                }
            }
            if (edge && level > 1 && own == 0.0) color = min(color * 1.12 + 0.02, 1.0);
            oColor = vec4(mix(color, vec3(20, 23, 36) / 255.0, line), 1.0);
        }`;

    const gl = document.createElement('canvas').getContext('webgl2', { antialias: false, preserveDrawingBuffer: true });
    const bytes = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
    const program = (vertex, fragment) => {
        const p = gl.createProgram();
        for (const [type, code] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) { const s = gl.createShader(type); gl.shaderSource(s, code); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); gl.attachShader(p, s); }
        gl.linkProgram(p);
        if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
        const at = {};
        return { use() { gl.useProgram(p); }, u: (name) => (at[name] ??= gl.getUniformLocation(p, name)) };
    };
    const texture = (inside, w, h, format, type, data) => {
        const t = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
        gl.texImage2D(gl.TEXTURE_2D, 0, inside, w, h, 0, format, type, data);
        for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
        return t;
    };
    const bind = (p, name, unit, t) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(p.u(name), unit); };

    // ---- matrices, column by column
    const mul = (a, b) => { const o = new Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
    const place = (q, t) => { const [x, y, z, w] = q; return [1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w), 0, 2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w), 0, 2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y), 0, ...t, 1]; };
    const turn = (axis, a) => { const l = Math.hypot(...axis) || 1, s = Math.sin(a / 2) / l; return [axis[0] * s, axis[1] * s, axis[2] * s, Math.cos(a / 2)]; };
    const both = ([a, b, c, d], [x, y, z, w]) => [d * x + a * w + b * z - c * y, d * y - a * z + b * w + c * x, d * z + a * y - b * x + c * w, d * w - a * x - b * y - c * z];
    // View from the direction `back`, `half` = half the width and height, `deep` = half the depth.
    const viewFrom = (right, up, back, center, half, deep) => { const d = (v) => -(v[0] * center[0] + v[1] * center[1] + v[2] * center[2]); return [right[0] / half[0], up[0] / half[1], -back[0] / deep, 0, right[1] / half[0], up[1] / half[1], -back[1] / deep, 0, right[2] / half[0], up[2] / half[1], -back[2] / deep, 0, d(right) / half[0], d(up) / half[1], -d(back) / deep, 1]; };

    // Parts the game only shows on occasion.
    const HIDDEN = new Set(['garrison']);
    // Where every part is at a moment: `time` seconds of the animations, a pose of a clip, a turned turret and a raised gun (degrees),
    // doors, hatches and gates opened by a share. `whole` = where the model stands and how large it is.
    function stand(model, { time, clip, pose, rigs, turret = 0, gun = 0, open = 0, whole: [ox, oy, oz, size] = [0, 0, 0, 1] }) {
        const n = model.parts.length, spin = model.parts.map(() => [0, 0, 0, 1]), shift = model.parts.map(() => [0, 0, 0]), shown = model.parts.map(() => true);
        const only = (parts, i) => parts.forEach((p, k) => { shown[p] = k === i; });
        for (const a of Object.values(model.anims ?? {})) {
            const t = time ?? 0, way = t * 130;
            if (a.kind === 'frames') only(a.parts, Math.floor((t / a.seconds) * a.parts.length) % a.parts.length);
            else if (a.kind === 'tread') only(a.parts, Math.floor(way / a.way) % a.parts.length);
            else if (a.kind === 'spin') spin[a.part] = turn(a.axis, t * a.turnsPerSecond * Math.PI * 2);
            else if (a.kind === 'swing') spin[a.part] = turn(a.axis, a.angle * Math.sin((t / a.seconds) * Math.PI * 2));
            else if (a.kind === 'slide') shift[a.part] = a.way.map((v) => v * (0.5 - 0.5 * Math.cos((t / a.seconds) * Math.PI * 2)));
            else if (a.kind === 'blink') shown[a.part] = time === undefined || (t / a.seconds + (a.offset ?? 0)) % 1 < a.on;
            else if (a.kind === 'wheel') for (const p of a.parts) spin[p] = turn([0, 0, -1], way / a.radius);
            else if (a.kind === 'belt') a.parts.forEach((p, i) => { const [x, y, z, angle] = a.moves[i], share = (way / a.way) % 1; shift[p] = [x * share, y * share, z * share]; spin[p] = turn([0, 0, -1], angle * share); });
        }
        const tower = model.parts.findIndex((p) => p.name === 'turret');
        if (tower >= 0 && turret) spin[tower] = both(turn([0, 1, 0], (turret * Math.PI) / 180), spin[tower]);
        if (gun) model.parts.forEach((p, i) => { if (/^barrel\d*$/.test(p.name)) spin[i] = both(turn([0, 0, 1], (gun * Math.PI) / 180), spin[i]); });
        if (open) model.parts.forEach(({ name, open: how }, i) => {
            if (how?.way) shift[i] = how.way.map((v) => v * open);
            else if (how) spin[i] = turn(how.axis, how.angle * open);
            else if (/gate|door/i.test(name)) for (const a of Object.values(model.anims ?? {})) if (a.kind === 'slide' && a.part === i) shift[i] = a.way.map((v) => v * open);
        });
        if (!open && time === undefined) model.parts.forEach((p, i) => { if (HIDDEN.has(p.name)) shown[i] = false; });
        const def = clip && (model.clips?.[clip] ?? rigs?.[model.rig]?.clips[clip]);
        let whole = [0, 0, 0];
        if (def) { const f = def.frames[pose % def.frames.length]; whole = f.slice(0, 3); for (let i = 0; i < n; i++) spin[i] = f.slice(3 + i * 4, 7 + i * 4); }
        const world = [], data = new Float32Array(n * 16), stood = [size, 0, 0, 0, 0, size, 0, 0, 0, 0, size, 0, ox, oy, oz, 1];
        model.parts.forEach((p, i) => {
            const own = place(spin[i], p.pivot.map((v, k) => v + shift[i][k] + (p.parent < 0 ? whole[k] : 0)));
            world[i] = p.parent < 0 ? own : mul(world[p.parent], own);
            for (let on = p.parent; on >= 0; on = model.parts[on].parent) if (HIDDEN.has(model.parts[on].name) && !shown[on]) shown[i] = false;
            data.set(mul(stood, world[i]), i * 16);
            data[i * 16 + 15] = shown[i] ? 1 : 0;
        });
        return data;
    }
    // Half-size level: the most common index of every four texels. Of two equally common ones a solid one beats a hole and
    // the darker one the lighter, so that thin bars and seams stay.
    function half({ width, height, data }) {
        const w = width >> 1, h = height >> 1, out = new Uint8Array(w * h * 3), rank = (i) => (i === 0 ? 256 : i >= 16 && i < 32 ? 47 - i : i);
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
            const four = [0, 3, width * 3, width * 3 + 3].map((o) => (y * 2 * width + x * 2) * 3 + o), count = (a) => four.filter((b) => data[a] === data[b]).length;
            const best = four.reduce((a, b) => (count(b) > count(a) || (count(b) === count(a) && rank(data[b]) < rank(data[a])) ? b : a));
            out.set(data.subarray(best, best + 3), (y * w + x) * 3);
        }
        return { width: w, height: h, data: out };
    }

    let surface, shadow, light, palette;
    window.setUp = ({ colours, firsts }) => {
        surface = program(VERTEX, SURFACE);
        shadow = program(VERTEX, `#version 300 es\nprecision highp float; in vec2 vTexel; uniform sampler2D uPicture; out vec4 o; void main() { if (texelFetch(uPicture, ivec2(vTexel), 0).r == 0.0) discard; o = vec4(1); }`);
        light = program(SCREEN, LIGHT.replace(/\/\*(\w+)\*\/0/g, (_, name) => firsts[name]));
        palette = texture(gl.RGBA8, 256, 3, gl.RGBA, gl.UNSIGNED_BYTE, bytes(colours));
    };
    const packs = new Map();
    window.addPack = ({ name, json, bin, picture: { width, height, data } }) => {
        const def = JSON.parse(json), raw = bytes(bin), wide = def.vertices > 65535, vao = gl.createVertexArray();
        gl.bindVertexArray(vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ARRAY_BUFFER, raw.subarray(0, def.vertices * 16), gl.STATIC_DRAW);
        for (let i = 0; i < 4; i++) gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(0, 3, gl.SHORT, false, 16, 0);
        gl.vertexAttribIPointer(1, 2, gl.UNSIGNED_BYTE, 16, 6);
        gl.vertexAttribPointer(2, 3, gl.BYTE, true, 16, 8);
        gl.vertexAttribPointer(3, 2, gl.UNSIGNED_SHORT, false, 16, 12);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, raw.subarray(def.vertices * 16), gl.STATIC_DRAW);
        const full = { width, height, data: bytes(data) }, small = half(full), tiny = half(small), t = texture(gl.RGB8, width, height, gl.RGB, gl.UNSIGNED_BYTE, full.data);
        [small, tiny].forEach((p, i) => gl.texImage2D(gl.TEXTURE_2D, i + 1, gl.RGB8, p.width, p.height, 0, gl.RGB, gl.UNSIGNED_BYTE, p.data));
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST_MIPMAP_NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, 2);
        packs.set(name, { def, vao, picture: t, type: wide ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, size: wide ? 4 : 2 });
    };

    // Indices of a state at a level; the nearest one there is where the level does not exist.
    function rangeOf(model, state = 'normal', level = 'fine') {
        const levels = state === 'normal' ? model.levels ?? { detail: model.range, core: [model.range[0], model.core ?? model.range[1]] } : model.states[state];
        return Array.isArray(levels) ? levels : levels[level] ?? levels.detail;
    }
    // Draws one model once, alone or `beside` others at their places, and returns the canvas with it. Sizes in art pixels.
    function draw({ pack: id, model: name, yaw = 0, pitch = 30, state, level, zoom = 1, ground = true, width, height, center, box: b, beside = [], age = 0, snow = 0, wet = 0, night = false, ...moment }) {
        const pack = packs.get(id), model = pack.def.models[name];
        const scale = zoom / 6.034, a = Math.PI / 4 + (yaw * Math.PI) / 180, high = Math.sin((pitch * Math.PI) / 180), flat = Math.cos((pitch * Math.PI) / 180), s = Math.sin(a), c = Math.cos(a), right = [c, 0, -s], up = [-s * high, flat, -c * high], back = [s * flat, high, c * flat], deep = 6000;
        const sun = [0, 1, 2].map((i) => -right[i] * 0.52 + [0, 0.86, 0][i] + [s, 0, c][i] * 0.34), l = Math.hypot(...sun), S = sun.map((v) => v / l);
        const sr = [S[2], 0, -S[0]], srl = Math.hypot(...sr), R = sr.map((v) => v / srl), U = [S[1] * R[2] - S[2] * R[1], S[2] * R[0] - S[0] * R[2], S[0] * R[1] - S[1] * R[0]];
        const reach = Math.hypot(b[3] - b[0], b[4] - Math.min(0, b[1]), b[5] - b[2]) * 0.62 + 80, sunView = viewFrom(R, U, S, center, [reach, reach], deep);
        const view = viewFrom(right, up, back, center, [width / 2 / scale, height / 2 / scale], deep);
        const things = [{ pack, model, range: rangeOf(model, state, level), moment }, ...beside.map((o) => { const p = packs.get(o.pack), m = p.def.models[o.model]; return { pack: p, model: m, range: rangeOf(m, 'normal', level), moment: { whole: o.whole, clip: m.rig && 'Ready', pose: 0 } }; })];
        for (const o of things) {
            o.parts = texture(gl.RGBA32F, 4, o.model.parts.length, gl.RGBA, gl.FLOAT, stand(o.model, { ...o.moment, rigs: o.pack.def.rigs }));
            // The picture whose texels come closest to the pixels, rather a little too fine than too coarse.
            const { texels = /^(vehicle|ship|aircraft|person|animal|projectile)$/.test(o.model.kind) ? 3 : 2 } = o.model;
            o.level = Math.max(0, Math.min((o.pack.def.pictureLevels ?? 2) - 1, Math.round(Math.log2(texels / zoom / (o.moment.whole?.[3] ?? 1)) - 0.1)));
        }
        const made = things.map((o) => o.parts), target = (w, h, colors) => {
            const f = gl.createFramebuffer();
            gl.bindFramebuffer(gl.FRAMEBUFFER, f);
            const list = Array.from({ length: colors }, (_, i) => { const t = texture(gl.RGBA8, w, h, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0); return t; }), depth = texture(gl.DEPTH_COMPONENT32F, w, h, gl.DEPTH_COMPONENT, gl.FLOAT, null);
            gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
            gl.drawBuffers(list.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
            made.push(...list, depth);
            return { f, w, h, list, depth };
        };
        const pass = (p, t, matrix) => {
            gl.bindFramebuffer(gl.FRAMEBUFFER, t.f);
            gl.viewport(0, 0, t.w, t.h);
            gl.clearColor(0, 0, 0, 0);
            gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
            p.use();
            gl.uniformMatrix4fv(p.u('uView'), false, matrix);
            for (const o of things) {
                gl.bindVertexArray(o.pack.vao);
                gl.uniform1i(p.u('uLevel'), o.level);
                bind(p, 'uParts', 0, o.parts);
                bind(p, 'uPicture', 1, o.pack.picture);
                gl.drawElements(gl.TRIANGLES, o.range[1], o.pack.type, o.range[0] * o.pack.size);
            }
        };
        gl.enable(gl.DEPTH_TEST);
        gl.enable(gl.CULL_FACE);
        const dark = target(2048, 2048, 1), scene = target(width, height, 2);
        pass(shadow, dark, sunView);
        pass(surface, scene, view);
        gl.disable(gl.DEPTH_TEST);
        gl.disable(gl.CULL_FACE);
        gl.canvas.width = width;
        gl.canvas.height = height;
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(0, 0, width, height);
        light.use();
        Object.entries({ uSpot: scene.list[0], uNormal: scene.list[1], uDepth: scene.depth, uShadow: dark.depth, uPalette: palette }).forEach(([k, t], unit) => bind(light, k, unit, t));
        for (const [k, v] of Object.entries({ uRight: right, uUp: up, uBack: back, uCenter: center, uSun: S })) gl.uniform3fv(light.u(k), v);
        for (const [k, v] of Object.entries({ uScale: scale, uDeep: deep, uAge: age, uSnow: snow, uWet: wet, uNight: night ? 1 : 0 })) gl.uniform1f(light.u(k), v);
        gl.uniform2f(light.u('uSize'), width, height);
        gl.uniform1i(light.u('uGround'), ground ? 1 : 0);
        gl.uniformMatrix4fv(light.u('uSunView'), false, sunView);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        for (const t of made) gl.deleteTexture(t);
        for (const t of [dark, scene]) gl.deleteFramebuffer(t.f);
        return gl.canvas;
    }
    // Rows of cells, each cell enlarged without smoothing and labelled. Returns the picture as PNG in base64.
    window.sheet = (rows, scale) => {
        const LABEL = 16, canvas = document.createElement('canvas'), g = canvas.getContext('2d');
        canvas.width = Math.max(...rows.map((r) => r.reduce((sum, c) => sum + c.width * scale + 4, 4)));
        canvas.height = rows.reduce((sum, r) => sum + Math.max(...r.map((c) => c.height)) * scale + LABEL + 4, 4);
        g.fillStyle = '#20242e';
        g.fillRect(0, 0, canvas.width, canvas.height);
        g.imageSmoothingEnabled = false;
        g.font = '12px Menlo, monospace';
        let y = 4;
        for (const row of rows) {
            let x = 4;
            for (const cell of row) {
                g.drawImage(draw(cell), x, y + LABEL, cell.width * scale, cell.height * scale);
                g.fillStyle = '#e8e4d2';
                g.fillText(cell.label, x + 2, y + 12, cell.width * scale - 4);
                x += cell.width * scale + 4;
            }
            y += Math.max(...row.map((c) => c.height)) * scale + LABEL + 4;
        }
        return canvas.toDataURL('image/png').split(',')[1];
    };
})();
