import type { VfxContext } from "../../core/VfxContext";
import { NEUTRAL_TINT } from "../../core/LightGrid";
import { RAMPS } from "../../core/VfxPalette";
import type { LifeStage } from "../../life/LifeStage";
import type { LifePlayer } from "../../life/matchTypes";
import type { Bases, Post } from "./Bases";
import type { Tremor } from "./Tremor";
/** The lamps go on for this time after the last hit. */
const SECONDS = 11;
/** Per cent of its strength that a building has to lose for a full alarm, and the seconds in which that is forgotten. */
const FULL_DAMAGE = 45;
const CALM_SECONDS = 14;
const LOOK_SECONDS = 0.5;
/** Lamps on the screen, and how far from the attacked place, in world units. */
const MAX_LAMPS = 5;
const REACH = 3600;
/** Turns per second of the mirror in a lamp, in a small and in a full alarm. */
const TURNS: readonly [number, number] = [0.55, 1.15];
/** World units from the wall to the middle of the light on the ground. */
const THROW = 230;
interface Attack {
    x: number;
    z: number;
    until: number;
    /** 0 to 1, how bad it is. */
    level: number;
}
/** Red lamps turn on the roofs of a base as long as somebody shoots at its buildings: on one roof after a few shots, on all around in a real attack. */
export class Alarm {
    private attacks = new Map<LifePlayer, Attack>();
    private lamps: Post[] = [];
    private time = 0;
    private clock = LOOK_SECONDS;
    private angle = 0;
    private level = 0;
    private color: number;
    constructor(private ctx: VfxContext, private stage: LifeStage, private bases: Bases, private tremor: Tremor) {
        this.color = ctx.palette.addRamp("war.alarm", RAMPS.red) ?? ctx.palette.row("blood");
    }
    get count(): number {
        return this.lamps.length;
    }
    /**
     * A building of this player was hit.
     * @param damage Per cent of its strength
     */
    raise(owner: LifePlayer, x: number, z: number, damage: number): void {
        const level = Math.min(1, (this.attacks.get(owner)?.level ?? 0) + damage / FULL_DAMAGE);
        this.attacks.set(owner, { x, z, until: this.time + SECONDS, level });
    }
    update(dt: number): void {
        this.time += dt;
        this.clock += dt;
        this.angle += dt * (TURNS[0] + (TURNS[1] - TURNS[0]) * this.level);
        if (this.clock >= LOOK_SECONDS) {
            this.look(this.clock);
            this.clock = 0;
        }
        for (const lamp of this.lamps) {
            if (lamp.building.isSpawned) {
                this.draw(lamp);
            }
        }
    }
    private look(seconds: number): void {
        this.lamps.length = this.level = 0;
        for (const [owner, attack] of this.attacks) {
            const { x, z, until, level } = attack;
            if (until < this.time) {
                this.attacks.delete(owner);
                continue;
            }
            attack.level = Math.max(0, level - seconds / CALM_SECONDS);
            this.level = Math.max(this.level, level);
            const count = Math.min(MAX_LAMPS - this.lamps.length, Math.ceil(level * MAX_LAMPS));
            const away = ({ facade: { site } }: Post) => Math.hypot(site.x - x, site.z - z);
            this.lamps.push(...this.bases.find((building) => building.owner === owner && !building.rules.isBaseDefense)
                .filter((post) => away(post) < REACH).sort((a, b) => away(a) - away(b)).slice(0, count));
        }
    }
    private draw({ building, facade: { site }, top, phase }: Post): void {
        const { stage, ctx, color } = this;
        const { glow, pool } = ctx.kit.sprites;
        const angle = (this.angle + phase) * Math.PI * 2;
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        // Two beams, one to each side. The lamp is brightest when one of them points at the viewer.
        const facing = Math.abs(cos + sin) * Math.SQRT1_2;
        const lamp = this.tremor.getLamp(building);
        const y = top.y + 14;
        stage.glow.add(glow[0], 0, color, top.x, y, top.z, 1, 0, (0.35 + 0.65 * facing * facing) * lamp, NEUTRAL_TINT, 40);
        if (facing > 0.86) {
            stage.glow.add(glow[1], 0, color, top.x, y, top.z, 1, 0, 0.5 * lamp, NEUTRAL_TINT, 40);
        }
        for (const side of [-1, 1]) {
            const x = site.x + side * cos * ((site.tilesX * 256) / 2 + THROW);
            const z = site.z + side * sin * ((site.tilesY * 256) / 2 + THROW);
            stage.lights.add(pool[1], 0, color, x, site.y, z, 1, 0, 0.75 * lamp, NEUTRAL_TINT, 0);
        }
    }
}
