import type { TerrainSurface } from "../core/Terrain";
/** World units that somebody goes out of the way of a hole at most, and how far he looks ahead and to his sides. */
const MOST = 48;
const AHEAD = 78;
const ASIDE = 62;
/** Level of the ground below which he does not like to step, and that of a hole that he keeps away from as far as he can. */
const SHALLOW = -13;
const DEEP = -52;
/** World units by which one side has to be higher than the other until he has made up his mind. */
const SURE = 16;
/** Seconds in which he changes his way, and world units per second at which he counts as walking. */
const SECONDS = 0.32;
const WALKING = 45;
/**
 * Nobody on foot walks right through a hole if there is a way beside it. He is only seen there: the match knows nothing about it, and as
 * soon as the ground is level again he is back in his place. Whoever stops stays where he stands.
 */
export class Sidestep {
    x = 0;
    z = 0;
    private lastX = NaN;
    private lastZ = NaN;
    /** @param x Place in the match, `z` as well */
    update(terrain: Pick<TerrainSurface, "reliefAt">, x: number, z: number, dt: number): void {
        const wayX = x - this.lastX, wayZ = z - this.lastZ, way = Math.hypot(wayX, wayZ);
        this.lastX = x;
        this.lastZ = z;
        // Also false in the first frame.
        if (!(way > WALKING * dt) || way > ASIDE) {
            return;
        }
        const dirX = wayX / way, dirZ = wayZ / way, level = Math.min(terrain.reliefAt(x, z), terrain.reliefAt(x + dirX * AHEAD, z + dirZ * AHEAD));
        let wanted = 0;
        if (level < SHALLOW) {
            const sideAt = (aside: number) => terrain.reliefAt(x + dirX * AHEAD * 0.6 + dirZ * aside, z + dirZ * AHEAD * 0.6 - dirX * aside);
            // On the lip between two holes he goes on, and he has no choice in the middle of a big one.
            const better = Math.min(1, Math.max(-1, (Math.max(sideAt(ASIDE), sideAt(ASIDE / 2)) - Math.max(sideAt(-ASIDE), sideAt(-ASIDE / 2))) / SURE));
            wanted = better * MOST * Math.min(1, (level - SHALLOW) / (DEEP - SHALLOW));
        }
        const share = 1 - Math.exp(-dt / SECONDS);
        this.x += (dirZ * wanted - this.x) * share;
        this.z += (-dirX * wanted - this.z) * share;
    }
    reset(): void {
        this.x = this.z = 0;
        this.lastX = this.lastZ = NaN;
    }
}
