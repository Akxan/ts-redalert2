import { Vector3 } from "three";
import { RepairStatus } from "@/game/gameobject/trait/UnitRepairTrait";
import type { ModelPlaces } from "../core/ModelPlaces";
import { getWorldPlace } from "../core/drawnPlace";
import type { VfxContext, VfxWorld } from "../core/VfxContext";
import { energyHum } from "../energy/energyHum";
import type { Point } from "../energy/ScreenLine";
import type { Stage } from "../energy/Stage";
import { hash } from "./arcs";
import type { BeamAct, Beams } from "./Beams";
const ARC = 0xaad2ff;
const HOT = 0xffa24a;
/** Seconds that a torch burns, and until it has found its next place. */
const BURNS = [0.35, 1.3] as const;
const RESTS = [0.15, 0.7] as const;
/** Seconds that a seam glows on. */
const GLOWS = 1.1;
/** An arc of a torch in this frame: too bright to look at, and never the same. @param power 0..1 */
export function strokeTorch(beams: Beams, { x, y, z }: Point, power: number, salt: number): void {
    const { strokes, beat, detail } = beams, flicker = 0.55 + 0.45 * hash(beat * 3 + salt), force = power * flicker;
    if (!strokes) {
        return;
    }
    strokes.add(x, y, z, x, y, z, 4.5 * force, 64 + 30 * flicker, ARC, 1.05 * force, undefined, 0, 30);
    for (let i = 0; i < Math.ceil(4 * detail); i++) {
        // A star, as a lens or an eye makes it.
        const angle = i / 4 * Math.PI + 0.4 + salt, size = (20 + 34 * hash(beat + i, salt)) * force, dx = Math.cos(angle) * size * Math.SQRT1_2, dy = Math.sin(angle) * size;
        strokes.add(x - dx, y - dy, z + dx, x + dx, y + dy, z - dx, 0.8, 9, 0xeaf4ff, 0.7 * force, undefined, 0, 30);
    }
    beams.lamp(x, y + 20, z, 420, ARC, 1.05 * force);
}
/** Somebody welds for a moment. */
export class Torch implements BeamAct {
    private age = 0;
    constructor(private readonly place: Point, private readonly seconds: number, private readonly seed: number) { }
    play(beams: Beams, dt: number): boolean {
        this.age += dt;
        const { place, seconds, seed, age } = this, { x, y, z } = place, cool = Math.max(0, 1 - (age - seconds) / GLOWS);
        if (age < seconds) {
            strokeTorch(beams, place, 1, seed);
            energyHum.add("weldArc", x, y, z, 0.8);
        }
        beams.strokes?.add(x, y, z, x, y, z, 0, 26, HOT, 0.6 * cool * cool, undefined, 0, 30);
        return cool > 0;
    }
}
/** One arm of a depot. */
interface Arm {
    readonly place: Vector3;
    isBurning: boolean;
    /** Seconds until that changes, and how much its last seam still glows. */
    left: number;
    heat: number;
}
const target = new Vector3();
/** Repair depots at work: the arcs of their arms, on the vehicle that stands in them. For the 3D view. */
export class Welders {
    private readonly depots = new Map<any, Arm[]>();
    constructor(private readonly stage: Stage, private readonly world: VfxWorld) { }
    update(dt: number): void {
        const { depots, stage: { ctx, kinds, beams }, world } = this, { models } = ctx as VfxContext & { models: ModelPlaces }, { random, kit } = ctx;
        for (const building of world.scan.buildings) {
            const works = building.isSpawned && building.unitRepairTrait?.status === RepairStatus.Repairing;
            let arms = depots.get(building);
            if (!works && !arms) {
                continue;
            }
            const figure = models.find(building), [unit] = building.dockTrait?.getDockedUnits() ?? [];
            if (!arms) {
                depots.set(building, arms = Array.from({ length: Math.max(2, figure?.count("spark0") ? 3 : 2) }, () => ({ place: new Vector3(), isBurning: false, left: random.range(0, 0.6), heat: 0 })));
            }
            let isWarm = false;
            arms.forEach((arm, i) => {
                arm.left -= dt;
                arm.heat = arm.isBurning ? 1 : Math.max(0, arm.heat - dt / GLOWS);
                if (arm.left <= 0) {
                    arm.isBurning = !arm.isBurning && !!works && !!unit;
                    const [least, most] = arm.isBurning ? BURNS : RESTS;
                    arm.left = random.range(least, most);
                    if (arm.isBurning) {
                        this.findSeam(arm, i, figure?.locate(`spark${i}`, target), unit);
                    }
                }
                isWarm ||= arm.heat > 0;
                const { x, y, z } = arm.place;
                if (arm.isBurning) {
                    if (figure?.count(`spark${i}`)) {
                        figure.locate(`spark${i}`, arm.place);
                    }
                    strokeTorch(beams, arm.place, 1, i * 7 + building.id % 50);
                    energyHum.add("weldArc", x, y, z, 0.75);
                    if (dt > 0 && random.next() < dt * 14) {
                        kit.burst(kinds.melt, ctx.amount(2), x, y, z, 200, 330);
                    }
                }
                beams.strokes?.add(x, y, z, x, y, z, 0, 24, HOT, 0.55 * arm.heat * arm.heat, undefined, 0, 30);
            });
            if (!works && !isWarm) {
                depots.delete(building);
            }
        }
        for (const building of depots.keys()) {
            if (!building.isSpawned) {
                depots.delete(building);
            }
        }
    }
    clear(): void {
        this.depots.clear();
    }
    /** At the end of its arm, or somewhere on the upper edge of the hull. */
    private findSeam(arm: Arm, i: number, tip: Vector3 | undefined, unit: any): void {
        const { stage: { ctx }, world } = this;
        if (tip) {
            arm.place.copy(tip);
        }
        else if (unit?.position) {
            const { x, y, z } = getWorldPlace(world, ctx.ground, unit), angle = ctx.random.next() * Math.PI * 2;
            arm.place.set(x + Math.cos(angle) * 74, y + ctx.random.range(50, 104) + i, z + Math.sin(angle) * 74);
        }
    }
}
