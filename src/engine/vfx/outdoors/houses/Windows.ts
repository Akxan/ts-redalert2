import { NEUTRAL_TINT } from "../../core/LightGrid";
import type { VfxContext } from "../../core/VfxContext";
import { SpriteFlag } from "../../core/SpriteBatch";
import type { Point } from "../../life/Facade";
import { WeatherKind } from "../../WeatherInfo";
import type { LocalAir } from "../LocalAir";
import type { OutdoorsStage } from "../OutdoorsStage";
import type { OutdoorsTypes } from "../OutdoorsTypes";
import { WING_FRAMES } from "../sprites/houseSprites";
import type { House } from "./House";
import type { Window } from "./HouseShape";
/** Windows that break per second and house in the heaviest hail, and next to a tornado. */
const HAIL_RATE = 0.02;
const WHIRL_RATE = 1.5;
/** Distance to the tornado, as `pullAt`, from which the panes give way. */
const BURSTING = 0.3;
/** Broken windows of one house in hail. */
const HAIL_MOST = 2;
/** Shutters belong to houses of a few floors. Pixels from the ground to the roof, and the ice that holds them. */
const LOW_HOUSE = 82;
const STUCK = 0.3;
/** Swings per second of a loose shutter in a gale. */
const SWINGS = 9;
const BANG_PAUSE = 0.3;
/** Beats of a glow behind a pane per second, slow enough to look like a fire in an oven. */
const FLICKER = 1.7;
const ON_WALL = 3;
interface Wing {
    readonly window: Window;
    readonly variant: number;
    swing: number;
    isShut: boolean;
}
const spot: Point = { x: 0, y: 0, z: 0 };
/** Panes break, loose shutters bang, and warm light falls out in cold clear nights. */
export class Windows {
    private readonly wings = new WeakMap<object, readonly Wing[]>();
    private time = 0;
    private quiet = 0;
    private readonly gold: number;
    constructor(private readonly ctx: VfxContext, private readonly air: LocalAir, private readonly stage: OutdoorsStage, private readonly types: OutdoorsTypes) {
        this.gold = ctx.palette.row("gold");
    }
    update(dt: number, houses: readonly House[]): void {
        const { air, ctx: { random, weather } } = this;
        this.time += dt;
        this.quiet -= dt;
        const glow = weather.kind === WeatherKind.Aurora ? weather.intensity : 0;
        for (const house of houses) {
            const { windows = [] } = house.shape ?? {};
            if (!windows.length) {
                continue;
            }
            const { x, z } = house.building.position.worldPosition;
            const pull = air.pullAt(x, z);
            const { size } = house.memory.broken;
            if (pull > BURSTING ? random.chance(WHIRL_RATE * pull * dt) : size < HAIL_MOST && random.chance(HAIL_RATE * weather.hail * dt)) {
                this.smash(house);
            }
            this.swing(house, Math.max(pull, air.galeAt(x, z)), dt);
            for (const { x: column, y: row } of house.memory.broken) {
                this.stage.stick(this.types.house.pane, (column + row) % this.types.house.pane.variants, house.facade.place(column, row, spot), ON_WALL);
            }
            if (glow > 0) {
                this.shine(house, glow);
            }
        }
    }
    /** One pane falls out. */
    smash(house: House): void {
        const { ctx: { random, kit, signals, ground, amount }, types } = this;
        const { windows = [] } = house.shape ?? {}, { broken } = house.memory;
        const window = windows.length ? random.pick(windows) : undefined;
        if (!window || broken.has(window)) {
            return;
        }
        broken.add(window);
        const { x, y, z } = house.facade.place(window.x, window.y, spot);
        kit.burst(types.glass, amount(9), x, y, z, 210, 160);
        signals.clatter.emit({ x, y, z, speed: 420, material: "glass", surface: ground.surfaceAt(x, z) });
    }
    private swing(house: House, force: number, dt: number): void {
        const { ctx: { signals, ground }, stage, types: { house: { wing: sprite } } } = this;
        for (const wing of this.getWings(house)) {
            const { x, y, z } = house.facade.place(wing.window.x, wing.window.y, spot);
            wing.swing += dt * force * SWINGS;
            const closed = force > 0.03 ? Math.sin(wing.swing) * Math.cos(wing.swing * 0.37 + wing.variant) : 0;
            const isShut = closed > 0.72;
            if (isShut && !wing.isShut && this.quiet <= 0) {
                this.quiet = BANG_PAUSE;
                signals.clatter.emit({ x, y, z, speed: 160 + 260 * force, material: "wood", surface: ground.surfaceAt(x, z) });
            }
            wing.isShut = isShut;
            const frame = isShut ? WING_FRAMES - 1 : Math.max(0, Math.min(WING_FRAMES - 2, Math.floor(closed * 4)));
            stage.stick(sprite, wing.variant * sprite.frames + frame, spot, ON_WALL + 1, { flags: house.facade.isLeft(wing.window.x) ? SpriteFlag.None : SpriteFlag.FlipX });
        }
    }
    /** Every third house has one or two shutters that nobody fastened. */
    private getWings({ shape, chance, building, facade, corner }: House): readonly Wing[] {
        if (!shape || !building.rules.canBeOccupied || this.ctx.weather.ice > STUCK || facade.getRise(corner, facade.outline.topAt(corner)) > LOW_HOUSE) {
            return [];
        }
        let wings = this.wings.get(building);
        if (!wings || wings.some(({ window }) => !shape.windows.includes(window))) {
            const count = Math.max(0, Math.round(chance * 6 - 3.6));
            wings = shape.windows.slice(0, count).map((window, i) => ({ window, variant: Math.floor(chance * 50 + i) % 2, swing: chance * 9 + i * 2, isShut: false }));
            this.wings.set(building, wings);
        }
        return wings;
    }
    private shine({ shape, facade, memory, chance }: House, strength: number): void {
        const { stage: { glow }, ctx: { kit, models }, gold, time } = this;
        // The windows of a model are not where the picture has them, and they shine themselves.
        if (models.isShown) {
            return;
        }
        shape!.windows.forEach((window, i) => {
            if (window.isLit && !memory.broken.has(window)) {
                const { x, y, z } = facade.place(window.x, window.y, spot);
                const beat = 0.8 + 0.2 * Math.sin(time * FLICKER + i * 2.1 + chance * 20) * Math.sin(time * FLICKER * 0.61 + i);
                glow.add(kit.sprites.glow[0], 0, gold, x, y, z, 1, 0, 0.34 * strength * beat, NEUTRAL_TINT, 6);
            }
        });
    }
}
