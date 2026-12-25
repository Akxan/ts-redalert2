import type { GrainType } from "./GrainField";
import { Grain } from "./grainShader";
/** Everything that flies out of the ground, and how. The finer it is, the sooner the air stops it. */
export const GRAINS = {
    clod: { looks: Grain.Lump, drag: 0.5, hop: 0.17, rest: 5.5, stretch: 0, wind: 0.04 },
    crumb: { looks: Grain.Lump, drag: 2.2, hop: 0, rest: 2.2, stretch: 0.2, wind: 0.25 },
    sand: { looks: Grain.Lump, drag: 2, hop: 0, rest: 1.5, stretch: 0.5, wind: 0.3 },
    mud: { looks: Grain.String, drag: 0.6, hop: 0, rest: 2.4, stretch: 1.6, wind: 0 },
    snow: { looks: Grain.Flake, drag: 2.6, hop: 0, rest: 1.1, stretch: 0.35, wind: 0.5 },
    stone: { looks: Grain.Splinter, drag: 0.2, hop: 0.36, rest: 7, stretch: 0, wind: 0 },
    /** Crumbs of stone. */
    grit: { looks: Grain.Splinter, drag: 1.7, hop: 0.12, rest: 2.4, stretch: 0.2, wind: 0.2 },
    plate: { looks: Grain.Plate, drag: 0.3, hop: 0.34, rest: 5, stretch: 0, wind: 0 },
    drop: { looks: Grain.Drop, drag: 0.55, hop: 0, rest: 0, stretch: 1.1, wind: 0.08 },
    foam: { looks: Grain.Foam, drag: 0.8, hop: 0, rest: 0, stretch: 0.6, wind: 0.16 },
    /** So fine that it hangs in the air. */
    mist: { looks: Grain.Dust, drag: 3.4, hop: 0, rest: 0, stretch: 1.25, wind: 0.8 },
    ember: { looks: Grain.Ember, drag: 0.8, hop: 0.3, rest: 0.7, stretch: 0.5, wind: 0.1 },
} satisfies Record<string, GrainType>;
