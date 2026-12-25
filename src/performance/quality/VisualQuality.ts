/** User-facing setting. Auto lets the device decide and keeps adapting while playing. */
export enum EffectsQuality {
    Auto = 0,
    Minimal = 1,
    Low = 2,
    Medium = 3,
    High = 4,
    Ultra = 5
}
/** What the sky does. It is a rule of the match, the option page only asks for it. */
export { WeatherMode } from "@/game/weather/WeatherMode";
/** Full-screen 8-bit filter of the battlefield. The HUD always stays sharp. */
export enum PixelFilter {
    Off = 0,
    Palette = 1,
    Pixel2 = 2,
    Pixel3 = 3
}
/** How the battlefield is shown. The match is the same in both. */
export enum ViewMode {
    /** Models on real ground that one can walk around. */
    Solid = 0,
    /** The pictures of the original from their one side. */
    Classic = 1
}
/** How many pictures per second a match shows at most. Fewer of them save power and keep the machine cool. */
export enum FrameLimit {
    /** As many as the screen shows, up to about 120, and 30 where a machine is too slow for a steady 60. */
    Auto = 0,
    Fps30 = 1,
    Fps60 = 2,
    Fps120 = 3,
    None = 4
}
/** A concrete quality level, never Auto. */
export type QualityTier = Exclude<EffectsQuality, EffectsQuality.Auto>;
export interface QualityProfile {
    readonly tier: QualityTier;
    /** Light particles alive at once: sparks, smoke, dust, droplets. */
    readonly maxParticles: number;
    /** Rigid debris alive at once: bounces, slides, collides. */
    readonly maxBodies: number;
    /** Corpses, blood, scorch marks and debris at rest. */
    readonly maxDecals: number;
    /** Multiplier for rain drops, snow flakes and similar, 0..1. */
    readonly weatherDensity: number;
    /** Scrolling fog layers, 0 falls back to a flat tint. */
    readonly fogLayers: number;
    /** Allows the full-screen pass: shock waves, screen shake, 8-bit filter. */
    readonly postProcess: boolean;
    /** Paints the land plant by plant instead of showing the pictures of the map tiles. */
    readonly paintedGround: boolean;
    /** Pixel light pools thrown on the ground by fire and explosions. */
    readonly groundLights: number;
    /** Largest shadow map edge in texels, 0 switches real-time shadows off. */
    readonly maxShadowMapSize: number;
    /** Milliseconds before the shadows of moving units are drawn again, 0 keeps up with every frame. */
    readonly shadowInterval: number;
    /** Decorative motion in menus and HUD. */
    readonly uiMotion: boolean;
    /** Frame rate of the animated menu backdrop, 0 draws one still frame. */
    readonly menuSceneFps: number;
    /** How far the wheel may move the battlefield away: at 0.5 there is four times as much to draw. */
    readonly minZoom: number;
    /** Most screen pixels per game pixel for text, icons and the rest of the interface. */
    readonly maxOutputScale: number;
    /** The graphics card has given up once: no glow, a coarser battlefield, and big pictures reach it one after the other. */
    readonly isCareful?: boolean;
}
/** Largest shadow map edge for a graphics card that has given up once. */
const CAREFUL_SHADOW_MAP_SIZE = 2048;
const profiles: Record<QualityTier, QualityProfile> = {
    [EffectsQuality.Minimal]: {
        tier: EffectsQuality.Minimal,
        maxParticles: 256,
        maxBodies: 32,
        maxDecals: 48,
        weatherDensity: 0.12,
        fogLayers: 0,
        postProcess: false,
        paintedGround: false,
        groundLights: 0,
        maxShadowMapSize: 0,
        shadowInterval: 0,
        uiMotion: false,
        menuSceneFps: 0,
        minZoom: 1,
        maxOutputScale: 1,
    },
    [EffectsQuality.Low]: {
        tier: EffectsQuality.Low,
        maxParticles: 768,
        maxBodies: 80,
        maxDecals: 128,
        weatherDensity: 0.3,
        fogLayers: 1,
        postProcess: false,
        paintedGround: true,
        groundLights: 4,
        maxShadowMapSize: 1024,
        shadowInterval: 45,
        uiMotion: true,
        menuSceneFps: 10,
        minZoom: 1,
        maxOutputScale: 1,
    },
    [EffectsQuality.Medium]: {
        tier: EffectsQuality.Medium,
        maxParticles: 2048,
        maxBodies: 180,
        maxDecals: 320,
        weatherDensity: 0.6,
        fogLayers: 2,
        postProcess: true,
        paintedGround: true,
        groundLights: 8,
        maxShadowMapSize: 2048,
        shadowInterval: 28,
        uiMotion: true,
        menuSceneFps: 15,
        minZoom: 0.75,
        maxOutputScale: 2,
    },
    [EffectsQuality.High]: {
        tier: EffectsQuality.High,
        maxParticles: 5000,
        maxBodies: 360,
        maxDecals: 700,
        weatherDensity: 1,
        fogLayers: 3,
        postProcess: true,
        paintedGround: true,
        groundLights: 16,
        maxShadowMapSize: 4096,
        shadowInterval: 0,
        uiMotion: true,
        menuSceneFps: 20,
        minZoom: 0.5,
        maxOutputScale: 3,
    },
    [EffectsQuality.Ultra]: {
        tier: EffectsQuality.Ultra,
        maxParticles: 10000,
        maxBodies: 700,
        maxDecals: 1400,
        weatherDensity: 1.5,
        fogLayers: 3,
        postProcess: true,
        paintedGround: true,
        groundLights: 24,
        maxShadowMapSize: 4096,
        shadowInterval: 0,
        uiMotion: true,
        menuSceneFps: 30,
        minZoom: 0.5,
        maxOutputScale: 3,
    },
};
export function getQualityProfile(tier: QualityTier): QualityProfile {
    return profiles[tier];
}
/** The same level for a graphics card that has given up once. */
export function getCarefulProfile(tier: QualityTier): QualityProfile {
    const profile = profiles[tier];
    return { ...profile, maxShadowMapSize: Math.min(profile.maxShadowMapSize, CAREFUL_SHADOW_MAP_SIZE), isCareful: true };
}
