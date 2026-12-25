import type { VfxContext } from "../../core/VfxContext";
import type { Point } from "../../life/Facade";
import type { LocalAir } from "../LocalAir";
import type { Flyers, LooseKind } from "../loose/Flyers";
import type { LooseName } from "../loose/looseKinds";
import type { House } from "./House";
/** `galeOver` from which something comes off. */
const TEARING = 0.22;
/** Pieces per second in the strongest gale: of a house in good order, of a ruin, and next to a tornado. */
const SOUND_RATE = 0.05;
const RUINED_RATE = 1.4;
const WHIRL_RATE = 1.7;
/** Pieces that can come off a house in good order, of a ruin on top of that, and next to a tornado. */
const SOUND_PIECES = 2;
const RUINED_PIECES = 16;
const WHIRL_PIECES = 12;
/** Seconds after which a repaired roof has one loose piece more. */
const LOOSEN_SECONDS = 45;
const SHAKING = [0.4, 1.8] as const;
/** Tiles go one after the other. */
const ROW = [3, 7] as const;
const ROW_SECONDS = 0.09;
const TILE_WIDTH = 34;
/** A little of what flies away is none of the roof: boards, paper, tarpaulins. */
const BOARD_SHARE = 0.24;
const CLOTH_SHARE = 0.1;
const spot: Point = { x: 0, y: 0, z: 0 };
/** Takes sheets, tiles and boards from the roofs, most of them from damaged ones. */
export class RoofWind {
    constructor(private readonly ctx: VfxContext, private readonly air: LocalAir, private readonly flyers: Flyers,
        private readonly kinds: Readonly<Record<LooseName, LooseKind>>) { }
    update(dt: number, houses: readonly House[]): void {
        const { air, ctx: { random } } = this;
        for (const house of houses) {
            const { memory, damage } = house;
            const { x, z } = house.building.position.worldPosition;
            memory.lost = Math.max(0, memory.lost - dt / LOOSEN_SECONDS);
            const pull = air.pullAt(x, z), gale = Math.max(0, air.galeOver(x, z) - TEARING) / (1 - TEARING);
            const rate = gale * gale * (SOUND_RATE + RUINED_RATE * damage) + pull * pull * WHIRL_RATE;
            const most = SOUND_PIECES * (0.4 + house.chance) + RUINED_PIECES * damage + WHIRL_PIECES * pull;
            if (memory.lost < most && random.chance(rate * dt)) {
                this.tearOff(house);
            }
        }
    }
    /** One loose piece of a roof flies away. */
    tearOff(house: House): void {
        const { flyers, kinds, ctx: { random } } = this;
        if (flyers.load > 0.9 || !house.placeOnRoof(random, spot)) {
            return;
        }
        house.memory.lost++;
        const wait = random.range(...SHAKING);
        if (random.chance(house.shape!.metal)) {
            // Most sheets of a roof look the same.
            flyers.launch(kinds.sheet, spot, wait, random.chance(0.7) ? Math.floor(house.chance * kinds.sheet.sprite.variants) : undefined);
        }
        else if (random.chance(CLOTH_SHARE)) {
            flyers.launch(random.chance(0.5) ? kinds.cloth : kinds.paper, spot, wait);
        }
        else if (random.chance(BOARD_SHARE)) {
            flyers.launch(kinds.board, spot, wait);
        }
        else {
            const variant = Math.floor(house.chance * 7) % kinds.tile.sprite.variants;
            const alongX = random.chance(0.5);
            for (let i = 0, count = random.int(...ROW); i < count; i++) {
                spot.x += alongX ? TILE_WIDTH : 0;
                spot.z += alongX ? 0 : TILE_WIDTH;
                flyers.launch(kinds.tile, spot, wait + i * ROW_SECONDS, variant);
            }
        }
    }
}
