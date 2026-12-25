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
    /** Points of the whole screen, as pages count them. */
    readonly screenPoints?: number;
}
export interface ProbeEnvironment {
    createCanvas(): { getContext(type: 'webgl2', attributes: WebGLContextAttributes): unknown };
    navigator?: { hardwareConcurrency?: number; deviceMemory?: number };
    matchMedia?(query: string): { matches: boolean };
    screen?: { width: number; height: number };
}
/** Screens that have more points than these are too large for a chip of a level, 2560 x 1440 and the 4K of a monitor without scaling. */
const LARGE = 3.2e6, HUGE = 5e6;
const { Minimal, Low, Medium, High } = EffectsQuality;
const SOFTWARE_RENDERER = /swiftshader|llvmpipe|softpipe|swrast|software|basic render|virtualbox|\bvirgl\b/;
function rateGeforce(model: number, name: string): QualityTier {
    const strength = model % 100;
    if (model >= 8000 || model < 400) {
        return Low;
    }
    if (model >= 1000) {
        return strength >= 60 ? High : strength >= 50 ? Medium : Low;
    }
    if (/\d{3}mx?\b/.test(name)) {
        return model >= 965 ? Medium : Low;
    }
    return model >= 970 || model >= 780 && model < 800 ? High : model >= 660 && strength >= 50 ? Medium : Low;
}
function rateRadeonHd(model: number): QualityTier {
    const generation = Math.floor(model / 1000), strength = Math.floor(model / 100) % 10;
    return generation === 7 && strength >= 8 ? Medium : Low;
}
function rateRadeonRx(model: number): QualityTier {
    return model >= 5000 || model < 1000 && model % 100 >= 70 ? High : model % 100 >= 55 ? Medium : Low;
}
function rateIntelHd(model: number): QualityTier {
    return model <= 3000 && model >= 2000 ? Minimal : Low;
}
function rateAdreno(model: number): QualityTier {
    return model >= 630 ? Medium : model >= 505 ? Low : Minimal;
}
/**
 * Level to begin with, which is what a chip can surely do: a level that comes a quarter of a minute later is a nice surprise, a match that
 * stands still at first is an accident. Chips that share the memory with the processor begin low.
 * First match wins. A pattern may capture the model number.
 */
const rules: Array<[pattern: RegExp, level: QualityTier | ((model: number, name: string) => QualityTier)]> = [
    // Firefox reports the newest chip of a few groups, so these two stand for everything after them, from the notebook of an office on.
    [/(?:hd graphics 400|radeon r9 200 series).*, or similar/, Low],
    [/parallels|paravirtual|vmware|svga3d/, Low],
    [/geforce rtx|titan|quadro rtx|nvidia rtx/, High],
    [/geforce mx\s?(\d+)/, (model) => model >= 400 ? Medium : Low],
    [/geforce[^\d]*(\d{3,4})/, rateGeforce],
    [/quadro|nvidia t\d+/, Medium],
    [/geforce|\bnvs\b|tegra|nouveau/, Low],
    [/radeon rx\s?(\d+)/, rateRadeonRx],
    [/radeon pro (?:w[5-9]|vega|5[3-9]\d\d|6\d\d\d)|radeon vii|vega (?:56|64)|firepro w/, High],
    [/radeon pro/, Medium],
    [/radeon (\d{3})m\b/, (model) => model % 100 >= 40 ? Medium : Low],
    [/radeon.* r9\b.*(?:[23]9\d|fury)/, High],
    [/radeon.* r9\b/, Medium],
    [/radeon.* r[2-7]\b/, Low],
    [/radeon hd (\d{4})/, rateRadeonHd],
    [/radeon|\bati\b|vega \d+|renoir|cezanne|raven|picasso|rembrandt|phoenix|lucienne|barcelo/, Low],
    [/\barc\b.*\b[ab][5-7]\d\d\b/, High],
    [/\barc\b|iris.*\bxe\b/, Medium],
    [/\biris\b/, Low],
    // Without a number it is the one of a processor from 2021 or later, which is twice as fast as its elders.
    [/uhd graphics(?: 7\d\d|(?! ?\d))/, Medium],
    [/uhd graphics/, Low],
    [/hd graphics (\d+)/, rateIntelHd],
    [/intel.*(?:hd graphics|gma|express|\b[gq][34]\d\b|965|945)/, Minimal],
    [/intel/, Low],
    [/apple m\d/, High],
    [/adreno x\d/, Medium],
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
        return Low;
    }
    // Computers with a weak chip and that many cores are rare.
    return cores >= 10 && !coarsePointer && (memoryGb ?? 8) >= 8 ? High : cores >= 8 ? Medium : Low;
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
    const { cores = 8, memoryGb = 8, maxTextureSize = 16384, coarsePointer, screenPoints = 0 } = facts;
    limit(coarsePointer || cores <= 4, Medium);
    limit(cores <= 4 && memoryGb <= 4, Low);
    if (tier <= Low) {
        limit(screenPoints > LARGE, Minimal);
    }
    else if (tier === Medium) {
        limit(screenPoints > HUGE, Low);
    }
    limit(cores <= 2 || memoryGb <= 2 || maxTextureSize < 8192, Low);
    limit(memoryGb < 1 || cores <= 1, Minimal);
    return tier;
}
function browserEnvironment(): ProbeEnvironment {
    return {
        createCanvas: () => document.createElement('canvas'),
        navigator: typeof navigator === 'undefined' ? undefined : navigator,
        matchMedia: typeof window === 'undefined' ? undefined : window.matchMedia?.bind(window),
        screen: typeof screen === 'undefined' ? undefined : screen,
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
        screenPoints: positive(attempt(() => environment.screen && environment.screen.width * environment.screen.height, undefined)),
    };
}
let facts: DeviceFacts | undefined;
/** Of this machine. It is asked only once. */
export function getDeviceFacts(): DeviceFacts {
    return (facts ??= probeDevice());
}
