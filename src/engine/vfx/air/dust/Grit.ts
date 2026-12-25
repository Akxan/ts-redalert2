import { BodyType } from "../../core/BodyPool";
import { Surface } from "../../core/GroundModel";
import type { VfxContext } from "../../core/VfxContext";
import type { Flow } from "../AirField";
import type { LooseGround } from "./LooseGround";
/** Stones that jump per second altogether, and how many may have piled up. */
const STONES = 26;
const MOST_AT_ONCE = 5;
/** Share of the room for bodies that is left to what has been blown to pieces. */
const SPARE = 0.5;
/** Force from which on the stones of a ground roll, and how many of them lie there: 1 = gravel. */
const HARD_TO_MOVE = 0.3;
const GRAVEL: Partial<Record<Surface, number>> = { [Surface.Soil]: 0.7, [Surface.Rock]: 1, [Surface.Sand]: 0.12 };
/** Share of the speed of the air that they get at once, and the world units per second they hop up. */
const PUSHED = [0.18, 0.5] as const;
const HOP = [50, 190] as const;
/** What the swept place of a ground looks like: how clear it is at full force, and its radius in world units. */
const TRACES: Partial<Record<Surface, number>> = { [Surface.Soil]: 0.95, [Surface.Sand]: 0.9, [Surface.Rock]: 0.55, [Surface.Hard]: 0.5 };
const TRACE_RADIUS = 95;
/** Looks like grit under the feet, not like boulders. */
const PEBBLE = 0.75;
/** What is too heavy to fly: pebbles that jump and roll before the air, and the swept ground with its rays that stays when it has passed. */
export class Grit {
    private readonly pebble: BodyType;
    private due = 0;
    constructor(private readonly ctx: VfxContext) {
        this.pebble = new BodyType({
            sprite: ctx.kit.sprites.chip, palette: ctx.palette.row("dust"), radius: 5, weight: 0.45, bounce: 0.35, friction: 0.3, shadow: false, after: "vanish", rest: 3,
            models: [{ model: "PC_PEBBLE", size: PEBBLE }, { model: "PC_PEBBLE", size: PEBBLE * 0.6 }],
        });
    }
    /** @param dt Seconds at match speed */
    update(dt: number): void {
        this.due = Math.min(MOST_AT_ONCE, this.due + STONES * dt);
    }
    /** The air has torn dust off a place, see `Torn`. */
    readonly tear = (loose: LooseGround, x: number, z: number, flow: Readonly<Flow>, force: number, sweeps: boolean): void => {
        const { ctx: { random, bodies, weather } } = this, speed = Math.sqrt(flow.x * flow.x + flow.z * flow.z), isRoof = loose.footing.onDeck;
        if (speed < 1 || isRoof) {
            return;
        }
        const trace = TRACES[loose.surface];
        if (trace && sweeps) {
            weather.comb?.(x, z, TRACE_RADIUS, trace * Math.min(1, 0.25 + force), flow.x / speed, flow.z / speed);
        }
        if (this.due < 1 || force < HARD_TO_MOVE || bodies.count > bodies.capacity * SPARE || !random.chance((GRAVEL[loose.surface] ?? 0) * force)) {
            return;
        }
        this.due--;
        const share = random.range(...PUSHED), turn = random.spread(0.35);
        bodies.spawn(this.pebble, x + random.spread(40), loose.y + 6, z + random.spread(40), (flow.x - flow.z * turn) * share, random.range(...HOP) * (0.5 + force), (flow.z + flow.x * turn) * share, -1, loose.footing.row);
    };
}
