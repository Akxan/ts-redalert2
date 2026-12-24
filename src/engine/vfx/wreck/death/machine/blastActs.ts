import type { GroundZero } from "../../../core/GroundZeros";
import { sweepOff, throwOut } from "../blastThrow";
import type { MachineScene } from "./MachineScene";
/** Soot on its hull, of 255, and seconds until it is that black. */
const BLACK = 235;
const CHARRING = 0.5;
/** Heavier things fly less far. */
const USUAL = 0.55;
/** What one of the strongest explosions does to a vehicle in the hole: it is thrown out over the rim. Its own explosion nobody would see. */
export function hurl(scene: MachineScene, zero: GroundZero): void {
    const { hull, ground, size, tools: { ctx: { random } } } = scene;
    burnAtOnce(scene);
    const { vx, vy, vz, wx, wy, wz } = throwOut(zero, ground, random, random.range(80, 900) / size, random.range(1, 3.4));
    hull.release(vx, vy, vz, wx, wy, wz);
    if (random.chance(0.6)) {
        scene.tossTurret({ up: random.range(500, 900), out: random.range(200, 520), turn: random.range(6, 12) });
    }
    scene.settle(random.range(16, 30));
}
/** Around the hole: rolled over by the pressure until it lies on its back or on its side. */
export function rollOver(scene: MachineScene, zero: GroundZero): void {
    const { hull, ground, size, tools: { ctx: { random } } } = scene;
    burnAtOnce(scene);
    hull.body.friction = 0.62;
    const { vx, vy, vz, wx, wy, wz } = sweepOff(zero, ground, random, 1 / (USUAL + size), random.range(150, 260), random.range(0.75, 1.25));
    hull.release(vx, vy, vz, wx, wy, wz);
    if (random.chance(0.35)) {
        scene.tossTurret({ up: random.range(260, 520), out: random.range(120, 260), turn: random.range(3, 7) });
    }
    scene.settle(random.range(18, 34));
}
function burnAtOnce(scene: MachineScene): void {
    scene.burnOut();
    scene.char(CHARRING, BLACK);
    scene.heatUp(0.3, 0.9, 0.78);
    scene.hull.burn = 6;
}
