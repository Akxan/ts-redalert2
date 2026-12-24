// Frame timing. installPerfProbe runs in the page before the app, collectPerf reads the numbers.
// Draw calls and triangles are counted at the WebGL level, so instancing and every renderer are included.
// GPU time comes from timer queries around the drawing of every animation frame callback; it is left out when the
// app uses timer queries itself (only one can run at a time) or the driver has none.
// Processor time per frame is what the processes really used: other people's load on the machine changes it much less than the frame rate.
export function installPerfProbe() {
    const P = (window.__harnessPerf = { on: false, frames: [], busy: [], calls: [], tris: [], long: [], gpuMs: [], ctx: new Set(), n: 0, t: 0, work: 0 });
    const TIME_ELAPSED = 0x88bf, GL2 = window.WebGL2RenderingContext?.prototype;
    const G = { active: null, waiting: [], off: !GL2, inside: false, begin: GL2?.beginQuery, end: GL2?.endQuery };
    if (GL2) GL2.beginQuery = function (target, q) { if (target === TIME_ELAPSED) G.off = true; return G.begin.call(this, target, q); };
    const startTimer = (gl) => {
        if (G.off || G.active || !G.inside || !(gl instanceof window.WebGL2RenderingContext) || G.waiting.length > 30) return;
        if (!gl.getExtension('EXT_disjoint_timer_query_webgl2')) { G.off = true; return; }
        G.active = { gl, q: gl.createQuery() };
        G.begin.call(gl, TIME_ELAPSED, G.active.q);
    };
    const stopTimer = () => {
        if (!G.active) return;
        G.end.call(G.active.gl, TIME_ELAPSED);
        G.waiting.push(G.active);
        G.active = null;
    };
    const readTimers = () => {
        while (G.waiting.length) {
            const { gl, q } = G.waiting[0];
            if (!gl.isContextLost() && !gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) return;
            if (!gl.isContextLost() && !gl.getParameter(0x8fbb)) P.gpuMs.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6);
            gl.deleteQuery(q);
            G.waiting.shift();
        }
    };
    const primitives = (mode, count) => (mode === 4 ? count / 3 : mode === 5 || mode === 6 ? Math.max(0, count - 2) : 0);
    for (const C of [window.WebGL2RenderingContext, window.WebGLRenderingContext]) {
        if (!C) continue;
        const proto = C.prototype;
        const wrap = (name, tri) => {
            const orig = proto[name];
            if (!orig) return;
            proto[name] = function (...a) {
                if (P.on) { P.n++; P.t += tri(a); if (!G.active) startTimer(this); }
                return orig.apply(this, a);
            };
        };
        wrap('drawArrays', (a) => primitives(a[0], a[2]));
        wrap('drawElements', (a) => primitives(a[0], a[1]));
        wrap('drawArraysInstanced', (a) => primitives(a[0], a[2]) * a[3]);
        wrap('drawElementsInstanced', (a) => primitives(a[0], a[1]) * a[4]);
        wrap('drawRangeElements', (a) => primitives(a[0], a[3]));
    }
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
        const c = getContext.call(this, type, ...rest);
        if (c && /webgl/.test(type)) P.ctx.add(c);
        return c;
    };
    const raf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (cb) => raf((t) => {
        const a = performance.now();
        G.inside = true;
        try { cb(t); }
        finally { G.inside = false; stopTimer(); P.work += performance.now() - a; }
    });
    let last = 0;
    const tick = (t) => {
        readTimers();
        if (P.on) {
            if (last) {
                P.frames.push(t - last);
                P.busy.push(P.work);
                P.calls.push(P.n);
                P.tris.push(P.t);
            }
            last = t;
        }
        else last = 0;
        P.work = 0;
        P.n = 0;
        P.t = 0;
        raf(tick);
    };
    raf(tick);
    try { new PerformanceObserver((l) => { if (P.on) for (const e of l.getEntries()) P.long.push(e.duration); }).observe({ entryTypes: ['longtask'] }); } catch { /* not supported */ }
    P.gpu = () => {
        // The largest one that is alive: a menu scene the player has left keeps its lost context for a while.
        const alive = [...P.ctx].filter((gl) => !gl.isContextLost()).sort((a, b) => b.drawingBufferWidth * b.drawingBufferHeight - a.drawingBufferWidth * a.drawingBufferHeight);
        if (!alive.length) return null;
        const gl = alive[0], ext = gl.getExtension('WEBGL_debug_renderer_info');
        return { renderer: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER), size: `${gl.drawingBufferWidth}x${gl.drawingBufferHeight}`, contexts: alive.length, lost: P.ctx.size - alive.length || undefined };
    };
}
export async function collectPerf(page, seconds, meta) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Performance.enable');
    const machine = await page.context().browser()?.newBrowserCDPSession().catch(() => null);
    // Seconds of processor time so far: of the page, and of the process that talks to the graphics card or draws by itself (--swiftshader).
    const processor = async () => {
        const list = (await machine?.send('SystemInfo.getProcessInfo').catch(() => null))?.processInfo;
        const of = (type) => list.filter((p) => p.type === type).reduce((sum, p) => sum + p.cpuTime, 0);
        return list && { page: of('renderer'), graphics: of('GPU') };
    };
    const metric = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]));
    await cdp.send('HeapProfiler.enable').catch(() => { });
    await cdp.send('HeapProfiler.collectGarbage').catch(() => { });
    const before = await metric();
    // Console output is counted but not sent to the runner meanwhile: a player has no tools open that would read it.
    await page.evaluate(() => { const P = window.__harnessPerf; P.logs = 0; P.console = {}; for (const k of ['log', 'info', 'debug']) { P.console[k] = console[k]; console[k] = () => { P.logs++; }; } });
    await page.evaluate(() => { const P = window.__harnessPerf; for (const k of ['frames', 'busy', 'calls', 'tris', 'long', 'gpuMs']) P[k] = []; P.on = true; });
    const used0 = await processor();
    await new Promise((r) => setTimeout(r, seconds * 1000));
    const used1 = await processor();
    const raw = await page.evaluate(() => {
        const P = window.__harnessPerf;
        P.on = false;
        Object.assign(console, P.console);
        const info = window.__ra2debug?.renderer?.info;
        return { frames: P.frames, busy: P.busy, calls: P.calls, tris: P.tris, long: P.long, gpuMs: P.gpuMs, logs: P.logs, gpu: P.gpu(), info: info && { memory: { ...info.memory }, programs: info.programs?.length }, quality: window.__ra2debug?.quality ?? null };
    });
    const after = await metric();
    await cdp.detach();
    await machine?.detach().catch(() => { });
    const r1 = (v) => Math.round(v * 10) / 10;
    const r2 = (v) => Math.round(v * 100) / 100;
    const pct = (list, r1 = r2) => {
        if (!list.length) return null;
        const s = [...list].sort((a, b) => a - b);
        const at = (p) => r1(s[Math.min(s.length - 1, Math.floor(p * s.length))]);
        return { avg: r1(s.reduce((a, b) => a + b, 0) / s.length), p50: at(0.5), p95: at(0.95), p99: at(0.99), max: r1(s[s.length - 1]) };
    };
    const span = after.Timestamp - before.Timestamp;
    const perFrame = (what) => r2(((used1[what] - used0[what]) * 1000) / Math.max(1, raw.frames.length));
    return {
        ...meta, seconds, gpu: raw.gpu,
        fps: r1((raw.frames.length / raw.frames.reduce((a, b) => a + b, 0)) * 1000),
        frameIntervalMs: pct(raw.frames), frameScriptMs: pct(raw.busy), frameGpuMs: pct(raw.gpuMs) ?? undefined,
        processorMsPerFrame: used0 && used1 ? { page: perFrame('page'), graphics: perFrame('graphics') } : undefined,
        slowFrames: { over20ms: raw.frames.filter((f) => f > 20).length, over33ms: raw.frames.filter((f) => f > 34).length, over50ms: raw.frames.filter((f) => f > 50).length, of: raw.frames.length },
        longTasks: { count: raw.long.length, totalMs: Math.round(raw.long.reduce((a, b) => a + b, 0)), maxMs: Math.round(Math.max(0, ...raw.long)) },
        drawCalls: pct(raw.calls, Math.round), triangles: pct(raw.tris, Math.round), rendererInfo: raw.info ?? undefined,
        mainThread: { busyPercent: r1(((after.TaskDuration - before.TaskDuration) / span) * 100), scriptPercent: r1(((after.ScriptDuration - before.ScriptDuration) / span) * 100), layoutsPerSecond: r1((after.LayoutCount - before.LayoutCount) / span), styleRecalcsPerSecond: r1((after.RecalcStyleCount - before.RecalcStyleCount) / span) },
        heapMB: { afterGc: r1(before.JSHeapUsedSize / 1048576), end: r1(after.JSHeapUsedSize / 1048576), growthPerSecondKB: Math.round((after.JSHeapUsedSize - before.JSHeapUsedSize) / 1024 / span) },
        consoleMessagesPerSecond: r1(raw.logs / seconds),
        dom: { nodes: after.Nodes, listeners: after.JSEventListeners },
        quality: raw.quality ?? undefined,
    };
}
