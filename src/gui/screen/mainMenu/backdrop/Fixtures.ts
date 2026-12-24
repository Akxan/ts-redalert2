import type { Effects } from "./Effects";
import { Grit } from "./Particles";
import { BEACON_COLORS, WINDOW_COLORS, type Fixture, type Scenery } from "./Skyline";
import type { SceneSurvey } from "./SceneSurvey";
import { LaneId } from "./Stage";
import { AMBER, BLUE, RED, STEEL, type Bank } from "./Palette";
import { PuffKind } from "./sprites/PuffArt";
import type { World } from "./World";
/** Dark, middle and light tone of the two armies, and the badge. */
const FLAGS = [
    { dark: BLUE + 1, middle: BLUE + 2, light: BLUE + 3, badge: BLUE + 5 },
    { dark: RED + 1, middle: RED + 2, light: RED + 3, badge: AMBER + 4 },
] as const;
/** How big the fire in a window is next to a burning tank. */
const WINDOW_FIRE = 0.35;
const POLE = 17;
const CLOTH = 15;
/** Rows that are left of the cloth at its ragged end. */
const TORN = [9, 9, 8, 9, 6, 7, 3] as const;
/** The small life of the scenery: beacons, lit windows, flags, fires in the ruins, chimneys, street lamps. */
export class Fixtures {
    constructor(private readonly world: World, private readonly fx: Effects, private readonly layers: readonly { readonly scenery: Scenery; readonly lane: LaneId }[]) {
    }
    update(dt: number): void {
        const { random, detail } = this.world;
        for (let n = 0; n < this.layers.length; n++) {
            const { lane, scenery: { fixtures } } = this.layers[n];
            for (let i = 0; i < fixtures.length; i++) {
                const item = fixtures[i];
                if (item.kind === "smoke" && random.next() < 1.5 * dt * (0.4 + detail * 0.6)) {
                    const big = lane === LaneId.Ruins;
                    this.fx.puffs.add(PuffKind.Soot, lane, item.x + random.range(-1, 1), item.y, 0, -random.range(7, 13), 1, big ? random.range(4, 6.5) : random.range(3, 5), random.range(2.6, 4.6));
                    if (big && random.chance(0.2)) {
                        this.fx.particles.add(Grit.Ember, lane, item.x, item.y, 0, -8, 2.4, item.y);
                    }
                }
                else if (item.kind === "steam" && random.next() < 1.4 * dt * (0.4 + detail * 0.6)) {
                    this.fx.puffs.add(PuffKind.Steam, lane, item.x + random.range(-3, 3), item.y, 0, -random.range(4, 8), 3, random.range(6, 10), random.range(3.5, 6));
                }
            }
        }
    }
    survey(out: SceneSurvey): void {
        for (let n = 0; n < this.layers.length; n++) {
            const { lane, scenery: { fixtures } } = this.layers[n];
            for (let i = 0; i < fixtures.length; i++) {
                if (fixtures[i].kind === "fire") {
                    out.addFire(lane, this.world.toSide(fixtures[i].x, lane), WINDOW_FIRE);
                }
            }
        }
    }
    draw(lane: LaneId, dt: number): void {
        for (let n = 0; n < this.layers.length; n++) {
            const layer = this.layers[n];
            if (layer.lane !== lane) {
                continue;
            }
            const { fixtures } = layer.scenery;
            for (let i = 0; i < fixtures.length; i++) {
                this.drawItem(fixtures[i], lane, dt, i);
            }
        }
    }
    private drawItem(item: Fixture, lane: LaneId, dt: number, index: number): void {
        const { world, fx } = this;
        const { frame, time, darkness, stage } = world;
        const bank = stage.lanes[lane].bank;
        const x = world.toScreen(item.x, lane);
        switch (item.kind) {
            case "beacon": {
                const on = (time * 0.8 + item.phase) % 1 < 0.55;
                frame.glow(x, item.y, BEACON_COLORS[on ? 0 : 1], bank);
                if (on && darkness > 0.3) {
                    fx.lights.glow(lane, item.x, item.y, 9, 0.5 * darkness);
                }
                break;
            }
            case "window":
                if (darkness > 0.3 && (time * 0.03 + item.phase) % 1 < 0.72) {
                    const color = WINDOW_COLORS[index % WINDOW_COLORS.length];
                    for (let i = 0; i < item.size; i++) {
                        frame.glow(x + i, item.y, color, bank);
                        frame.glow(x + i, item.y + 1, color, bank);
                    }
                }
                break;
            case "fire":
                fx.burn(lane, item.x, item.y, 0, dt, index);
                break;
            case "lamp": {
                const broken = (time * 0.21 + item.phase) % 1 > 0.86 && Math.floor(time * 15) % 3 !== 0;
                if (darkness > 0.3 && !broken) {
                    frame.glow(x, item.y, AMBER + 5, bank);
                    frame.glow(x + 1, item.y, AMBER + 4, bank);
                    fx.lights.glow(lane, item.x, item.y + 8, 30, 0.5 * darkness);
                }
                break;
            }
            case "flag":
                this.drawFlag(item, x, bank);
                break;
            default:
        }
    }
    private drawFlag(item: Fixture, x: number, bank: Bank): void {
        const { frame, time, wind } = this.world;
        const { dark, middle, light, badge } = FLAGS[item.size === 0 ? 0 : 1];
        const side = wind < 0 ? -1 : 1;
        const force = Math.min(1, Math.abs(wind) / 26);
        for (let row = 0; row < POLE; row++) {
            frame.plot(x, item.y - row, STEEL + (row > POLE - 3 ? 3 : 1), bank);
        }
        for (let i = 1; i <= CLOTH; i++) {
            const turn = time * (5 + force * 7) - i * 0.7 + item.phase * 6;
            // A weak wind lets the cloth hang.
            const drop = Math.round(Math.sin(turn) * (0.3 + i * 0.09) + (1 - force) * i * 0.4);
            const rows = TORN[Math.max(0, i - CLOTH + TORN.length - 1)];
            const fold = Math.cos(turn);
            const color = fold > 0.45 ? light : fold < -0.35 ? dark : middle;
            for (let row = 0; row < rows; row++) {
                const marked = i > 4 && i < 9 && row > 1 && row < 6 && (row === 3 || row === 4 || i === 6 || i === 7);
                frame.plot(x + i * side, item.y - POLE + 1 + row + drop, marked ? badge : color, bank);
            }
        }
    }
}
