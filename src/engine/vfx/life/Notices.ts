import { PowerupType } from "@/game/type/PowerupType";
import type { LightColor } from "../core/VfxKit";
import type { ParticleType } from "../core/ParticlePool";
import type { VfxContext } from "../core/VfxContext";
import { BuildingState, type BuildingLooks } from "./BuildingLooks";
import type { ColorWaves } from "./ColorWaves";
import type { Emblems } from "./Emblems";
import type { Facade, Point } from "./Facade";
import type { GroundDust } from "./GroundDust";
import type { LifeTypes } from "./LifeTypes";
import type { LifeBuilding, LifeUnit } from "./matchTypes";
import type { Schedule } from "./Schedule";
/** World units above the ground at which signs start. */
const HEAD = { infantry: 150, vehicle: 190 };
/** A unit that heals itself does so many times per second. */
const HEAL_PAUSE = 0.7;
const HAMMER_PAUSE = 0.3;
const SELF_REPAIR_PAUSE = 1.6;
const GOLD = 0xffb42a;
const FLAG_FPS = 8;
/** Pixels per second of the colour that runs over a building. */
const CAPTURE_SPEED = 190;
const QUICK_SPEED = 420;
const point: Point = { x: 0, y: 0, z: 0 };
/** Small messages of the match: promotions, repairs, crates, money, new owners. */
export class Notices {
    private quietUntil = new WeakMap<object, number>();
    private time = 0;
    constructor(private ctx: VfxContext, private types: LifeTypes, private emblems: Emblems, private waves: ColorWaves,
        private looks: BuildingLooks, private dust: GroundDust, private schedule: Schedule) { }
    update(dt: number): void {
        this.time += dt;
    }
    /** Chevrons rise above the unit, for the elite with a star on top. */
    promote(unit: LifeUnit, isElite: boolean): void {
        const { palette, kit, particles, random, ground } = this.ctx;
        const { chevron, star } = this.types.sprites;
        const { x, y, z } = unit.position.worldPosition;
        const master = palette.row("master");
        const head = getHead(unit);
        const signs = isElite ? [chevron, chevron, star] : [chevron, chevron];
        signs.forEach((sprite, i) => this.emblems.add({
            sprite, palette: master, target: unit, x: 0, y: head + i * 48, z: 0, delay: i * 0.13, seconds: 1.8 - i * 0.05, rise: 16,
        }));
        // Units stand on a bridge or on the flat map, craters are only in the picture.
        const floor = Math.max(ground.mapY(x, z), ground.floorY(x, z, y));
        if (y - floor < 60) {
            if (unit.isInfantry()) {
                particles.spawn(this.types.ring, x, y + 3, z);
            }
            else {
                this.emblems.addWave(palette.row("gold"), x, y + 3, z);
            }
        }
        kit.flash(x, floor, z, 220, "gold", 0.5, 0.7);
        this.schedule.repeat(0, 0.07, 7, () => {
            if (unit.isSpawned) {
                const { x: px, y: py, z: pz } = unit.position.worldPosition;
                for (let i = this.ctx.amount(isElite ? 3 : 2); i > 0; i--) {
                    particles.spawn(this.types.goldSpark, px + random.spread(80), py + random.range(0, 80), pz + random.spread(80),
                        random.spread(40), random.range(160, 380), random.spread(40));
                }
            }
        });
    }
    /** Green crosses rise from a soldier that gets well again. */
    heal(unit: LifeUnit): void {
        if (!this.isQuiet(unit, HEAL_PAUSE)) {
            const { cross } = this.types.sprites;
            this.emblems.add({
                sprite: cross, image: this.ctx.random.pick([0, 1, 2]), palette: this.ctx.palette.row("master"), target: unit,
                x: 0, y: getHead(unit) * 0.6, z: 0, right: this.ctx.random.int(-9, 9), seconds: 0.95, rise: 19,
            });
        }
    }
    /** Sparks fly while someone works on a vehicle. On a repair pad they work faster. */
    repair(unit: LifeUnit, isOnPad: boolean): void {
        if (!this.isQuiet(unit, isOnPad ? HAMMER_PAUSE : SELF_REPAIR_PAUSE)) {
            const { x, y, z } = unit.position.worldPosition;
            const { random } = this.ctx;
            this.strikeSparks(x + random.spread(70), y + random.range(40, 110), z + random.spread(70), 1);
        }
    }
    /** One stroke of the repair crew, every time at another place of the wall. */
    hammer(building: LifeBuilding): void {
        if (!this.isQuiet(building, HAMMER_PAUSE)) {
            this.strikeWall(building);
        }
    }
    /** An engineer repairs everything at once. */
    overhaul(building: LifeBuilding): void {
        this.schedule.repeat(0, 0.09, 9, () => {
            if (building.isSpawned) {
                this.strikeWall(building);
            }
        });
    }
    /** The sum rises above a place. Nothing is shown if nothing came in. */
    showMoney(amount: number, x: number, y: number, z: number): void {
        if (Math.round(amount) > 0) {
            this.emblems.addMoney(amount, x, y, z);
        }
    }
    showMoneyAt(amount: number, x: number, z: number): void {
        this.showMoney(amount, x, this.ctx.ground.groundY(x, z) + 130, z);
    }
    showMoneyAbove(amount: number, building: LifeBuilding): void {
        this.placeOnTop(building);
        this.showMoney(amount, point.x, point.y + 90, point.z);
    }
    /** The colour of the new owner climbs over the building and his flag goes up on the roof. */
    capture(building: LifeBuilding, color: number): void {
        const palette = this.ctx.palette.teamRow(color);
        const facade = this.getFacade(building);
        this.waves.start(facade, palette, CAPTURE_SPEED, false);
        const { outline } = facade;
        const roof = outline.findRoof();
        facade.place(roof.x, roof.y, point);
        this.emblems.add({
            sprite: this.types.sprites.flag, palette, ...point, delay: (outline.lowest() - roof.y) / CAPTURE_SPEED,
            seconds: 3.2, fps: FLAG_FPS, nearer: 30,
        });
    }
    /** A quick line of light, as if somebody read the building like a page. */
    infiltrate(building: LifeBuilding, color: number): void {
        const facade = this.getFacade(building);
        const palette = this.ctx.palette.teamRow(color);
        this.waves.start(facade, palette, QUICK_SPEED, true);
        this.schedule.after(0.45, () => this.waves.start(facade, palette, QUICK_SPEED, true));
    }
    markPrimary(building: LifeBuilding): void {
        const { palette } = this.ctx;
        this.waves.start(this.getFacade(building), palette.teamRow(GOLD), QUICK_SPEED, true);
        this.placeOnTop(building);
        this.emblems.add({
            sprite: this.types.sprites.star, palette: palette.row("master"), x: point.x, y: point.y + 60, z: point.z, seconds: 1.6, rise: 8,
        });
    }
    /** A flag in the colour of the player is rammed into the ground at the rally point. */
    plantFlag(x: number, z: number, color: number): void {
        const { palette, particles, ground, random } = this.ctx;
        const y = ground.groundY(x, z);
        const flag = this.types.sprites.flag;
        const row = palette.teamRow(color);
        [120, 70, 25].forEach((height, i) => this.emblems.add({ sprite: flag, palette: row, x, y: y + height, z, delay: i * 0.05, seconds: 0.05, nearer: 16 }));
        this.emblems.add({ sprite: flag, palette: row, x, y, z, delay: 0.15, seconds: 2.4, fps: FLAG_FPS, nearer: 16 });
        this.schedule.after(0.15, () => {
            particles.spawn(this.types.ring, x, y + 3, z);
            for (let i = this.ctx.amount(5); i > 0; i--) {
                this.dust.puff(x, z, random.spread(150), random.range(5, 40), random.spread(150));
            }
        });
    }
    /** The lid flies off, and what was in it shows for a moment. */
    openCrate(type: PowerupType, x: number, z: number): void {
        const { kit, random, bodies, palette, ground } = this.ctx;
        const { types } = this;
        const y = ground.groundY(x, z);
        for (let i = this.ctx.amount(5); i > 0; i--) {
            bodies.spawn(types.plank, x, y + 40, z, random.spread(150), random.range(150, 300), random.spread(150));
        }
        for (let i = this.ctx.amount(6); i > 0; i--) {
            this.dust.puff(x, z, random.spread(170), random.range(20, 80), random.spread(170));
        }
        const spray = (what: ParticleType, count: number, speed: number, rise: number, row = -1) =>
            kit.burst(what, this.ctx.amount(count), x, y + 40, z, speed, rise, 1, row);
        const shine = (color: LightColor) => kit.flash(x, y, z, 300, color, 0.5, 0.8);
        switch (type) {
            case PowerupType.Money:
                spray(types.coin, 14, 230, 620);
                shine("gold");
                break;
            case PowerupType.HealBase:
                for (let i = 0; i < 5; i++) {
                    this.emblems.add({
                        sprite: types.sprites.cross, image: i % 3, palette: palette.row("master"), x, y: y + 60, z, delay: random.range(0, 0.3),
                        seconds: 1.1, rise: random.int(16, 34), right: (i - 2) * 11 + random.int(-3, 3),
                    });
                }
                shine("toxic");
                break;
            case PowerupType.Veteran:
                spray(types.goldSpark, 16, 200, 520);
                shine("gold");
                break;
            case PowerupType.Firepower:
                spray(kit.spark, 18, 330, 520);
                shine("fire");
                break;
            case PowerupType.Armor:
            case PowerupType.Invulnerability:
                spray(types.glint, 9, 220, 260, palette.row("metal"));
                spray(kit.spark, 8, 260, 420);
                shine("steam");
                break;
            case PowerupType.Tiberium:
                spray(types.glint, 9, 220, 260);
                spray(kit.chip, 8, 220, 480, palette.row("gold"));
                shine("gold");
                break;
            case PowerupType.Reveal:
            case PowerupType.Speed:
            case PowerupType.Cloak:
                this.emblems.addWave(palette.row("electric"), x, y + 3, z);
                spray(types.glint, 9, 260, 300, palette.row("electric"));
                shine("electric");
                break;
            case PowerupType.Darkness:
            case PowerupType.Gas:
                spray(kit.blackSmoke, 7, 130, 120);
                break;
        }
    }
    private strikeWall(building: LifeBuilding): void {
        const { random } = this.ctx;
        const facade = this.getFacade(building);
        const { outline } = facade;
        const column = random.int(outline.left + 3, outline.right - 3);
        if (outline.has(column)) {
            const top = outline.topAt(column) + 5;
            facade.place(column, random.range(top, Math.max(top, outline.bottomAt(column) - 8)), point);
            this.strikeSparks(point.x, point.y, point.z, 1.4);
        }
    }
    private strikeSparks(x: number, y: number, z: number, strength: number): void {
        const { kit, particles, random, ground, signals } = this.ctx;
        kit.burst(this.types.weldSpark, this.ctx.amount(5 * strength), x, y, z, 150 * strength, 230 * strength);
        particles.spawn(this.types.glint, x, y, z, 0, 0, 0, 1, this.ctx.palette.row("fire"), 0.5);
        if (random.chance(0.3)) {
            particles.spawn(kit.wisp, x, y, z, 0, 40, 0);
        }
        signals.clatter.emit({ x, y, z, speed: 150, material: "metal", surface: ground.surfaceAt(x, z) });
    }
    private isQuiet(target: object, seconds: number): boolean {
        if ((this.quietUntil.get(target) ?? 0) > this.time) {
            return true;
        }
        this.quietUntil.set(target, this.time + seconds);
        return false;
    }
    private placeOnTop(building: LifeBuilding): void {
        const facade = this.getFacade(building);
        const { x, y } = facade.outline.highest();
        facade.place(x, y, point);
    }
    private getFacade(building: LifeBuilding): Facade {
        return this.looks.getFacade(building, BuildingState.Intact);
    }
}
function getHead(unit: LifeUnit): number {
    return unit.isInfantry() ? HEAD.infantry : HEAD.vehicle;
}
