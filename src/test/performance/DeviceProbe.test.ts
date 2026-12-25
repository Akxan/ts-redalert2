import { describe, expect, test } from 'bun:test';
import { GeneralOptions } from '@/gui/screen/options/GeneralOptions';
import { ModelQuality } from '@/engine/renderable/entity/unit/ModelQuality';
import { ShadowQuality } from '@/engine/renderable/entity/unit/ShadowQuality';
import { applyDeviceDefaults } from '@/performance/quality/deviceDefaults';
import { isSoftwareRenderer, pickDeviceTier, probeDevice, rateGpu, type DeviceFacts, type ProbeEnvironment } from '@/performance/quality/DeviceProbe';
import { EffectsQuality, type QualityTier } from '@/performance/quality/VisualQuality';

const { Minimal, Low, Medium, High } = EffectsQuality;

const renderers: Array<[string, QualityTier]> = [
    // Chrome and Edge on Windows
    ['ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 (0x00002503) Direct3D11 vs_5_0 ps_5_0, D3D11)', High],
    ['ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 SUPER (0x000021C4) Direct3D11 vs_5_0 ps_5_0, D3D11)', High],
    ['ANGLE (NVIDIA, NVIDIA GeForce GTX 1050 Ti (0x00001C82) Direct3D11 vs_5_0 ps_5_0, D3D11)', Medium],
    ['ANGLE (NVIDIA, NVIDIA GeForce GT 1030 (0x00001D01) Direct3D11 vs_5_0 ps_5_0, D3D11)', Low],
    ['ANGLE (NVIDIA, NVIDIA GeForce MX150 Direct3D11 vs_5_0 ps_5_0, D3D11)', Low],
    ['ANGLE (NVIDIA GeForce GTX 970 Direct3D11 vs_5_0 ps_5_0)', High],
    ['ANGLE (NVIDIA, NVIDIA GeForce GTX 750 Ti Direct3D11 vs_5_0 ps_5_0, D3D11)', Medium],
    ['ANGLE (NVIDIA, NVIDIA GeForce GTX 550 Ti Direct3D11 vs_5_0 ps_5_0, D3D11)', Low],
    ['ANGLE (NVIDIA, NVIDIA GeForce GT 630 Direct3D11 vs_5_0 ps_5_0, D3D11)', Low],
    ['ANGLE (NVIDIA, NVIDIA GeForce GT 540M Direct3D11 vs_5_0 ps_5_0, D3D11)', Low],
    ['ANGLE (NVIDIA, NVIDIA GeForce GTX 860M Direct3D11 vs_5_0 ps_5_0, D3D11)', Low],
    ['ANGLE (NVIDIA, NVIDIA GeForce 920MX Direct3D11 vs_5_0 ps_5_0, D3D11)', Low],
    ['ANGLE (NVIDIA, NVIDIA GeForce 210 Direct3D11 vs_4_1 ps_4_1, D3D11)', Low],
    ['ANGLE (NVIDIA, NVIDIA GeForce 9600 GT Direct3D11 vs_4_0 ps_4_0, D3D11)', Low],
    ['ANGLE (NVIDIA, NVIDIA Quadro K620 Direct3D11 vs_5_0 ps_5_0, D3D11)', Medium],
    ['ANGLE (AMD, AMD Radeon RX 6600 (0x000073FF) Direct3D11 vs_5_0 ps_5_0, D3D11)', High],
    ['ANGLE (AMD, Radeon RX 580 Series Direct3D11 vs_5_0 ps_5_0, D3D11)', High],
    ['ANGLE (AMD, Radeon RX 550 Direct3D11 vs_5_0 ps_5_0, D3D11)', Low],
    ['ANGLE (AMD, AMD Radeon(TM) Graphics (0x00001638) Direct3D11 vs_5_0 ps_5_0, D3D11)', Low],
    ['ANGLE (AMD, AMD Radeon(TM) Vega 8 Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)', Low],
    ['ANGLE (AMD, AMD Radeon 780M Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)', Medium],
    ['ANGLE (AMD, AMD Radeon R9 200 Series Direct3D11 vs_5_0 ps_5_0, D3D11)', Medium],
    ['ANGLE (AMD, AMD Radeon(TM) R5 Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)', Low],
    ['ANGLE (AMD, AMD Radeon HD 7900 Series Direct3D11 vs_5_0 ps_5_0, D3D11)', Medium],
    ['ANGLE (AMD, AMD Radeon HD 6450 Direct3D11 vs_5_0 ps_5_0, D3D11)', Low],
    ['ANGLE (AMD, AMD Radeon HD 5700 Series Direct3D11 vs_5_0 ps_5_0, D3D11)', Low],
    ['ANGLE (Intel, Intel(R) Arc(TM) A770 Graphics (0x000056A0) Direct3D11 vs_5_0 ps_5_0, D3D11)', High],
    ['ANGLE (Intel, Intel(R) Iris(R) Xe Graphics (0x00009A49) Direct3D11 vs_5_0 ps_5_0, D3D11)', Medium],
    ['ANGLE (Intel, Intel(R) UHD Graphics 620 (0x00005917) Direct3D11 vs_5_0 ps_5_0, D3D11)', Low],
    ['ANGLE (Intel, Intel(R) UHD Graphics 770 (0x00004680) Direct3D11 vs_5_0 ps_5_0, D3D11)', Medium],
    ['ANGLE (Intel, Intel(R) UHD Graphics (0x00009BC4) Direct3D11 vs_5_0 ps_5_0, D3D11)', Medium],
    ['ANGLE (Intel, Intel(R) HD Graphics 520 (0x00001916) Direct3D11 vs_5_0 ps_5_0, D3D11)', Low],
    ['ANGLE (Intel, Intel(R) Arc(TM) Graphics (0x00007D55) Direct3D11 vs_5_0 ps_5_0, D3D11)', Medium],
    ['ANGLE (AMD, AMD Radeon(TM) 610M (0x0000164E) Direct3D11 vs_5_0 ps_5_0, D3D11)', Low],
    ['ANGLE (Intel, Intel(R) UHD Graphics 600 Direct3D11 vs_5_0 ps_5_0, D3D11)', Low],
    ['ANGLE (Intel, Intel(R) HD Graphics 630 Direct3D11 vs_5_0 ps_5_0, D3D11)', Low],
    ['ANGLE (Intel, Intel(R) HD Graphics 4600 Direct3D11 vs_5_0 ps_5_0, D3D11)', Low],
    ['ANGLE (Intel, Intel(R) HD Graphics 3000 Direct3D11 vs_4_1 ps_4_1, D3D11)', Minimal],
    ['ANGLE (Intel, Intel(R) HD Graphics Direct3D11 vs_4_1 ps_4_1, D3D11)', Minimal],
    ['ANGLE (Intel, Mobile Intel(R) 4 Series Express Chipset Family Direct3D11 vs_4_0 ps_4_0, D3D11)', Minimal],
    ['ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11 vs_5_0 ps_5_0, D3D11)', Minimal],
    ['ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)', Minimal],
    ['Google SwiftShader', Minimal],
    // Chrome on macOS
    ['ANGLE (Apple, ANGLE Metal Renderer: Apple M1, Unspecified Version)', High],
    ['ANGLE (AMD, ANGLE Metal Renderer: AMD Radeon Pro 560X, Unspecified Version)', Medium],
    ['ANGLE (Intel, ANGLE Metal Renderer: Intel(R) UHD Graphics 630, Unspecified Version)', Low],
    ['ANGLE (Intel Inc., Intel(R) Iris(TM) Plus Graphics 655, OpenGL 4.1)', Low],
    ['ANGLE (Intel Inc., Intel HD Graphics 4000 OpenGL Engine, OpenGL 4.1)', Low],
    // Linux, its LLVM notes do not mean a software renderer
    ['ANGLE (AMD, AMD Radeon RX 6600 (radeonsi, navi23, LLVM 15.0.7, DRM 3.49, 6.1.0), OpenGL 4.6)', High],
    ['AMD RENOIR (renoir, LLVM 14.0.6, DRM 3.49, 6.1.0-13-amd64)', Low],
    ['ANGLE (Intel, Mesa Intel(R) UHD Graphics 620 (KBL GT2), OpenGL 4.6)', Low],
    ['Mesa DRI Intel(R) HD Graphics 4000 (IVB GT2)', Low],
    ['ANGLE (Mesa, llvmpipe (LLVM 15.0.7, 256 bits), OpenGL 4.5)', Minimal],
    ['ANGLE (Broadcom, V3D 4.2.14.0, OpenGL ES 3.1)', Minimal],
    ['SVGA3D; build: RELEASE;  LLVM;', Low],
    // Firefox rounds names to a few groups
    ['ANGLE (NVIDIA, NVIDIA GeForce GTX 980 Direct3D11 vs_5_0 ps_5_0), or similar', High],
    ['ANGLE (NVIDIA, NVIDIA GeForce GTX 480 Direct3D11 vs_5_0 ps_5_0), or similar', Low],
    ['GeForce 8800 GTX, or similar', Low],
    ['ANGLE (Intel, Intel(R) HD Graphics 400 Direct3D11 vs_5_0 ps_5_0), or similar', Low],
    ['ANGLE (AMD, Radeon R9 200 Series Direct3D11 vs_5_0 ps_5_0), or similar', Low],
    ['ANGLE (AMD, Radeon HD 3200 Graphics Direct3D11 vs_5_0 ps_5_0), or similar', Low],
    ['llvmpipe, or similar', Minimal],
    // Phones and tablets
    ['Adreno (TM) 740', Medium],
    ['ANGLE (Qualcomm, Adreno (TM) 640, OpenGL ES 3.2 V@0502.0)', Medium],
    ['Adreno (TM) 512', Low],
    ['Adreno (TM) 306', Minimal],
    ['ANGLE (ARM, Mali-G57 MC2, OpenGL ES 3.2 v1.r32p1-01eac0)', Low],
    ['Mali-G78', Medium],
    ['Mali-T830', Minimal],
    ['ANGLE (Imagination Technologies, PowerVR Rogue GE8320, OpenGL ES 3.2)', Minimal],
    ['Apple A12 GPU', Medium],
];

function facts(overrides: Partial<DeviceFacts> = {}): DeviceFacts {
    return { gpu: '', webgl2: true, performanceCaveat: false, coarsePointer: false, ...overrides };
}

describe('rateGpu', () => {
    for (const [name, tier] of renderers) {
        test(name, () => expect(EffectsQuality[rateGpu(name)!]).toBe(EffectsQuality[tier]));
    }

    test('says nothing about names that say nothing', () => {
        for (const name of ['', 'Apple GPU', 'WebKit WebGL', 'Mozilla', 'ANGLE (Unknown, Generic Renderer)']) {
            expect(rateGpu(name)).toBeUndefined();
            expect(isSoftwareRenderer(name)).toBe(false);
        }
    });
});

describe('pickDeviceTier', () => {
    const radeon = 'ANGLE (AMD, AMD Radeon RX 6600 Direct3D11 vs_5_0 ps_5_0, D3D11)';

    test('falls back to the lowest level without a graphics chip', () => {
        expect(pickDeviceTier(facts({ webgl2: false }))).toBe(Minimal);
        expect(pickDeviceTier(facts({ gpu: radeon, performanceCaveat: true }))).toBe(Minimal);
        expect(pickDeviceTier(facts({ gpu: 'Google SwiftShader', cores: 16, memoryGb: 8 }))).toBe(Minimal);
    });

    test('guesses from processor and memory when the name is hidden', () => {
        expect(pickDeviceTier(facts())).toBe(Low);
        expect(pickDeviceTier(facts({ cores: 12 }))).toBe(High);
        expect(pickDeviceTier(facts({ cores: 12, memoryGb: 4 }))).toBe(Medium);
        expect(pickDeviceTier(facts({ cores: 8 }))).toBe(Medium);
        expect(pickDeviceTier(facts({ gpu: 'Apple GPU', cores: 6, coarsePointer: true }))).toBe(Low);
        expect(pickDeviceTier(facts({ cores: 2 }))).toBe(Low);
    });

    test('a good chip does not help a weak processor, little memory or a phone', () => {
        expect(pickDeviceTier(facts({ gpu: radeon, cores: 12, memoryGb: 8 }))).toBe(High);
        expect(pickDeviceTier(facts({ gpu: radeon, cores: 4, memoryGb: 4 }))).toBe(Low);
        expect(pickDeviceTier(facts({ gpu: radeon, cores: 2, memoryGb: 8 }))).toBe(Low);
        expect(pickDeviceTier(facts({ gpu: radeon, cores: 8, memoryGb: 2 }))).toBe(Low);
        expect(pickDeviceTier(facts({ gpu: radeon, cores: 8, memoryGb: 0.5 }))).toBe(Minimal);
        expect(pickDeviceTier(facts({ gpu: radeon, maxTextureSize: 4096 }))).toBe(Low);
        expect(pickDeviceTier(facts({ gpu: 'Adreno (TM) 740', cores: 8, memoryGb: 8, coarsePointer: true }))).toBe(Medium);
    });
});

describe('whole computers', () => {
    const d3d = (name: string) => `ANGLE (${name} Direct3D11 vs_5_0 ps_5_0, D3D11)`, fullHd = 1920 * 1080;
    const computers: Array<[string, Partial<DeviceFacts>, QualityTier]> = [
        ['notebook of an office', { gpu: d3d('Intel, Intel(R) UHD Graphics 620 (0x00005917)'), cores: 8, memoryGb: 8, screenPoints: fullHd }, Low],
        ['the same at a 4K monitor', { gpu: d3d('Intel, Intel(R) UHD Graphics 620 (0x00005917)'), cores: 8, memoryGb: 8, screenPoints: 3840 * 2160 }, Minimal],
        ['ten years old, without a card', { gpu: d3d('Intel, Intel(R) HD Graphics 4600'), cores: 4, memoryGb: 8, screenPoints: fullHd }, Low],
        ['ten years old, with a card', { gpu: d3d('NVIDIA, NVIDIA GeForce GTX 750 Ti'), cores: 4, memoryGb: 8, screenPoints: fullHd }, Medium],
        ['fifteen years old', { gpu: d3d('Intel, Intel(R) HD Graphics 3000'), cores: 4, memoryGb: 4, screenPoints: 1366 * 768 }, Minimal],
        ['cheap notebook with AMD', { gpu: d3d('AMD, AMD Radeon(TM) Vega 3 Graphics'), cores: 4, memoryGb: 4, screenPoints: 1366 * 768 }, Low],
        ['desktop with an RTX 3060', { gpu: d3d('NVIDIA, NVIDIA GeForce RTX 3060 (0x00002503)'), cores: 12, memoryGb: 8, screenPoints: 2560 * 1440 }, High],
        ['MacBook Pro', { gpu: 'ANGLE (Apple, ANGLE Metal Renderer: Apple M3 Pro, Unspecified Version)', cores: 12, memoryGb: 8, screenPoints: 1512 * 982 }, High],
        ['phone', { gpu: 'Adreno (TM) 740', cores: 8, memoryGb: 8, coarsePointer: true, screenPoints: 412 * 915 }, Medium],
    ];
    for (const [name, about, tier] of computers) {
        test(name, () => expect(EffectsQuality[pickDeviceTier(facts(about))]).toBe(EffectsQuality[tier]));
    }
});

describe('probeDevice', () => {
    function context({ name = 'NVIDIA GeForce GTX 970', extension = true, lost = [] as string[] } = {}) {
        return {
            RENDERER: 1,
            MAX_TEXTURE_SIZE: 2,
            getParameter: (key: number) => ({ 1: 'WebKit WebGL', 2: 16384, 3: name } as Record<number, unknown>)[key],
            getExtension: (id: string) => id === 'WEBGL_debug_renderer_info'
                ? extension ? { UNMASKED_RENDERER_WEBGL: 3 } : null
                : { loseContext: () => lost.push('lost') },
        };
    }
    type GetContext = ReturnType<ProbeEnvironment['createCanvas']>['getContext'];
    function environment(getContext: GetContext, rest: Partial<ProbeEnvironment> = {}): ProbeEnvironment {
        return { createCanvas: () => ({ getContext }), ...rest };
    }

    test('reads everything and gives the context back', () => {
        const lost: string[] = [];
        const result = probeDevice(environment(() => context({ lost }), {
            navigator: { hardwareConcurrency: 12, deviceMemory: 8 },
            matchMedia: (query) => ({ matches: query === '(pointer: coarse)' }),
            screen: { width: 1920, height: 1080 },
        }));
        expect(result).toEqual({ gpu: 'NVIDIA GeForce GTX 970', webgl2: true, performanceCaveat: false, maxTextureSize: 16384, cores: 12, memoryGb: 8, coarsePointer: true, screenPoints: 1920 * 1080 });
        expect(lost).toEqual(['lost']);
    });

    test('notices a context the browser does not recommend', () => {
        const result = probeDevice(environment((_type, attributes) => attributes.failIfMajorPerformanceCaveat ? null : context()));
        expect(result.webgl2).toBe(true);
        expect(result.performanceCaveat).toBe(true);
    });

    test('works without the extension, without a context and when everything throws', () => {
        expect(probeDevice(environment(() => context({ extension: false }))).gpu).toBe('WebKit WebGL');
        expect(probeDevice(environment(() => null))).toEqual({ gpu: '', webgl2: false, performanceCaveat: false, maxTextureSize: undefined, cores: undefined, memoryGb: undefined, coarsePointer: false, screenPoints: undefined });
        const hostile = {
            createCanvas() { throw new Error('blocked'); },
            get navigator(): never { throw new Error('blocked'); },
            matchMedia() { throw new Error('blocked'); },
        } as unknown as ProbeEnvironment;
        expect(pickDeviceTier(probeDevice(hostile))).toBe(Minimal);
        const lying = environment(() => context(), { navigator: { hardwareConcurrency: 0, deviceMemory: NaN } });
        expect(probeDevice(lying).cores).toBeUndefined();
        expect(probeDevice(lying).memoryGb).toBeUndefined();
    });
});

describe('applyDeviceDefaults', () => {
    test('keeps the picture on good devices and lowers models and shadows on weak ones', () => {
        const read = (tier: QualityTier) => {
            const { graphics } = new GeneralOptions();
            applyDeviceDefaults(graphics, tier);
            return [graphics.models.value, graphics.shadows.value];
        };
        const untouched = new GeneralOptions().graphics;
        expect(read(High)).toEqual([untouched.models.value, untouched.shadows.value]);
        expect(read(Medium)).toEqual([ModelQuality.High, ShadowQuality.Medium]);
        expect(read(Low)).toEqual([ModelQuality.Low, ShadowQuality.Low]);
        expect(read(Minimal)).toEqual([ModelQuality.Low, ShadowQuality.Off]);
    });
});
