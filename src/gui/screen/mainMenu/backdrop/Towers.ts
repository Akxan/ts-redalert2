import type { Battle } from "./Battle";
import { BLUE, SNOW, Bank } from "./Palette";
import { Grit } from "./Particles";
import { LaneId } from "./Stage";
import { paintBeamTower, paintCoilTower, type TowerArt } from "./sprites/Structures";
import type { Side } from "./sprites/Vehicles";
interface Tower {
    readonly art: TowerArt;
    readonly side: Side;
    readonly x: number;
    /** Counts down to the next shot. */
    wait: number;
    /** 0 .. 1 while the rings light up. */
    charge: number;
    /** Seconds left of the discharge. */
    strike: number;
    targetX: number;
    targetLane: LaneId;
}
const CHARGE_SECONDS = 1.5;
/** The red coil tower and the blue beam tower behind the lines. */
export class Towers {
    private readonly towers: Tower[] = [];
    constructor(private readonly battle: Battle) {
    }
    get size(): number {
        return this.towers.length;
    }
    build(side: Side, x: number, light: number): void {
        this.towers.push({
            art: side === 0 ? paintBeamTower(light) : paintCoilTower(light),
            side, x, wait: this.battle.world.random.range(1, 5), charge: 0, strike: 0, targetX: 0, targetLane: LaneId.Back,
        });
    }
    /** Lets the tower of a side fire soon. */
    hurry(side: Side): void {
        const tower = this.towers.find((candidate) => candidate.side === side);
        if (tower) {
            tower.wait = Math.min(tower.wait, 0.1);
        }
    }
    update(dt: number): void {
        const { battle } = this;
        const { random, stage } = battle.world;
        for (let n = 0; n < this.towers.length; n++) {
            const tower = this.towers[n];
            if (tower.strike > 0) {
                tower.strike -= dt;
                continue;
            }
            if (tower.charge > 0) {
                tower.charge += dt / CHARGE_SECONDS;
                if (tower.charge >= 1) {
                    this.release(tower);
                }
                continue;
            }
            tower.wait -= dt;
            if (tower.wait <= 0) {
                const lane = random.chance(0.6) ? LaneId.Front : LaneId.Back;
                const target = battle.findTarget(tower.side, lane);
                const other = target.real ? target : battle.findTarget(tower.side, lane === LaneId.Front ? LaneId.Back : LaneId.Front);
                tower.targetLane = other === target || !other.real ? lane : lane === LaneId.Front ? LaneId.Back : LaneId.Front;
                tower.targetX = Math.min(stage.width - 14, Math.max(14, (other.real ? other : target).x));
                tower.charge = 0.01;
                battle.world.tell(tower.side === 0 ? "beamCharge" : "coilCharge", LaneId.Back, tower.x);
                tower.wait = random.range(6, 12);
            }
        }
    }
    private release(tower: Tower): void {
        const { fx, world, vehicles, infantry } = this.battle;
        const lane = world.stage.lanes[tower.targetLane];
        const front = tower.targetLane === LaneId.Front;
        tower.charge = 0;
        tower.strike = 0.36;
        world.tell(tower.side === 0 ? "beamStrike" : "coilStrike", LaneId.Back, tower.x);
        const tipX = this.tipX(tower);
        const tipY = world.stage.back.ground - tower.art.bitmap.height + tower.art.tip[1];
        fx.lights.flash(LaneId.Back, tipX, tipY, 96, 1, 0.5, true);
        fx.lights.flash(tower.targetLane, tower.targetX, lane.ground - 5, front ? 80 : 52, 1, 0.6, true);
        fx.particles.burst(Grit.Arc, tower.targetLane, tower.targetX, lane.ground - 6, 18, -Math.PI / 2, 1.5, 40, front ? 150 : 90, 0.8, lane.ground);
        infantry.shock(tower.side, tower.targetLane, tower.targetX, front ? 24 : 15);
        if (tower.side === 0) {
            fx.explode(tower.targetLane, tower.targetX, lane.ground, 1.1);
            this.battle.blast(tower.side, tower.targetLane, tower.targetX, 1.1);
        }
        vehicles.blast(tower.side, tower.targetLane, tower.targetX, 1.4);
        fx.drama = Math.min(1, fx.drama + 0.7);
        world.shake = Math.min(3, world.shake + 0.6);
    }
    /** World column of the crystal or the ball on top. */
    private tipX(tower: Tower): number {
        return tower.x - tower.art.foot + tower.art.tip[0];
    }
    draw(): void {
        const { world, fx } = this.battle;
        const { frame, random, stage } = world;
        const { ground, bank } = stage.back;
        for (let n = 0; n < this.towers.length; n++) {
            const tower = this.towers[n];
            const { art } = tower;
            const left = world.toScreen(tower.x, LaneId.Back) - art.foot;
            const top = ground - art.bitmap.height + 1;
            frame.shadow(left + 1, ground + 1, art.bitmap.width - 2);
            frame.shadow(left + 4, ground + 2, art.bitmap.width - 8);
            frame.draw(art.bitmap, left, top, bank);
            const power = tower.strike > 0 ? 1 : tower.charge;
            if (power <= 0) {
                // A lamp shows that the tower is alive.
                if (Math.floor(world.time * 1.2 + tower.side * 0.5) % 2 === 0) {
                    frame.glow(left + art.tip[0], top - 1, tower.side === 0 ? BLUE + 5 : SNOW + 3, bank);
                }
                continue;
            }
            const lit = Math.floor(power * art.rings.length + 0.4);
            for (let i = 0; i < lit; i++) {
                const row = art.rings[i][0];
                const half = art.rings[i][1];
                const hot = i === lit - 1 || tower.strike > 0;
                for (let x = -half; x <= half; x++) {
                    if (hot || (x & 1) === 0) {
                        frame.glow(left + art.foot + x, top + row, hot ? SNOW + 4 : BLUE + 5, bank);
                        frame.glow(left + art.foot + x, top + row + 1, hot ? BLUE + 5 : BLUE + 4, bank);
                    }
                }
            }
            const tipX = left + art.tip[0];
            const tipY = top + art.tip[1];
            fx.lights.glow(LaneId.Back, this.tipX(tower), tipY, Math.round(18 + 44 * power), 0.25 + 0.6 * power, true);
            if (tower.side === 1) {
                this.drawBall(tipX, tipY, 5 * power + 1, bank);
                if (random.chance(0.5 * power)) {
                    fx.arc(tipX, tipY, tipX + random.range(-14, 14), tipY + random.range(4, 26), 3, bank);
                }
            }
            else {
                this.drawCrystal(tipX, tipY, power, bank);
            }
            if (tower.strike > 0) {
                this.drawStrike(tower, tipX, tipY);
            }
        }
    }
    private drawStrike(tower: Tower, tipX: number, tipY: number): void {
        const { world, fx } = this.battle;
        const lane = world.stage.lanes[tower.targetLane];
        const x = world.toScreen(tower.targetX, tower.targetLane);
        const y = lane.ground - (tower.targetLane === LaneId.Front ? 8 : 4);
        if (tower.side === 1) {
            // Restrikes: the bolt is gone for a moment between two hits.
            if (tower.strike > 0.24 || (tower.strike < 0.17 && tower.strike > 0.05)) {
                fx.arc(tipX, tipY, x, y, 7, lane.bank);
                fx.arc(tipX, tipY, x + world.random.range(-16, 16), lane.ground, 9, lane.bank);
            }
            return;
        }
        const { frame } = world;
        const steps = Math.ceil(Math.max(Math.abs(x - tipX), Math.abs(y - tipY)));
        const width = tower.strike > 0.12 ? 1 : 0;
        for (let i = 0; i <= steps; i++) {
            const px = Math.round(tipX + ((x - tipX) * i) / steps);
            const py = Math.round(tipY + ((y - tipY) * i) / steps);
            frame.glow(px, py - 1 - width, BLUE + 4, lane.bank);
            frame.glow(px, py + 1 + width, BLUE + 4, lane.bank);
            for (let w = -width; w <= width; w++) {
                frame.glow(px, py + w, w === 0 ? SNOW + 4 : BLUE + 5, lane.bank);
            }
        }
    }
    private drawBall(cx: number, cy: number, radius: number, bank: Bank): void {
        const { frame, random } = this.battle.world;
        for (let y = -Math.ceil(radius); y <= radius; y++) {
            for (let x = -Math.ceil(radius); x <= radius; x++) {
                const distance = Math.sqrt(x * x + y * y);
                if (distance <= radius && random.chance(1.2 - distance / radius)) {
                    frame.glow(cx + x, cy + y, distance < radius * 0.5 ? SNOW + 4 : BLUE + 5, bank);
                }
            }
        }
    }
    /** Light gathers in the crystal from all sides. */
    private drawCrystal(cx: number, cy: number, power: number, bank: Bank): void {
        const { frame, time } = this.battle.world;
        for (let i = 0; i < 8; i++) {
            const angle = (i / 8) * Math.PI * 2 + time * 0.7;
            const distance = ((1 - ((time * 1.8 + i * 0.37) % 1)) * 17 + 3) * (1.2 - power * 0.4);
            const x = Math.round(cx + Math.cos(angle) * distance);
            const y = Math.round(cy + Math.sin(angle) * distance);
            frame.glow(x, y, BLUE + 5, bank);
            frame.glow(Math.round(cx + Math.cos(angle) * (distance + 2)), Math.round(cy + Math.sin(angle) * (distance + 2)), BLUE + 4, bank);
        }
        const height = Math.round(9 * power);
        for (let y = -height; y <= height; y++) {
            const half = Math.round((1 - Math.abs(y) / (height + 1)) * 3 * power);
            for (let x = -half; x <= half; x++) {
                frame.glow(cx + x, cy + y, SNOW + 4, bank);
            }
        }
    }
}
