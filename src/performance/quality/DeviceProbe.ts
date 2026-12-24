import { EffectsQuality, type QualityTier } from './VisualQuality';
/** What the browser tells about the machine. Every field may be missing or hidden. */
export interface DeviceFacts {
    /** Graphics chip name, empty when the browser hides it. */
    readonly gpu: string;
    readonly webgl2: boolean;
    /** The browser warned that WebGL runs on the processor or on a driver it does not trust. */
    readonly performanceCaveat: boolean;
    readonly maxTextureSize?: number;
    readonly cores?: number;
    readonly memoryGb?: number;
    readonly coarsePointer: boolean;
}
export interface ProbeEnvironment {
    createCanvas(): { getContext(type: 'webgl2', attributes: WebGLContextAttributes): unknown };
    navigator?: { hardwareConcurrency?: number; deviceMemory?: number };
    matchMedia?(query: string): { matches: boolean };
}
const { Minimal, Low, Medium, High } = EffectsQuality;
const SOFTWARE_RENDERER = /swiftshader|llvmpipe|softpipe|swrast|software|basic render|virtualbox|\bvirgl\b/;
function rateGeforce(model: number, name: string): QualityTier {
    const strength = model % 100;
    if (model >= 8000 || model < 400) {
        return Low;
    }
    if (model >= 1000) {
        return strength >= 50 ? High : Medium;
    }
    if (/\d{3}mx?\b/.test(name)) {
        return model >= 965 ? High : strength >= 50 || model >= 800 && strength >= 30 ? Medium : Low;
    }
    return model >= 950 || model >= 770 && model < 800 ? High : strength >= 50 ? Medium : Low;
}
function rateRadeonHd(model: number): QualityTier {
    const generation = Math.floor(model / 1000), strength = Math.floor(model / 100) % 10;
    return generation === 7 && strength === 9 ? High : generation >= 5 && strength >= 7 ? Medium : Low;
}
function rateIntelHd(model: number): QualityTier {
    if (model <= 3000 && model >= 2000) {
        return Minimal;
    }
    return [520, 530, 620, 630, 6000].includes(model) ? Medium : Low;
}
function rateAdreno(model: number): QualityTier {
    return model >= 740 ? High : model >= 630 ? Medium : model >= 505 ? Low : Minimal;
}
/** First match wins. A pattern may capture the model number. */
const rules: Array<[pattern: RegExp, level: QualityTier | ((model: number, name: string) => QualityTier)]> = [
    // Firefox reports the newest chip of a few groups, so these two stand for everything after them.
    [/(?:hd graphics 400|radeon r9 200 series).*, or similar/, Medium],
    [/parallels|paravirtual|vmware|svga3d/, Low],
    [/geforce rtx|titan|quadro rtx|nvidia rtx/, High],
    [/geforce mx\s?\d+/, Medium],
    [/geforce[^\d]*(\d{3,4})/, rateGeforce],
    [/quadro|nvidia t\d+/, Medium],
    [/geforce|\bnvs\b|tegra|nouveau/, Low],
    [/radeon rx\s?(\d+)/, (model) => model >= 5000 || model < 1000 && model % 100 >= 60 ? High : Medium],
    [/radeon (?:pro|vii)|vega (?:56|64)|firepro w/, High],
    [/radeon (\d{3})m\b/, (model) => model % 100 >= 80 ? High : Medium],
    [/radeon.* r9\b/, High],
    [/radeon.* r7\b/, Medium],
    [/radeon.* r[2-5]\b/, Low],
    [/radeon hd (\d{4})/, rateRadeonHd],
    [/radeon.*graphics|vega \d+|renoir|cezanne|raven|picasso|rembrandt|phoenix|lucienne|barcelo/, Medium],
    [/radeon|\bati\b/, Low],
    [/\barc\b|iris.*\bxe\b/, High],
    [/\biris\b/, Medium],
    [/uhd graphics 60[05]/, Low],
    [/uhd graphics/, Medium],
    [/hd graphics (\d+)/, rateIntelHd],
    [/intel.*(?:hd graphics|gma|express|\b[gq][34]\d\b|965|945)/, Minimal],
    [/intel/, Low],
    [/apple m\d|adreno x\d/, High],
    [/apple a\d+/, Medium],
    [/adreno[^\d]*(\d{3})/, rateAdreno],
    [/immortalis|mali-g(?:[67]1[05]|720|68|7[1-8])\b|xclipse/, Medium],
    [/mali-g|powervr.*(?:bxm|bxs|dxt|gt9)/, Low],
    [/mali|powervr|videocore|\bv3d\b|vivante/, Minimal],
];
export function normalizeGpuName(raw: string): string {
    return raw.toLowerCase().replace(/\((?:r|tm|c)\)/g, ' ').replace(/[®™]/g, ' ').replace(/\s+/g, ' ').trim();
}
export function isSoftwareRenderer(gpu: string): boolean {
    return SOFTWARE_RENDERER.test(normalizeGpuName(gpu));
}
/** Undefined when the name says nothing, as in browsers that hide it. */
export function rateGpu(gpu: string): QualityTier | undefined {
    const name = normalizeGpuName(gpu);
    if (SOFTWARE_RENDERER.test(name)) {
        return Minimal;
    }
    for (const [pattern, level] of rules) {
        const match = pattern.exec(name);
        if (match) {
            return typeof level === 'number' ? level : level(Number(match[1]), name);
        }
    }
    return undefined;
}
function rateUnknownGpu({ cores, memoryGb, coarsePointer }: DeviceFacts): QualityTier {
    if (cores === undefined) {
        return Medium;
    }
    if (cores >= 8 && !coarsePointer && (memoryGb ?? 8) >= 8) {
        return High;
    }
    return cores >= 4 ? Medium : Low;
}
/** Level to start with. The adaptive controller corrects it while playing, so guess low when in doubt. */
export function pickDeviceTier(facts: DeviceFacts): QualityTier {
    if (!facts.webgl2 || facts.performanceCaveat || isSoftwareRenderer(facts.gpu)) {
        return Minimal;
    }
    let tier: QualityTier = rateGpu(facts.gpu) ?? rateUnknownGpu(facts);
    const limit = (applies: boolean, highest: QualityTier) => {
        if (applies && tier > highest) {
            tier = highest;
        }
    };
    const { cores = 8, memoryGb = 8, maxTextureSize = 16384, coarsePointer } = facts;
    limit(coarsePointer, Medium);
    limit(cores <= 4 && memoryGb <= 4, Medium);
    limit(cores <= 2 || memoryGb <= 2 || maxTextureSize < 8192, Low);
    limit(memoryGb < 1 || cores <= 1, Minimal);
    return tier;
}
function browserEnvironment(): ProbeEnvironment {
    return {
        createCanvas: () => document.createElement('canvas'),
        navigator: typeof navigator === 'undefined' ? undefined : navigator,
        matchMedia: typeof window === 'undefined' ? undefined : window.matchMedia?.bind(window),
    };
}
function attempt<T>(read: () => T, fallback: T): T {
    try {
        return read() ?? fallback;
    }
    catch {
        return fallback;
    }
}
/** Every picture is worked out by the processor: the browser has switched the graphics card off or does not trust its driver. */
export function isDrawnByProcessor({ webgl2, performanceCaveat, gpu }: DeviceFacts): boolean {
    return webgl2 && (performanceCaveat || isSoftwareRenderer(gpu));
}
const positive = (value: unknown) => typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : undefined;
export function probeDevice(environment: ProbeEnvironment = browserEnvironment()): DeviceFacts {
    const open = (failIfMajorPerformanceCaveat: boolean) => attempt(() => environment.createCanvas()
        .getContext('webgl2', { failIfMajorPerformanceCaveat, powerPreference: 'high-performance', antialias: false }) as WebGL2RenderingContext | null, null);
    const trusted = open(true);
    const gl = trusted ?? open(false);
    let gpu = '', maxTextureSize: number | undefined;
    if (gl) {
        const plain = attempt(() => String(gl.getParameter(gl.RENDERER) ?? ''), '');
        const info = attempt(() => gl.getExtension('WEBGL_debug_renderer_info'), null);
        gpu = info ? attempt(() => String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL) ?? ''), '') || plain : plain;
        maxTextureSize = positive(attempt(() => gl.getParameter(gl.MAX_TEXTURE_SIZE), undefined));
        // Browsers allow few live contexts and the game needs its own.
        attempt(() => gl.getExtension('WEBGL_lose_context')?.loseContext(), undefined);
    }
    return {
        gpu,
        webgl2: Boolean(gl),
        performanceCaveat: Boolean(gl) && !trusted,
        maxTextureSize,
        cores: positive(attempt(() => environment.navigator?.hardwareConcurrency, undefined)),
        memoryGb: positive(attempt(() => environment.navigator?.deviceMemory, undefined)),
        coarsePointer: attempt(() => Boolean(environment.matchMedia?.('(pointer: coarse)').matches), false),
    };
}
let facts: DeviceFacts | undefined;
/** Of this machine. It is asked only once. */
export function getDeviceFacts(): DeviceFacts {
    return (facts ??= probeDevice());
}
