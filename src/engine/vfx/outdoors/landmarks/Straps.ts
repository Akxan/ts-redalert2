import { SpriteFlag } from "../../core/SpriteBatch";
import type { VfxContext } from "../../core/VfxContext";
import type { Point } from "../../life/Facade";
import type { LocalAir } from "../LocalAir";
import type { OutdoorsStage } from "../OutdoorsStage";
import type { OutdoorsTypes } from "../OutdoorsTypes";
import { CLOTH_FRAMES, getClothVariant } from "../sprites/clothSprites";
import { LandmarkKind, placeOnFigure, type Landmark } from "./Landmarks";
/** Wind in which a loose end no longer hangs behind the crate, 0 to 1. */
const LIFTING = 0.06;
const BEATS = 2.4;
const spot: Point = { x: 0, y: 0, z: 0 };
/** Loose ends of the straps around crates flutter in a gale. */
export class Straps {
    private time = 0;
    constructor(private readonly ctx: VfxContext, private readonly air: LocalAir, private readonly stage: OutdoorsStage, private readonly types: OutdoorsTypes) { }
    update(dt: number, landmarks: readonly Landmark[]): void {
        const { air, stage, types: { cloth: { strap } }, ctx: { view } } = this;
        this.time += dt;
        for (const crate of landmarks) {
            const { kind, x, z, chance, figure } = crate;
            const force = Math.max(air.galeAt(x, z), air.pullAt(x, z));
            if (kind !== LandmarkKind.Crate || !figure || force < LIFTING) {
                continue;
            }
            const { outline } = figure, wind = air.at(x, z);
            const column = Math.round(outline.left + outline.width * (0.3 + 0.4 * chance));
            if (outline.has(column)) {
                const frame = Math.floor((this.time * BEATS * (0.6 + force) + chance * 7) * CLOTH_FRAMES) % CLOTH_FRAMES;
                stage.stick(strap, getClothVariant(Math.floor(chance * 20) % 2, force) * strap.frames + frame, placeOnFigure(crate, figure, column, outline.topAt(column) + 1, spot), 8,
                    { flags: view.toScreenX(wind.x, wind.z) < 0 ? SpriteFlag.FlipX : SpriteFlag.None });
            }
        }
    }
}
