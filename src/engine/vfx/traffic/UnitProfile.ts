import { LocomotorType } from "@/game/type/LocomotorType";
import { SpeedType } from "@/game/type/SpeedType";
/** What carries a unit. Decides what it stirs up. */
export enum Drive {
    /** Airships, missiles, things that never move. */
    None = 0,
    Tracks = 1,
    Wheels = 2,
    /** Walking machines. */
    Legs = 3,
    Boots = 4,
    Paws = 5,
    Hover = 6,
    Ship = 7,
    /** Animals of the sea. */
    Fins = 8,
    Rotor = 9,
    /** Planes with propellers. */
    Wings = 10,
    /** Planes with a hot engine. */
    Jet = 11,
    Jetpack = 12
}
export interface UnitProfile {
    readonly drive: Drive;
    /** Distances from the centre to the edges in world units. */
    readonly front: number;
    readonly rear: number;
    readonly side: number;
    readonly top: number;
    /** Height of the middle of the hull. */
    readonly middle: number;
    /** 0.2 = a car, 1 = a heavy tank. */
    readonly heft: number;
}
/** The parts of a unit type that matter here. Retail data can lack any of them. */
export interface UnitType {
    name: string;
    rules: {
        locomotor?: LocomotorType;
        speedType?: SpeedType;
        weight?: number;
        strength?: number;
        organic?: boolean;
        isHuman?: boolean;
        balloonHover?: boolean;
        fighter?: boolean;
    };
    art?: { imageName?: string; isVoxel?: boolean };
    isInfantry(): boolean;
}
interface VoxelSource {
    get(name: string): { sections: { minBounds: Bound; maxBounds: Bound }[] } | undefined;
}
interface Bound {
    x: number;
    y: number;
    z: number;
}
/** World units per voxel: one screen pixel, turned by the 45 degrees of the camera. */
const VOXEL = (256 / 30) * Math.SQRT1_2;
const MAX_TYPES = 256;
type Size = readonly [front: number, rear: number, side: number, top: number, middle?: number];
/** Size of a unit in front of, behind, beside and above its centre when its model is not known. */
const USUAL_SIZES: Record<Drive, Size> = {
    [Drive.None]: [90, 90, 50, 60],
    [Drive.Tracks]: [105, 105, 64, 90],
    [Drive.Wheels]: [85, 85, 44, 70],
    [Drive.Legs]: [50, 50, 50, 60],
    [Drive.Boots]: [10, 10, 10, 130],
    [Drive.Paws]: [30, 30, 8, 70],
    [Drive.Hover]: [130, 130, 80, 80],
    [Drive.Ship]: [230, 230, 60, 120],
    [Drive.Fins]: [60, 60, 30, 20],
    [Drive.Rotor]: [110, 130, 60, 90],
    [Drive.Wings]: [150, 140, 150, 60],
    [Drive.Jet]: [110, 100, 85, 50],
    [Drive.Jetpack]: [10, 10, 10, 130],
};
/** Profiles per unit type, worked out when a type is first seen. */
export class UnitProfiles {
    private profiles = new Map<string, UnitProfile>();
    constructor(private voxels?: VoxelSource) { }
    get(unit: UnitType): UnitProfile {
        let profile = this.profiles.get(unit.name);
        if (!profile) {
            if (this.profiles.size >= MAX_TYPES) {
                this.profiles.clear();
            }
            profile = createProfile(unit, this.voxels);
            this.profiles.set(unit.name, profile);
        }
        return profile;
    }
}
export function createProfile(unit: UnitType, voxels?: VoxelSource): UnitProfile {
    const drive = getDrive(unit);
    const [front, rear, side, top, middle = top / 2] = measureModel(unit, voxels) ?? USUAL_SIZES[drive];
    const { weight, strength } = unit.rules;
    return { drive, front, rear, side, top, middle, heft: Math.min(1, Math.max(0.2, (weight || 0) / 3.5, (strength || 0) / 600)) };
}
function getDrive(unit: UnitType): Drive {
    const { locomotor, speedType, organic, isHuman, balloonHover, fighter } = unit.rules;
    const walks = unit.isInfantry();
    switch (locomotor) {
        case LocomotorType.Statue:
        case LocomotorType.Missile:
            return Drive.None;
        case LocomotorType.Aircraft:
            return fighter ? Drive.Jet : Drive.Wings;
        case LocomotorType.Jumpjet:
            return walks ? Drive.Jetpack : balloonHover ? Drive.None : Drive.Rotor;
        case LocomotorType.Hover:
            return Drive.Hover;
        case LocomotorType.Ship:
            return organic ? Drive.Fins : Drive.Ship;
    }
    if (walks) {
        return isHuman === false ? Drive.Paws : Drive.Boots;
    }
    return unit.art?.isVoxel === false ? Drive.Legs : speedType === SpeedType.Track ? Drive.Tracks : Drive.Wheels;
}
/** Voxel models lie along x, their y axis goes across and z up. */
function measureModel({ art }: UnitType, voxels?: VoxelSource): Size | undefined {
    const sections = art?.isVoxel && art.imageName ? voxels?.get(art.imageName.toLowerCase() + ".vxl")?.sections : undefined;
    if (!sections?.length) {
        return undefined;
    }
    let front = 0;
    let rear = 0;
    let side = 0;
    let top = 0;
    let bottom = 0;
    for (const { minBounds, maxBounds } of sections) {
        front = Math.max(front, maxBounds.x * VOXEL);
        rear = Math.max(rear, -minBounds.x * VOXEL);
        side = Math.max(side, maxBounds.y * VOXEL, -minBounds.y * VOXEL);
        top = Math.max(top, maxBounds.z * VOXEL);
        bottom = Math.min(bottom, minBounds.z * VOXEL);
    }
    const plausible = (size: number, max: number) => size > 15 && size < max;
    return plausible(front, 700) && plausible(rear, 700) && plausible(side, 400)
        ? [front, rear, side, top, (top + bottom) / 2] : undefined;
}
