/** What a sole, a wheel or a track touches. The picture and the sound of a step both go by it. */
export type Underfoot =
    "earth" | "grass" | "sand" | "gravel" | "paved" | "rock" | "mud" | "puddle" | "water" | "snow" | "slush" | "blood" | "wood" | "metal";
/** A foot, a paw or the leg of a machine touches the ground. */
export interface Footfall {
    x: number;
    y: number;
    z: number;
    on: Underfoot;
    /** 0.2 = a dog, 1 = a soldier, 8 = a walking machine. */
    weight: number;
    /** World units per second. */
    speed: number;
}
/** What a unit that drives or swims does to the ground at the moment. */
export interface Rolling {
    /** Which unit it is, so that its sound can go on without a gap. */
    id: number;
    x: number;
    y: number;
    z: number;
    on: Underfoot;
    way: "tracks" | "wheels" | "hover" | "hull";
    /** 0.2 = a car, 1 = a heavy tank. */
    heft: number;
    /** World units per second. */
    speed: number;
    /** Depth of the water it goes through in world units. */
    depth: number;
    /** Throttle, 0 to 1. A tank that cruises on a road needs about a tenth, one that climbs out of a crater all of it. */
    effort: number;
    /** 0 = the tracks or wheels roll, 1 = they spin on the spot. The same for locked ones that slide on. */
    slip: number;
}
/** A moment on the way through a crater, over a rim or up a slope. */
export interface Jolt {
    /** Which unit it is, as in `Rolling`. */
    id: number;
    x: number;
    y: number;
    z: number;
    /** An edge breaks off below it and it tips over, its hull hits the bottom, its tracks spin and find hold again. */
    what: "edge" | "bottom" | "grip";
    on: Underfoot;
    /** 0.2 = a car, 1 = a heavy tank. */
    heft: number;
    /** 0 to 1. */
    force: number;
}
