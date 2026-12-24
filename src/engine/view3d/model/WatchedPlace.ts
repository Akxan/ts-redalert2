import * as THREE from 'three';
/** A place in the world that tells when something moves it, as the quaternions of three.js do. Moving it to where it is already says nothing. */
export class WatchedPlace extends THREE.Vector3 {
    protected ownX = 0;
    protected ownY = 0;
    protected ownZ = 0;
    constructor(protected readonly tell: () => void) {
        super();
    }
    /** A copy belongs to nobody. */
    override clone(): this {
        return new THREE.Vector3(this.x, this.y, this.z) as this;
    }
}
/** The parts of it that the coordinates need. Three.js sets them before there is anybody to tell. */
interface Watched {
    ownX: number;
    ownY: number;
    ownZ: number;
    tell?(): void;
}
// A class cannot replace plain fields of another one by these, so they are put there afterwards.
Object.defineProperties(WatchedPlace.prototype, {
    x: {
        get(this: Watched) {
            return this.ownX;
        },
        set(this: Watched, x: number) {
            if (x !== this.ownX) {
                this.ownX = x;
                this.tell?.();
            }
        },
    },
    y: {
        get(this: Watched) {
            return this.ownY;
        },
        set(this: Watched, y: number) {
            if (y !== this.ownY) {
                this.ownY = y;
                this.tell?.();
            }
        },
    },
    z: {
        get(this: Watched) {
            return this.ownZ;
        },
        set(this: Watched, z: number) {
            if (z !== this.ownZ) {
                this.ownZ = z;
                this.tell?.();
            }
        },
    },
});
