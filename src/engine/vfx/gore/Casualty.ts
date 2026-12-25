import type { VfxContext } from "../core/VfxContext";
import type { Blast, BlastKind } from "../core/VfxSignals";
import type { Vehicle } from "./CrushTrail";
import type { DeathAnimation } from "./DeathAnimation";
import type { Circumstances } from "./deathPlan";
import type { Doll } from "./doll/Doll";
import type { Push } from "./Fragments";
import type { Helmet, Weapon } from "./goreSprites";
import type { Attacker } from "./readCasualty";
import type { Look, ShownPicture } from "./SoldierArt";
/** Somebody died. Holds copies only, because the match forgets its object at once. */
export interface Casualty extends Push {
    circumstances: Circumstances;
    look: Look;
    /** Number of the direction he looks to, like in the images of the match. */
    facing: number;
    /** World units above the ground. */
    height: number;
    isMoving: boolean;
    isProne: boolean;
    attacker?: Attacker;
    helmet?: Helmet;
    weapon?: Weapon;
    /** Hung on a parachute. */
    chute?: boolean;
    /** Its picture in the match. */
    canopy?: ShownPicture;
    /** A cliff came down with him or on him. */
    isRockFall?: boolean;
    /** Drove over them. */
    vehicle?: Vehicle;
    /** What the match shows meanwhile. */
    animation?: DeathAnimation;
    /** One of the dead who will get up again where he lies: nothing comes off him. */
    isRestless?: () => boolean;
    /** His 3D figure. Then neither the match nor a picture shows him. */
    doll?: Doll;
}
/** What somebody feels of an explosion. */
export interface Blow {
    /** Unit vector away from it, 0/0 if it went off below him. */
    dirX: number;
    dirZ: number;
    /** 0.2 = pushes him over, 0.6 = tears him apart. */
    force: number;
    kind: BlastKind;
}
interface RecentBlast extends Blast {
    time: number;
}
const REMEMBERED = 12;
const SECONDS = 0.4;
/** World units from the middle in which there is no direction. */
const BELOW = 24;
/** Remembers where it exploded, because the match only says who fired. */
export class RecentBlasts {
    private blasts: RecentBlast[] = [];
    private time = 0;
    constructor(ctx: VfxContext) {
        ctx.signals.blast.on((blast) => {
            this.blasts.push({ ...blast, time: this.time });
            if (this.blasts.length > REMEMBERED) {
                this.blasts.shift();
            }
        });
    }
    update(dt: number): void {
        this.time += dt;
    }
    /** The strongest of the last explosions at a place. */
    find(place: { x: number; z: number }): Blow | undefined {
        let strongest: Blow | undefined;
        for (const { x, z, power, kind, time } of this.blasts) {
            const strength = Math.sqrt(power);
            const distance = Math.hypot(place.x - x, place.z - z);
            const force = strength * (1 - distance / (170 + 130 * strength));
            if (this.time - time < SECONDS && force > (strongest?.force ?? 0)) {
                const isBelow = distance < BELOW;
                strongest = {
                    force, kind, dirX: isBelow ? 0 : (place.x - x) / distance, dirZ: isBelow ? 0 : (place.z - z) / distance,
                };
            }
        }
        return strongest;
    }
    /** Turns a push away from the closest explosion of the last moments. */
    redirect(push: Push): void {
        const blow = this.find(push);
        if (blow) {
            push.dirX = blow.dirX;
            push.dirZ = blow.dirZ;
        }
    }
}
