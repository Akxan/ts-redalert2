import type * as THREE from "three";
import { Coords } from "@/game/Coords";
import { PIXEL_RISE } from "../core/SpriteBatch";
import { viewFrame } from "../core/ViewFrame";
import type { VfxRandom } from "../core/VfxRandom";
import type { ViewWindow } from "../core/ViewWindow";
import type { WhirlPuff } from "./layers/WhirlLayer";
import { mix } from "./ranges";
const TILE = Coords.LEPTONS_PER_TILE;
/** Clouds at the same time on a good device. The shader loops over them. */
export const MAX_PUFFS = 34;
const LIFE = [1.2, 2.5] as const;
/** Tiles from the axis at birth, for a rope and for a strong funnel, and units per second it moves outwards. */
const AWAY = [0.3, 1.25] as const;
const OUTWARDS = [30, 150] as const;
/** Radians per second around the axis, and units per second upwards. */
const TURNING = [2.4, 4] as const;
const RISING = [30, 230] as const;
/** Pixels of its radius at birth, for a rope and for a strong funnel, and how much it grows until it is gone. */
const RADIUS = [5, 17] as const;
const GROWTH = 1.1;
/** Share of the way of the tornado that a cloud does not come along. */
const LAG = 0.55;
/** Numbers that tell the clouds apart in the shader. */
const LOOKS = 60;
interface Puff {
    /** World units from the foot of the tornado, where the cloud turns around. */
    x: number;
    z: number;
    angle: number;
    away: number;
    height: number;
    turning: number;
    outwards: number;
    rising: number;
    radius: number;
    age: number;
    life: number;
    look: number;
}
/** Clouds of dust that roll around the foot of a tornado, swell, rise and fall behind. */
export class TornadoSkirt {
    private puffs: Puff[] = [];
    private wanted = 0;
    constructor(private random: VfxRandom) { }
    /**
     * @param strength 0 to 1
     * @param speedX World units per second the tornado moves
     * @param limit Number of clouds at full strength
     */
    update(seconds: number, strength: number, speedX: number, speedZ: number, limit: number): void {
        const { random, puffs } = this;
        const [shortest, longest] = LIFE;
        this.wanted += (Math.min(MAX_PUFFS, limit) * Math.min(1, strength * 1.8) * seconds * 2) / (shortest + longest);
        for (; this.wanted >= 1; this.wanted--) {
            if (puffs.length < Math.min(MAX_PUFFS, limit)) {
                puffs.push({
                    x: 0, z: 0, angle: random.next() * Math.PI * 2, away: mix(AWAY, strength) * TILE * random.range(0.35, 1), height: 0,
                    turning: random.range(...TURNING), outwards: random.range(...OUTWARDS), rising: random.range(...RISING) * (0.35 + 0.65 * strength),
                    radius: mix(RADIUS, strength) * random.range(0.65, 1.35), age: 0, life: random.range(shortest, longest), look: random.int(0, LOOKS - 1),
                });
            }
        }
        for (const puff of puffs) {
            puff.age += seconds;
            // Slower the further it gets away.
            const slower = 1 - (0.6 * puff.age) / puff.life;
            puff.angle -= puff.turning * slower * seconds;
            puff.away += puff.outwards * seconds;
            puff.height += puff.rising * slower * seconds;
            puff.x -= speedX * LAG * seconds;
            puff.z -= speedZ * LAG * seconds;
        }
        this.puffs = puffs.filter(({ age, life }) => age < life);
    }
    /**
     * Lists the clouds from the back to the front: middle in pixels from the foot, y up, radius, and number plus age from 0 to 1.
     * @returns How many there are, and how many of them are behind the axis
     */
    write(target: readonly THREE.Vector4[], view: ViewWindow): [all: number, behind: number] {
        const places = this.puffs.map((puff) => {
            const x = puff.x + Math.cos(puff.angle) * puff.away;
            const z = puff.z + Math.sin(puff.angle) * puff.away;
            // The picture stands upright behind the foot and lies on the ground in front of it, see `FunnelLayer`.
            const { uGround, uRise } = viewFrame.uniforms, y = view.toScreenY(x, 0, z);
            return { puff, x: view.toScreenX(x, z), y: y > 0 ? (y * 0.5) / uGround.value.y : y / uRise.value };
        }).sort((a, b) => a.y - b.y);
        places.forEach(({ puff, x, y }, i) => {
            const age = puff.age / puff.life;
            const radius = puff.radius * Math.min(1, age * 6) * (1 + GROWTH * age);
            target[i].set(x, puff.height / PIXEL_RISE + radius * 0.6 - y, Math.max(0.1, radius), puff.look + Math.min(0.99, age));
        });
        return [places.length, places.filter(({ y }) => y < 0).length];
    }
    /** The same for the 3D view: where the clouds are in the world. @param foot The foot of the tornado */
    list(foot: { x: number; z: number }): WhirlPuff[] {
        return this.puffs.map((puff) => {
            const age = puff.age / puff.life, radius = puff.radius * (0.35 + 0.65 * Math.min(1, age * 5)) * (1 + GROWTH * age);
            return {
                x: foot.x + puff.x + Math.cos(puff.angle) * puff.away, z: foot.z + puff.z + Math.sin(puff.angle) * puff.away,
                above: puff.height / PIXEL_RISE + radius * 0.45, radius, look: puff.look, age,
            };
        });
    }
    clear(): void {
        this.puffs = [];
    }
}
