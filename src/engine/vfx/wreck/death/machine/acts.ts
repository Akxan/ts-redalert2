import { PACE } from "@/engine/view3d/things/proportions";
import { Fluid } from "../../../core/Terrain";
import type { Cut } from "../../solid/carve";
import type { Piece } from "../../solid/Piece";
import type { MachineScene } from "./MachineScene";
/** Seconds in which something in the air comes as far as it did in one second under the pull that `PACE` speaks of. */
const FLIGHT = 1 / PACE;
/** Ways in which a vehicle comes to its end. */
export type Fate =
    /** Fire shoots out of the hatches, then the ammunition throws the turret into the air. */
    | "cookOff"
    /** Rolls on with its engine on fire and burns out. */
    | "burnOut"
    /** Loses a track, turns on the spot and stops. */
    | "loseTrack"
    /** Breaks into two halves. */
    | "breakApart"
    /** Thrown over by the blast. */
    | "turnOver"
    /** Bursts into many large pieces. */
    | "burst"
    /** Cut through by a beam. */
    | "cut"
    /** Discharges crawl over it until it bursts. */
    | "shortCircuit"
    /** Full of holes, its engine dies. */
    | "riddled"
    /** Glows and sinks down. */
    | "melt"
    /** Falls to pieces plate by plate. */
    | "fallApart"
    /** Its wheels fly off and it slides on its axles. */
    | "loseWheels"
    /** Its load or fuel goes up in one big fire. */
    | "fireball";
export const ACTS: Record<Fate, (scene: MachineScene) => void> = {
    cookOff(scene) {
        const { random } = scene.tools.ctx;
        const hold = random.range(0.75, 1.7);
        scene.boom(0.36 * scene.size, scene.locate(0, random.sign() * 0.9, 0.5));
        scene.char(hold + 0.6, 215);
        scene.heatUp(0.16, 0.8, 0.8);
        scene.bailOut(0.35);
        scene.jet(0.15, 0, 1.1, hold, 0.8);
        scene.after(hold * 0.35, () => scene.jet(random.range(0.45, 0.7), random.spread(0.4), 0.95, hold * 0.65, 1));
        scene.after(hold * 0.55, () => scene.jet(-0.7, 0, 0.9, hold * 0.45, 0.8));
        scene.shiver(hold);
        roll(scene, 0.35);
        scene.after(hold, () => {
            const roof = scene.locate(0, 0, 1);
            scene.boom(1.05 * scene.size, roof);
            scene.burnOut();
            scene.tossTurret({ up: random.range(980, 1420), out: random.range(60, 230), turn: random.range(6, 13) });
            scene.fling(9 * scene.size, roof, 420, 1050);
            scene.hull.release(0, random.range(70, 170), 0, random.spread(1.4), random.spread(0.6), random.spread(1.4));
            scene.jet(0, 0, 0.9, random.range(1.2, 2.2), 1.25);
            scene.settle(random.range(16, 26));
            scene.popShells(random.range(3, 5), 2.2);
        });
    },
    burnOut(scene) {
        const { ctx: { random, terrain }, schedule } = scene.tools;
        scene.boom(0.42 * scene.size, scene.locate(-0.9, 0, 0.7));
        scene.fling(3, scene.locate(-0.9, 0, 0.9), 260, 620);
        scene.bailOut(0.8);
        scene.char(3.4);
        scene.heatUp(0.15, 0.6, 0.9);
        roll(scene, 0.12);
        scene.burnAlong(1.1, 1.2, -1, -0.45);
        scene.after(0.9, () => scene.burnAlong(1.6, 2, -1, 0.3));
        scene.after(random.range(0.9, 1.5), () => scene.droop(random.range(8, 15)));
        scene.after(random.range(1.7, 2.6), () => {
            scene.boom(0.6 * scene.size, scene.locate(-0.6, 0, 0.8), "fire");
            scene.burnOut();
            scene.hull.release(0, 90, 0, random.spread(0.8), 0, random.spread(0.8));
            scene.fling(5, scene.locate(-0.6, 0, 1), 330, 800);
            scene.settle(random.range(20, 30), 1.1);
            scene.popShells(4, 1.6);
        });
        const { x, z } = scene.ground;
        for (const delay of [0.4, 1.1, 2]) {
            schedule.after(delay, () => terrain.spill(Fluid.Oil, x + random.spread(50), z + random.spread(50), 0.35 * scene.size));
        }
    },
    loseTrack(scene) {
        const { random } = scene.tools.ctx;
        const side = findHitSide(scene);
        scene.boom(0.5 * scene.size, scene.locate(random.spread(0.5), side * 1.15, 0.1));
        scene.loseTrack(side);
        scene.fling(5, scene.locate(0, side, 0.4), 330, 700);
        scene.bailOut(0.4);
        scene.char(4, 200);
        // The other track still pulls, so it turns towards the lost one.
        const pull = side * random.range(2.6, 4.2);
        const forward = scene.turnIntoWorld(random.range(90, 150), 0, 0);
        scene.hull.body.friction = 0.3;
        scene.hull.release(forward.x, 60, forward.z, 0, pull, 0);
        scene.during(0.55, 30, () => scene.sparks(2, scene.locate(random.spread(0.9), side, 0.05), 300));
        scene.burnAlong(1.6, 0.8, -1, 0);
        scene.after(random.range(1.3, 2), () => {
            if (random.chance(0.45)) {
                scene.boom(0.85 * scene.size, scene.locate(0, 0, 0.9));
                scene.burnOut();
                scene.tossTurret({ up: random.range(520, 860), out: random.range(60, 160), turn: random.range(3, 7) });
                scene.jet(0, 0, 0.9, 1.1, 0.9);
            }
            scene.settle(random.range(14, 24), 0.9);
            scene.popShells(3, 1.2);
        });
    },
    breakApart(scene) {
        const { random } = scene.tools.ctx;
        const { size } = scene;
        const middle = scene.locate(0, 0, 0.6);
        scene.boom(1.05 * size, middle);
        scene.tossTurret({ up: random.range(560, 900), out: random.range(150, 330), turn: random.range(4, 9) });
        scene.split(tilted(scene, random.range(-0.25, 0.25), 1.6, 235), { out: random.range(130, 230), up: random.range(170, 330), turn: 2.2 });
        scene.fling(10 * size, middle, 520, 950);
        scene.sparks(14, middle, 560);
        scene.settle(random.range(15, 26));
        scene.popShells(3.5, 1.6);
        loseSomeWheels(scene, 0.8);
    },
    turnOver(scene) {
        const { random } = scene.tools.ctx;
        const { size, end: { blow } } = scene;
        const { x, y, z } = scene.ground;
        const heavy = 1 / (0.6 + 0.4 * size);
        scene.boom(1.15 * size, { x: x - blow.dirX * 60, y: y + 20, z: z - blow.dirZ * 60 });
        const speed = random.range(120, 230) * heavy;
        const turn = random.range(2.6, 4.4) * heavy;
        scene.hull.body.friction = 0.6;
        // It turns over in the direction of the blast: around the level axis across it.
        scene.hull.release(blow.dirX * speed, random.range(480, 660) * heavy, blow.dirZ * speed, blow.dirZ * turn, random.spread(1.6), -blow.dirX * turn);
        scene.char(3, 210);
        scene.heatUp(0.15, 0.7, 0.8);
        scene.hull.burn = 5;
        scene.fling(8 * size, { x, y: y + 40, z }, 420, 900);
        loseSomeWheels(scene, 0.7);
        scene.after(FLIGHT * random.range(0.75, 1.1), () => random.chance(0.6) && scene.tossTurret({ up: 160, out: 170, turn: 3 }));
        scene.after(FLIGHT * 0.8, () => scene.settle(random.range(14, 24)));
        scene.after(FLIGHT * 1.6, () => scene.popShells(3, 1.5));
    },
    burst(scene) {
        const { random } = scene.tools.ctx;
        const { size } = scene;
        const middle = scene.locate(0, 0, 0.5);
        scene.boom(1.35 * size, middle);
        scene.tossTurret({ up: random.range(760, 1250), out: random.range(160, 380), turn: random.range(8, 14) });
        const chunks = scene.shatter(random.int(5, 8), { out: random.range(230, 360), up: random.range(380, 620), turn: 8 }, 200);
        push(scene, chunks, 130);
        scene.fling(14 * size, middle, 620, 1100);
        scene.sparks(20, middle, 680);
        loseSomeWheels(scene, 1);
        scene.settle(random.range(10, 18), 0.8);
    },
    cut(scene) {
        const { random } = scene.tools.ctx;
        const plane = tilted(scene, random.range(-0.3, 0.3), 0.3, 255, random.chance(0.5) ? 0.55 : 0.12);
        const along = scene.turnIntoWorld(0, 1, 0);
        scene.sparks(18, scene.locate(0, 0, 0.8), 520);
        scene.char(5, 150);
        scene.after(0.16, () => {
            scene.boom(0.26 * scene.size, scene.locate(0, 0, 0.7), "fire");
            const halves = scene.split(plane, { out: random.range(110, 170), up: 40, turn: 1.1 });
            for (const half of halves) {
                half.cooling = 0.72;
                half.sooting = 24;
                half.body.friction = 0.35;
                half.body.vx += along.x * PACE * random.spread(36);
                half.body.vz += along.z * PACE * random.spread(36);
                dripFrom(scene, half);
            }
        });
        scene.after(random.range(1.1, 1.8), () => {
            if (random.chance(0.65)) {
                scene.boom(0.62 * scene.size, scene.locate(-0.4, 0, 0.7));
                scene.tossTurret({ up: random.range(380, 640), out: 140, turn: 5 });
                scene.fling(5, scene.locate(0, 0, 0.8), 300, 760);
            }
            scene.settle(random.range(10, 18), 0.8);
        });
    },
    shortCircuit(scene) {
        const { ctx: { random, palette } } = scene.tools;
        const hold = random.range(0.8, 1.3);
        const spin = random.spread(26);
        scene.sparks(12, scene.locate(0, 0, 0.8), 460, palette.row("electric"));
        scene.char(hold + 0.8, 245);
        scene.shiver(hold);
        scene.during(hold, 34, () => scene.arc());
        scene.along(hold, (_progress, dt) => scene.turnTurret(spin * 34 * dt));
        scene.after(hold, () => {
            const middle = scene.locate(0, 0, 0.9);
            scene.boom(0.5 * scene.size, middle, "electric");
            scene.boom(0.8 * scene.size, middle);
            scene.burnOut();
            scene.heatUp(0.2, 0.9);
            scene.tossTurret({ up: random.range(480, 820), out: random.range(40, 150), turn: random.range(2, 7) });
            scene.hull.release(0, 130, 0, random.spread(1.2), 0, random.spread(1.2));
            scene.fling(7, middle, 380, 860);
            scene.settle(random.range(12, 20), 0.85);
            // Some charge is left for a while.
            scene.during(2.6, 6, (progress) => random.chance(1 - progress) && scene.arc());
        });
    },
    riddled(scene) {
        const { ctx: { random, kit, palette } } = scene.tools;
        const { end: { blow } } = scene;
        const toward = scene.turnIntoHull(-blow.dirX, -blow.dirZ);
        scene.char(3.5, 190);
        roll(scene, 0.2);
        scene.during(0.55, 26, () => {
            const place = scene.locate(toward.x * 0.9 + random.spread(0.6), toward.y * 0.95, random.range(0.2, 0.9));
            scene.sparks(3, place, 330);
            kit.burst(kit.chip, 1, place.x, place.y, place.z, 160, 260, 1, palette.row("oil"));
        });
        scene.burnAlong(2, 0.5, -1, -0.5);
        scene.bailOut(0.45);
        scene.after(random.range(0.7, 1.3), () => {
            scene.boom(0.4 * scene.size, scene.locate(-0.8, 0, 0.8), "fire");
            scene.burnOut();
            scene.fling(4, scene.locate(-0.8, 0, 1), 220, 560);
            scene.droop(random.range(7, 14));
            scene.hull.release(0, 60, 0, random.spread(0.6), 0, random.spread(0.6));
            scene.settle(random.range(12, 20), 0.75);
        });
        scene.after(random.range(2, 3), () => scene.popShells(2.5, 1.5));
    },
    melt(scene) {
        const { ctx: { random, particles, kit, palette } } = scene.tools;
        const isToxic = scene.end.blow.cause === "toxic";
        scene.heatUp(0.9, 1, 0.93);
        scene.char(3.2, 225);
        scene.hull.slumpTo(random.range(0.45, 0.6), 2.6);
        scene.during(2.8, 22, () => {
            scene.drip(random.spread(1), random.sign(), random.range(0.2, 0.9));
            const { x, y, z } = scene.locate(random.spread(0.9), random.spread(0.8), 0.9);
            if (isToxic) {
                particles.spawn(kit.smoke, x, y, z, 0, 90, 0, 1, palette.row("acid-fume"), 0.8);
            }
            else if (random.chance(0.6)) {
                particles.spawn(kit.flame, x, y, z, 0, 60, 0);
            }
        });
        scene.after(random.range(1.5, 2), () => scene.droop(20));
        scene.after(2.8, () => {
            scene.boom(0.36 * scene.size, scene.locate(0, 0, 0.6), isToxic ? "toxic" : "fire");
            scene.burnOut();
            scene.settle(random.range(9, 15), 0.6);
        });
    },
    fallApart(scene) {
        const { random } = scene.tools.ctx;
        const hold = random.range(0.5, 0.9);
        scene.shiver(hold);
        scene.during(hold, 16, () => scene.sparks(2, scene.locate(random.spread(1), random.sign(), random.range(0.2, 1)), 260));
        scene.char(4, 170);
        scene.after(hold, () => {
            const middle = scene.locate(0, 0, 0.5);
            scene.boom(0.3 * scene.size, middle);
            const plates = scene.shatter(random.int(6, 8), { out: 105, up: 90, turn: 2.6 }, 110);
            for (const plate of plates) {
                plate.body.flutter = 0.12;
                plate.sooting = 20;
            }
            loseSomeWheels(scene, 1);
            scene.fling(6, middle, 240, 420);
            scene.settle(random.range(8, 14), 0.6);
        });
        scene.after(hold + 0.35 * FLIGHT, () => scene.tossTurret({ up: 60, out: 70, turn: 1.6 }));
    },
    loseWheels(scene) {
        const { random } = scene.tools.ctx;
        scene.boom(0.55 * scene.size, scene.locate(0.3, findHitSide(scene), 0.1));
        scene.loseWheels(random.range(230, 420));
        scene.char(4, 215);
        scene.bailOut(0.5);
        const forward = scene.turnIntoWorld(random.range(120, 220), 0, 0);
        scene.hull.body.friction = 0.32;
        scene.hull.release(forward.x, 110, forward.z, random.spread(0.8), random.spread(2.6), random.spread(0.8));
        scene.during(0.8, 40, () => scene.sparks(2, scene.locate(random.spread(1), random.spread(1), 0), 320));
        scene.burnAlong(1.8, 1.1);
        scene.after(random.range(1.4, 2.2), () => {
            scene.boom(0.65 * scene.size, scene.locate(-0.4, 0, 0.8), "fire");
            scene.burnOut();
            scene.fling(6, scene.locate(0, 0, 0.9), 330, 760);
            scene.settle(random.range(14, 22));
        });
    },
    fireball(scene) {
        const { ctx: { random }, fires } = scene.tools;
        const { size } = scene;
        const rear = scene.locate(-0.5, 0, 0.7);
        scene.boom(1.7 * size, rear, "fire");
        scene.boom(1.1 * size, rear);
        const parts = scene.split(tilted(scene, random.range(0.05, 0.3), 2, 255), { out: random.range(200, 320), up: random.range(330, 560), turn: 5 });
        for (const part of parts) {
            part.burn = random.range(5, 8);
        }
        scene.fling(12 * size, rear, 560, 1050);
        scene.loseWheels(random.range(260, 460));
        // Burning fuel rains down around it.
        for (let n = random.int(3, 5); n > 0; n--) {
            const angle = random.next() * Math.PI * 2;
            const away = random.range(110, 330);
            const { x, y, z } = scene.ground;
            scene.tools.schedule.after(random.range(0.15, 0.6), () =>
                fires.add({ x: x + Math.cos(angle) * away, y: y + 8, z: z + Math.sin(angle) * away, size: random.range(0.35, 0.65), seconds: random.range(6, 13), isOily: true }));
        }
        scene.settle(random.range(16, 26), 1.2);
    },
};
/** Lets it roll on until friction stops it. */
function roll(scene: MachineScene, friction: number): void {
    const { body } = scene.hull;
    if (Math.hypot(body.vx, body.vz) > 20) {
        body.friction = friction;
        scene.hull.release();
    }
}
/** 1 = hit from the left, -1 = from the right. */
function findHitSide(scene: MachineScene): number {
    const { blow: { dirX, dirZ } } = scene.end;
    const from = scene.turnIntoHull(-dirX, -dirZ).y;
    return Math.abs(from) > 0.25 ? Math.sign(from) : scene.tools.ctx.random.sign();
}
/** A plane across the hull that leans a little. `place` is a share of its half length. */
function tilted(scene: MachineScene, place: number, ragged: number, glow: number, lean = 0.2): Cut {
    const { random } = scene.tools.ctx;
    const { half } = scene.art.hull.solid;
    const y = random.spread(lean);
    const z = random.spread(lean);
    const length = Math.hypot(1, y, z);
    return { x: 1 / length, y: y / length, z: z / length, distance: place * half[0], ragged, glow };
}
function push(scene: MachineScene, pieces: readonly Piece[], speed: number): void {
    const { blow: { dirX, dirZ } } = scene.end;
    for (const { body } of pieces) {
        body.vx += dirX * PACE * speed;
        body.vz += dirZ * PACE * speed;
    }
}
function loseSomeWheels(scene: MachineScene, chance: number): void {
    const { hasTracks, end: { undercarriage, hasOwnWheels }, tools: { ctx: { random } } } = scene;
    if (hasTracks && random.chance(chance * 0.6)) {
        scene.loseTrack(random.sign());
    }
    else if (undercarriage === "wheels" && !hasOwnWheels && random.chance(chance)) {
        scene.loseWheels(random.range(200, 420));
    }
}
/** Drops fall from the edge of the cut as long as it glows. */
function dripFrom({ tools: { ctx: { random, particles }, schedule, effects } }: MachineScene, half: Piece): void {
    const { solid } = half.members[0];
    const edge: number[] = [];
    for (let i = 0; i < solid.count; i++) {
        if (solid.glow[i] > 120) {
            edge.push(i * 3);
        }
    }
    schedule.during(1.6, 16, (progress) => {
        if (edge.length && !half.isGone && random.chance(1 - progress)) {
            const at = random.pick(edge);
            const place = half.locate(solid.places[at], solid.places[at + 1], solid.places[at + 2]);
            particles.spawn(effects.molten, place.x, place.y, place.z, random.spread(40), 20, random.spread(40));
        }
    });
}
