import { EffectsQuality, type QualityTier } from "@/performance/quality/VisualQuality";
/** What a level of quality allows. */
export interface VoltLevel {
    /** Currents that are seen at the same time. */
    currents: number;
    /** Kinks of the arcs, main channels, and chance of a fine twig at every kink. */
    kinks: number;
    leaders: number;
    twigs: number;
    /** Share of the usual number of places it runs to, and of strikes. */
    goals: number;
    strikes: number;
    /** Light in the water, and sparks on it, 0 to 1. */
    hasGlow: boolean;
    sparks: number;
    /** Arcs that climb up on somebody, and things with arcs all over them. */
    climbs: number;
    skins: number;
    lamps: number;
}
const NONE: VoltLevel = { currents: 0, kinks: 0, leaders: 0, twigs: 0, goals: 0, strikes: 0, hasGlow: false, sparks: 0, climbs: 0, skins: 0, lamps: 0 };
export const LEVELS: Record<QualityTier | EffectsQuality, VoltLevel> = {
    [EffectsQuality.Auto]: NONE,
    [EffectsQuality.Minimal]: { currents: 4, kinks: 130, leaders: 4, twigs: 0, goals: 0.5, strikes: 0.35, hasGlow: false, sparks: 0, climbs: 0, skins: 4, lamps: 1 },
    [EffectsQuality.Low]: { currents: 6, kinks: 220, leaders: 5, twigs: 0.04, goals: 0.7, strikes: 0.5, hasGlow: true, sparks: 0.4, climbs: 4, skins: 10, lamps: 2 },
    [EffectsQuality.Medium]: { currents: 8, kinks: 330, leaders: 5, twigs: 0.08, goals: 0.85, strikes: 0.7, hasGlow: true, sparks: 0.8, climbs: 9, skins: 24, lamps: 3 },
    [EffectsQuality.High]: { currents: 10, kinks: 430, leaders: 6, twigs: 0.1, goals: 1, strikes: 0.9, hasGlow: true, sparks: 1, climbs: 14, skins: 40, lamps: 4 },
    [EffectsQuality.Ultra]: { currents: 12, kinks: 500, leaders: 6, twigs: 0.12, goals: 1.1, strikes: 1, hasGlow: true, sparks: 1, climbs: 18, skins: 64, lamps: 5 },
};
