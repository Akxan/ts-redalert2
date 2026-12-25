import type { VfxContext } from "../../../core/VfxContext";
import type { Thrown } from "../../../core/VfxSignals";
import type { Doll } from "../../doll/Doll";
import { TRUNK } from "../../dying/deaths/blown";
import type { Look } from "../../SoldierArt";
import type { CrewTools } from "../CrewPieces";
/** What is left of a gunner who sat in a turret when it came off. */
interface Rider {
    readonly doll: Doll;
    readonly look: Look;
    readonly turret: Thrown;
    /** Seconds until the next drops. */
    drip: number;
    age: number;
}
/** Nobody wants to see it all the time. */
const MOST = 2;
/** Share of the half height of the turret at which his belt is, seen from its middle: hidden just above its ring. */
const BELT = -0.72;
const DROPS_PER_SECOND = 14;
const LONGEST = 9;
/** Turrets that fly through the air with a man in them: his legs hang out of the hole below and swing about. */
export class TurretRiders {
    private riders: Rider[] = [];
    constructor(private readonly ctx: VfxContext, private readonly tools: CrewTools) { }
    get count(): number {
        return this.riders.length;
    }
    /** @returns False if there is no room for him */
    add(turret: Thrown, look: Look): boolean {
        const { ctx: { random }, tools: { corpses: { dolls } }, riders } = this;
        const doll = riders.length < MOST ? dolls.make(look, turret.locate(BELT)) : undefined;
        if (!doll) {
            return false;
        }
        doll.singe(random.range(0.3, 0.6));
        doll.lose(TRUNK);
        const limp = doll.letGo();
        if (!limp) {
            dolls.remove(doll);
            return false;
        }
        limp.takeOff();
        riders.push({ doll, look, turret, drip: 0, age: 0 });
        return true;
    }
    update(dt: number): void {
        const { ctx: { random, view }, tools: { corpses, fragments } } = this;
        for (let i = this.riders.length - 1; i >= 0; i--) {
            const rider = this.riders[i], { doll, turret, look } = rider, { limp } = doll;
            rider.age += dt;
            if (doll.isGone) {
                this.riders.splice(i, 1);
                continue;
            }
            const place = turret.locate(BELT);
            if (!limp || turret.isGone || turret.isResting || rider.age > LONGEST) {
                // It lies still, and what was in it as well.
                limp?.unhook();
                this.riders.splice(i, 1);
                corpses.throw(look, place, 0, 0, 0, 0.5, doll);
                continue;
            }
            doll.hold();
            corpses.dolls.drive(doll, () => limp.hook(doll.skeleton.find("hips"), place, dt));
            rider.drip -= dt;
            if (rider.drip <= 0 && view.contains(place.x, place.y, place.z, 40)) {
                rider.drip = random.range(0.6, 1.4) / DROPS_PER_SECOND;
                fragments.drip(place.x, place.y - 20, place.z);
            }
        }
    }
    clear(): void {
        this.riders.splice(0).forEach(({ doll }) => this.tools.corpses.dolls.remove(doll));
    }
}
