import { SoundSpec } from "./SoundSpec";
/** Share of its volume with which a sound starts. VShift says by how many percent it may be quieter at most. */
export function getVolumeShift({ vShift }: Pick<SoundSpec, "vShift">): number {
    return vShift ? 1 - (Math.random() * vShift.max) / 100 : 1;
}
