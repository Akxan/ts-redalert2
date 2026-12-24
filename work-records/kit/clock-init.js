// Given to the harness as --init. The page gets a clock of its own: frames go by as fast as they can and are not drawn until a
// picture is wanted. Random numbers of the display are the same in every run, so that two films can be compared.
if (!window.__clock && window.top === window) {
    let seed = 20241224;
    Math.random = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), seed | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const caf = window.cancelAnimationFrame.bind(window), now = performance.now.bind(performance);
    let time = now(), queue = [], id = 1e6;
    performance.now = () => time;
    window.requestAnimationFrame = (cb) => { queue.push([++id, cb]); return id; };
    window.cancelAnimationFrame = (i) => { queue = queue.filter(([j]) => j !== i); caf(i); };
    const clock = window.__clock = {
        real: now, errors: [], draws: false, spent: [], isStopped: false,
        reseed(n) { seed = n; },
        frame(ms, draws = false) {
            time += ms; this.draws = draws;
            const list = queue, start = now(); queue = [];
            for (const [, cb] of list) { try { cb(time); } catch (e) { this.errors.push(String(e?.stack ?? e)); } }
            const spent = now() - start;
            if (!draws) this.spent.push(spent);
            this.draws = false;
            return spent;
        },
        run(ms, step = 33.3333) { for (let t = 0; t < ms - 0.01; t += step) this.frame(step); },
    };
    const next = () => { if (clock.isStopped) return; clock.frame(16); setTimeout(next, 4); };
    setTimeout(next, 0);
    window.addEventListener('DOMContentLoaded', async () => {
        const { Renderer } = await import('/src/engine/gfx/Renderer.ts'), { render } = Renderer.prototype;
        Renderer.prototype.render = function () {
            if (!clock.draws) return;
            // Only the battlefield, nothing of the display around it.
            const { scenes } = this, world = window.__ra2debug?.worldScene, start = now();
            if (world && scenes.has?.(world) && !clock.withHud) this.scenes = new Set([world]);
            try { render.call(this); } finally { this.scenes = scenes; }
            clock.drawing = now() - start;
        };
    });
}
