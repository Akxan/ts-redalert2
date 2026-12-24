import type { VfxContext } from "../core/VfxContext";
import { SpriteFlag } from "../core/SpriteBatch";
import type { Point } from "../life/Facade";
import { getBuildingRole } from "../life/buildingRoles";
import type { House } from "./houses/House";
import type { OutdoorsStage } from "./OutdoorsStage";
import type { OutdoorsTypes } from "./OutdoorsTypes";
import { DRIFT_SIZES, DRIFT_VARIANTS } from "./sprites/snowSprites";
import { LandmarkKind, type Landmark } from "./landmarks/Landmarks";
/** Seconds of the heaviest snowfall in a gale until the drifts are as high as they get. */
const PILING_SECONDS = 75;
/** Share of that in calm air. */
const CALM = 0.22;
/** Snow on the ground from which the wind can pile it up, and how high the drifts are at most for the snow there is. */
const FIRST_SNOW = 0.2;
const PER_SNOW = 1.35;
/** Seconds in which the drifts follow the wind to the other side of a wall. */
const TURNING_SECONDS = 50;
/** Pixels along a wall that one drift covers. */
const LENGTH = 31;
const EDGE = 9;
/** A wall has to stand against the wind at least so much. */
const FACING = 0.2;
const SMALLEST = 0.12;
/** Pixels towards the viewer: a trunk would stand in front of the snow around it, and the ground would cover its rim. */
const IN_FRONT = 15;
const PIXEL = 256 / 30;
const spot: Point = { x: 0, y: 0, z: 0 };
/** Snow that the wind piles up at walls, trees, poles and fences, on the side it comes from. */
export class Drifts {
    /** 0 to 1, how much the wind has piled up. */
    pile = 0;
    private dirX = 0;
    private dirZ = 0;
    constructor(private readonly ctx: VfxContext, private readonly stage: OutdoorsStage, private readonly types: OutdoorsTypes) { }
    update(dt: number, houses: readonly House[], landmarks: readonly Landmark[]): void {
        const { snow, snowfall, gale } = this.ctx.weather;
        const { wind } = this.ctx;
        this.pile = Math.min(this.pile + ((CALM + gale) * snowfall * dt) / PILING_SECONDS, Math.max(0, snow - FIRST_SNOW) * PER_SNOW, 1);
        const speed = Math.hypot(wind.x, wind.z) || 1, turn = Math.min(1, dt / (this.pile > SMALLEST ? TURNING_SECONDS : 1));
        this.dirX += (wind.x / speed - this.dirX) * turn;
        this.dirZ += (wind.z / speed - this.dirZ) * turn;
        if (this.pile > SMALLEST) {
            houses.forEach((house) => this.lean(house));
            landmarks.forEach((landmark) => this.bank(landmark));
        }
    }
    /** Along the two walls that the player sees. */
    private lean(house: House): void {
        const { corner, facade: { outline } } = house;
        if (-this.dirZ > FACING) {
            this.pileUp(house, outline.left + EDGE, corner - EDGE / 2, -this.dirZ, true);
        }
        if (-this.dirX > FACING && !getBuildingRole(house.building.rules).hasGate) {
            this.pileUp(house, corner + EDGE / 2, outline.right - EDGE, -this.dirX, false);
        }
    }
    private pileUp(house: House, from: number, to: number, facing: number, isLeft: boolean): void {
        const { stage, types: { snow: { drift } }, ctx: { palette } } = this;
        const row = palette.row("snow");
        const count = Math.max(1, Math.round((to - from) / LENGTH));
        for (let i = 0; i < count; i++) {
            const wave = 0.5 + 0.5 * Math.sin(i * 2.3 + house.chance * 60 + (isLeft ? 0 : 3));
            const size = this.pile * Math.min(1, facing * 1.7) * (0.35 + 0.75 * wave);
            if (size < SMALLEST) {
                continue;
            }
            house.facade.placeAtFoot(Math.round(from + ((i + 0.5) / count) * (to - from)), spot);
            const variant = (isLeft ? 0 : DRIFT_VARIANTS) + ((i + Math.floor(house.chance * 20)) % DRIFT_VARIANTS);
            stage.stick(drift, variant * DRIFT_SIZES + Math.min(DRIFT_SIZES - 1, Math.floor(size * DRIFT_SIZES)), spot, IN_FRONT, { row });
        }
    }
    private bank({ kind, x, y, z, chance, figure }: Landmark): void {
        const { stage, types: { snow: { mound } }, ctx: { palette, view } } = this;
        const isThin = kind === LandmarkKind.Pole || kind === LandmarkKind.Mast || kind === LandmarkKind.Lamp;
        const size = this.pile * (isThin ? 0.4 : 0.5 + 0.5 * chance);
        if (size < SMALLEST) {
            return;
        }
        // The branches of conifers reach down to the ground in front of the trunk, and crates are wide.
        const low = figure?.outline.has(figure.centerX) ? Math.max(0, figure.outline.bottomAt(figure.centerX) - figure.centerY - 1) * PIXEL : 0;
        spot.x = x + low;
        spot.y = y;
        spot.z = z + low;
        const image = Math.floor(chance * 40) % DRIFT_VARIANTS * DRIFT_SIZES + Math.min(DRIFT_SIZES - 1, Math.floor(size * DRIFT_SIZES));
        stage.stick(mound, image, spot, IN_FRONT, { row: palette.row("snow"), flags: view.toScreenX(this.dirX, this.dirZ) < 0 ? SpriteFlag.FlipX : SpriteFlag.None });
    }
}
