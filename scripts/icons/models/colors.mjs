export const hex = (color) => {
    if (Array.isArray(color)) {
        return color;
    }
    const digits = color.slice(1);
    const n = parseInt(digits.length === 3 ? digits.replace(/./g, '$&$&') : digits, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
/** Random numbers that are the same on every run. */
export const rng = (seed = 1) => {
    let s = typeof seed === 'string' ? [...seed].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7) >>> 0 : seed >>> 0;
    const next = () => {
        s = (s + 0x6d2b79f5) >>> 0;
        let t = s;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    next.range = (a, b) => a + next() * (b - a);
    next.int = (a, b) => Math.floor(a + next() * (b - a + 1));
    next.pick = (list) => list[Math.floor(next() * list.length)];
    next.chance = (p) => next() < p;
    return next;
};
