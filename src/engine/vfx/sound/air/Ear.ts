import type { Listener } from "../Listener";
import { viewFrame } from "../../core/ViewFrame";
import type { VfxContext } from "../../core/VfxContext";
/** World units that sound runs in a second: 343 m. */
export const SOUND_SPEED = 17560;
/** World units, 30 m, up to which the air takes nothing away that anybody would miss. */
const CLEAR = 1500;
/** Hertz that are left close by, and the way after which half of them are gone. Air, grass and houses swallow the highs first. */
const BRIGHT = 18000;
const HALF_WAY = 3900;
/** What the way through the air does to a sound. */
export interface Way {
    /** Seconds until it arrives. */
    readonly delay: number;
    /** Hertz above which it is dull, undefined if nothing is missing. */
    readonly tone?: number;
}
const AT_ONCE: Way = { delay: 0 };
/** The place on the ground in the middle of the view: there one listens. */
export class Ear {
    x = 0;
    y = 0;
    z = 0;
    constructor(private ctx: VfxContext, private listener: Listener) { }
    update(): void {
        const { view, ground } = this.ctx;
        // On a hill one looks at a place further away than on the plain below it.
        viewFrame.toPlace(view.centerX, view.centerY, this, this.y);
        this.y = ground.mapY(this.x, this.z);
    }
    /** World units to a place, along the ground. */
    getDistance(x: number, z: number): number {
        return Math.hypot(x - this.x, z - this.z);
    }
    /** Light comes at once, sound takes its time. In the classic view everything is heard when it happens, as ever. */
    getWay(x: number, z: number): Way {
        return viewFrame.isSolid ? cross(this.getDistance(x, z)) : AT_ONCE;
    }
    /** What is left of this way for a sound that `Voices` play: they themselves add what lies beside the view. */
    getWayInView(x: number, z: number): Way {
        const { delay, tone } = this.getWay(x, z);
        return { delay: this.shorten(delay, x, z), tone };
    }
    /** Less than 0 if `Voices` add more than the way takes. @param delay Seconds for the whole way of a sound that they play */
    shorten(delay: number, x: number, z: number): number {
        const { listener } = this;
        return delay - listener.getLag(listener.getOutside(x, this.ctx.ground.groundY(x, z), z));
    }
}
/** @param distance World units */
export function cross(distance: number): Way {
    return { delay: distance / SOUND_SPEED, tone: distance > CLEAR ? BRIGHT / (1 + Math.pow(distance / HALF_WAY, 1.3)) : undefined };
}
