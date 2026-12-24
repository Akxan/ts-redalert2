import type { VfxContext } from "../../core/VfxContext";
import type { Point } from "../../life/Facade";
import type { House } from "../houses/House";
import type { Flyers, LooseKind } from "./Flyers";
import type { LooseName } from "./looseKinds";
/** Whirls at once by quality level from Minimal to Ultra. */
const MOST = [0, 0, 1, 2, 4, 5];
/** New ones per second in the strongest gale. */
const RATE = 1.1;
const SECONDS = [3, 7] as const;
const RADIUS = [170, 260] as const;
const SPEED = [420, 760] as const;
/** World units between the wall and the middle. */
const OUTSIDE = 150;
/** Leaves and papers per second that get caught. */
const CATCH = 5;
const LEAF_LOAD = 0.7;
interface Whirl {
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly radius: number;
    /** World units per second where it is fastest, above 0 against the clock seen from above. */
    readonly speed: number;
    left: number;
}
const spot: Point = { x: 0, y: 0, z: 0 };
/** Dust and leaves turn in the lee of houses. */
export class CornerWhirls {
    private readonly whirls: Whirl[] = [];
    /** @param _air Hears of the whirls from `ctx.air` like everybody else */
    constructor(private readonly ctx: VfxContext, _air: unknown, private readonly flyers: Flyers,
        private readonly kinds: Readonly<Record<LooseName, LooseKind>>) { }
    update(dt: number, houses: readonly House[]): void {
        const { whirls, ctx: { air, weather, random, quality } } = this;
        for (let i = whirls.length - 1; i >= 0; i--) {
            const whirl = whirls[i], { x, y, z, radius, speed } = whirl;
            whirl.left -= dt * (weather.gale > 0.05 ? 1 : 3);
            if (whirl.left > 0) {
                air.whirl(whirl, x, y, z, radius, speed);
                this.fill(whirl, dt);
            }
            else {
                whirls.splice(i, 1);
            }
        }
        if (houses.length && whirls.length < MOST[quality.tier] && random.chance(RATE * weather.gale * dt)) {
            const whirl = this.start(random.pick(houses));
            if (whirl) {
                whirls.push(whirl);
            }
        }
    }
    private start({ facade, building: { art: { foundation: { width, height } } } }: House): Whirl | undefined {
        const { random, wind, ground, weather } = this.ctx;
        // Only the wall that the wind blows away from has a lee.
        const isLeft = wind.z > wind.x;
        if ((isLeft ? wind.z : wind.x) <= 0) {
            return undefined;
        }
        facade.site.placeOnEdge((isLeft ? random.range(0.2, 0.8) * width : width + random.range(0.2, 0.8) * height) / (width + height), OUTSIDE, spot);
        if (ground.hasRoof(spot.x, spot.z) || ground.isWater(spot.x, spot.z)) {
            return undefined;
        }
        return {
            x: spot.x, y: ground.groundY(spot.x, spot.z), z: spot.z, radius: random.range(...RADIUS), speed: random.range(...SPEED) * random.sign() * (0.5 + 0.5 * weather.gale),
            left: random.range(...SECONDS),
        };
    }
    private fill({ x, z, radius, left }: Whirl, dt: number): void {
        const { ctx: { random, ground, weather, kit, particles, quality }, flyers, kinds } = this;
        if (left < 1) {
            return;
        }
        const place = () => {
            const angle = random.next() * Math.PI * 2, distance = radius * random.range(0.25, 0.7);
            spot.x = x + Math.cos(angle) * distance;
            spot.z = z + Math.sin(angle) * distance;
            spot.y = ground.groundY(spot.x, spot.z) + random.range(0, 40);
        };
        if (flyers.load < LEAF_LOAD && random.chance(CATCH * quality.weatherDensity * dt)) {
            place();
            flyers.launch(random.chance(0.75) ? kinds.dryLeaf : kinds.paper, spot);
        }
        if (weather.wetness < 0.15 && weather.snow < 0.3 && random.chance(CATCH * 1.6 * quality.weatherDensity * dt)) {
            place();
            particles.spawn(kit.wisp, spot.x, spot.y + 8, spot.z, 0, 30, 0, 1, kit.surfaceRow(ground.surfaceAt(spot.x, spot.z)), 1.6);
        }
    }
}
