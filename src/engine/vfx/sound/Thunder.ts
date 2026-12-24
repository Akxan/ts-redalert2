import { Coords } from "@/game/Coords";
import { toPlace } from "../weather/places";
import { WeatherKind } from "../WeatherInfo";
import type { SingleName } from "./levels";
import type { SoundTools } from "./SoundTools";
const NAMES: readonly SingleName[] = ["thunderNear", "thunderMid", "thunderFar"];
/** Tiles from the middle of the view from which on a thunder only rolls in the distance. */
const FAR = 48;
/** Pixels around the view in which a bolt still cracks. */
const CLOSE = 80;
/** Seconds per tile. The sound is slower than it should be, for a battlefield stands for a larger place. */
const DELAY = 0.07;
/** Weather with bolts, near or behind the horizon. */
const STORMS: ReadonlySet<WeatherKind> = new Set([WeatherKind.Storm, WeatherKind.Hail, WeatherKind.Tornado]);
/** Seconds without a flash after which a storm rolls behind the horizon. */
const PAUSE = [14, 30] as const;
/** The light of a bolt is first, its thunder follows as late as the bolt is far away. */
export class Thunder {
    private pause: number;
    private isPrepared = false;
    constructor(private tools: SoundTools) {
        this.pause = tools.ctx.random.range(...PAUSE);
    }
    /** @param strength 0 to 1 */
    strike(x: number, z: number, strength: number): void {
        const { voices, listener, ctx: { random, ground, view } } = this.tools;
        const center = toPlace(view.centerX, view.centerY);
        const distance = Math.hypot(x - center.x, z - center.z) / Coords.LEPTONS_PER_TILE;
        const delay = 0.08 + distance * DELAY * random.range(0.85, 1.15);
        this.pause = random.range(...PAUSE);
        // Everybody saw the flash, but nothing tells which place under the shroud it came from.
        const isKnown = listener.isRevealed(x, z);
        const pan = isKnown ? listener.getPan(x, z) * 0.6 : 0;
        const nearness = listener.getNearness(x, ground.groundY(x, z), z, CLOSE);
        if (nearness > 0) {
            voices.request("thunderNear", (0.5 + 0.5 * strength) * nearness, pan, { delay });
        }
        else {
            voices.request(isKnown && distance < FAR ? "thunderMid" : "thunderFar", 0.5 + 0.7 * strength, pan, { delay });
        }
    }
    /** @param seconds Match time */
    update(seconds: number): void {
        const { voices, ctx: { weather: { kind, intensity }, random } } = this.tools;
        const isStorm = STORMS.has(kind) && intensity > 0.3;
        if (isStorm && !this.isPrepared) {
            NAMES.forEach((name) => voices.prepare(name));
        }
        this.isPrepared = isStorm;
        if (!isStorm) {
            return;
        }
        this.pause -= seconds;
        if (this.pause <= 0) {
            this.pause = random.range(...PAUSE);
            voices.request("thunderFar", random.range(0.4, 0.8) * intensity, random.spread(0.6));
        }
    }
}
