import type { SpriteRef } from "../../core/SpriteBank";
import { SpriteFlag } from "../../core/SpriteBatch";
import type { VfxContext } from "../../core/VfxContext";
import type { Timeline } from "../Timeline";
import type { Site } from "./groundStuff";
const SIDES = 16;
const TAU = Math.PI * 2;
/** Pale belly, a line along the side, the back in the water. */
const TONES = [0x5d6f74, 0x93a5a6, 0xc4cfca, 0xeef2ea];
/** Weaker explosions only frighten them. */
const DEADLY = 0.4;
const MOST = 3;
/** Seconds until a fish that was hit has come up, and until it goes down. */
const RISES = [1.8, 4.5] as const;
const FLOATS = [35, 75] as const;
/** Seconds after which a lake has as many fish again. */
const PEACE = 14;
/** Now and then an explosion in open water kills fish: they come up belly first and drift away. */
export class FishKill {
    private readonly sprite: SpriteRef;
    private readonly palette: number;
    private rest = 0;
    constructor(private ctx: VfxContext, private timeline: Timeline) {
        this.palette = ctx.palette.addGamePalette("combatDeadFish", (tone) => TONES[Math.min(tone, TONES.length) - 1]) ?? ctx.palette.row("snow");
        this.sprite = ctx.sprites.define("combat.deadFish", { width: 10, height: 10, variants: SIDES }, (canvas, _frame, side) => {
            const angle = (side / SIDES) * TAU, cos = Math.cos(angle), sin = Math.sin(angle);
            canvas.map((px, py) => {
                const across = px + 0.5 - canvas.width / 2, down = py + 0.5 - canvas.height / 2;
                const along = across * cos + down * sin, out = Math.abs(down * cos - across * sin);
                const body = along > -2.6 ? 1.75 * Math.sqrt(Math.max(0, 1 - ((along - 0.9) / 3.6) ** 2)) : along > -4.4 ? 0.5 + (-2.6 - along) * 0.75 : 0;
                return out > body ? 0 : along < -2.6 ? 2 : out > body * 0.62 ? 1 : out < 0.6 && along < 2.4 ? 4 : 3;
            });
        });
    }
    update(dt: number): void {
        this.rest = Math.max(0, this.rest - dt);
    }
    strike({ x, y, z }: Site, power: number): void {
        const { random, ground, water } = this.ctx;
        if (power < DEADLY || this.rest > 0 || !random.chance(Math.min(0.55, 0.2 * Math.sqrt(power)))) {
            return;
        }
        this.rest = PEACE;
        for (let i = random.int(1, Math.min(MOST, 1 + Math.round(power))); i > 0; i--) {
            const angle = random.next() * TAU, away = random.range(50, 190), side = random.int(0, SIDES - 1);
            const px = x + Math.cos(angle) * away, pz = z + Math.sin(angle) * away;
            this.timeline.after(random.range(...RISES), () => ground.isAwash(px, pz, y) && water.float({
                sprite: this.sprite, image: side, palette: this.palette, x: px, y, z: pz, vx: Math.cos(angle) * 9, vz: Math.sin(angle) * 9, turn: 0,
                flags: SpriteFlag.Ground, weight: 0.5, isDry: true, seconds: random.range(...FLOATS),
            }));
        }
    }
}
