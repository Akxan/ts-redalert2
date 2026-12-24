// Movements from key poses: keyedBy(full)([[0, pose], [0.4, pose, 'in'], [1, pose]]) → function of the time 0..1.
// full(pose) fills in all fields, so that any two poses can be mixed; poses are nested objects and lists of numbers.
export const mix = (a, b, t) => (typeof a === 'number' ? a + (b - a) * t : Array.isArray(a) ? a.map((v, i) => mix(v, b[i], t)) : Object.fromEntries(Object.keys(a).map((k) => [k, mix(a[k], b[k], t)])));
// How a pose is reached: soft = starts and ends slowly, in = falls into it, out = comes to rest, line = evenly.
export const EASE = { soft: (t) => t * t * (3 - 2 * t), in: (t) => t * t, out: (t) => t * (2 - t), line: (t) => t };
export const keyedBy = (full) => (keys) => {
    const list = keys.map(([t, p, how = 'soft']) => ({ t, p: full(p), ease: EASE[how] }));
    return (t) => {
        const i = list.findIndex((k) => k.t >= t - 1e-6);
        if (i <= 0) return list[i < 0 ? list.length - 1 : 0].p;
        const a = list[i - 1], b = list[i];
        return mix(a.p, b.p, b.ease((t - a.t) / (b.t - a.t)));
    };
};
// Settings of a clip with its poses, as [options, pose(t, i)].
export const loop = (seconds, poses, pose, way) => [{ seconds, poses, way }, pose];
export const once = (seconds, poses, pose) => [{ seconds, poses, loop: false }, pose];
