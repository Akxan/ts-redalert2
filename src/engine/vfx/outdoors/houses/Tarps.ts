import type { VfxContext } from "../../core/VfxContext";
import type { Point } from "../../life/Facade";
import type { LocalAir } from "../LocalAir";
import type { Flyers, LooseKind } from "../loose/Flyers";
import type { OutdoorsStage } from "../OutdoorsStage";
import type { OutdoorsTypes } from "../OutdoorsTypes";
import { CLOTH_FRAMES, getClothVariant } from "../sprites/clothSprites";
import type { House } from "./House";
import type { HouseShape, Spot } from "./HouseShape";
/** Damage from which on somebody covers the holes, and the share of houses where that happens. */
const LEAKING = 0.3;
const COVERED_SHARE = 0.65;
/** Times per second that the strongest gale tears one off, and the seconds until it is replaced. */
const TEARING = 0.05;
const REPLACED_SECONDS = 70;
/** Beats per second in still air, and how many more in a gale. */
const BEATS = 0.25;
const BEATS_IN_WIND = 2.6;
/** Room that it needs around it on the roof, in pixels. */
const REACH = 11;
const spot: Point = { x: 0, y: 0, z: 0 };
/** Tarpaulins over the holes in the roofs of houses where people live. They billow in the wind, and a gale takes them. */
export class Tarps {
    private readonly spots = new WeakMap<HouseShape, Spot | undefined>();
    private time = 0;
    constructor(private readonly ctx: VfxContext, private readonly air: LocalAir, private readonly stage: OutdoorsStage, private readonly types: OutdoorsTypes,
        private readonly flyers: Flyers, private readonly kind: LooseKind) { }
    update(dt: number, houses: readonly House[]): void {
        const { air, stage, types: { cloth: { tarp } }, ctx: { random } } = this;
        this.time += dt;
        for (const house of houses) {
            const { building: { rules, position: { worldPosition: { x, z } } }, memory, chance, damage, shape, facade } = house;
            memory.uncovered = Math.max(0, memory.uncovered - dt);
            if (!shape || !rules.canBeOccupied || damage < LEAKING || chance > COVERED_SHARE || memory.uncovered) {
                continue;
            }
            const place = this.getSpot(shape);
            if (!place) {
                continue;
            }
            const gale = Math.max(air.galeAt(x, z), air.pullAt(x, z)), color = Math.floor(chance * 30) % 3;
            facade.place(place.x, place.y, spot);
            if (random.chance(TEARING * gale * gale * gale * dt)) {
                memory.uncovered = REPLACED_SECONDS;
                this.flyers.launch(this.kind, spot, 0, color);
                continue;
            }
            const frame = Math.floor((this.time * (BEATS + BEATS_IN_WIND * gale) + chance * 9) * CLOTH_FRAMES) % CLOTH_FRAMES;
            stage.stick(tarp, getClothVariant(color, gale) * tarp.frames + frame, spot, 9);
        }
    }
    /** The place with the most roof around it. */
    private getSpot(shape: HouseShape): Spot | undefined {
        if (!this.spots.has(shape)) {
            const isNear = (a: Spot, b: Spot) => Math.abs(a.x - b.x) / 2 + Math.abs(a.y - b.y) <= REACH;
            const counts = shape.roof.map((place) => ({ place, room: shape.roof.filter((other) => isNear(place, other)).length }));
            const best = counts.reduce<(typeof counts)[number] | undefined>((most, one) => !most || one.room > most.room ? one : most, undefined);
            this.spots.set(shape, best?.place);
        }
        return this.spots.get(shape);
    }
}
