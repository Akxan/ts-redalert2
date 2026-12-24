import { OLD_PULL } from "@/engine/view3d/things/proportions";
import type { Cause } from "../blow";
import type { Chances } from "../Variety";
import { ACTS } from "./acts";
import type { RobotScene } from "./RobotScene";
/** Ways in which a walking machine comes to its end. */
export type RobotFate =
    /** Loses one leg after the other and still tries to walk. */
    | "loseLegs"
    /** Thrown on its back, where its legs kick until they fold in. */
    | "onItsBack"
    /** Without the legs of one side the others drive it around in circles. */
    | "whirl"
    /** Discharges crawl over it, then it throws all its legs off. */
    | "shortCircuit"
    /** Bursts at once. */
    | "burst"
    | "cut"
    | "melt"
    /** Tall ones tip over as a whole. */
    | "keelOver";
/** With fewer legs than this it is no spider, but something that walks upright. */
const SPIDER_LEGS = 3;
const SPIDER: Chances<RobotFate> = { loseLegs: 30, onItsBack: 24, whirl: 18, shortCircuit: 14, burst: 14 };
const UPRIGHT: Chances<RobotFate> = { keelOver: 50, shortCircuit: 25, burst: 25 };
/** What a weapon adds to that. */
const FAVOURED: Partial<Record<Cause, Chances<RobotFate>>> = {
    laser: { cut: 90 }, toxic: { melt: 90 }, tesla: { shortCircuit: 90 }, bomb: { burst: 60 }, nuke: { burst: 120, melt: 40 },
};
export function getRobotChances(cause: Cause, legs: number): Chances<RobotFate> {
    const chances = { ...(legs < SPIDER_LEGS ? UPRIGHT : SPIDER) };
    for (const [fate, more] of Object.entries(FAVOURED[cause] ?? {}) as [RobotFate, number][]) {
        chances[fate] = (chances[fate] ?? 0) + more;
    }
    return chances;
}
export const ROBOT_ACTS: Record<RobotFate, (scene: RobotScene) => void> = {
    loseLegs(scene) {
        const { random } = scene.tools.ctx;
        const { blow: { dirX, dirZ } } = scene.end;
        scene.boom(0.7 * scene.size, scene.locate(0, 0, 0.2));
        scene.loseLeg(430, scene.turnIntoHull(-dirX, -dirZ));
        scene.hop(150);
        scene.char(5, 170);
        let wait = 0.15;
        for (let n = scene.legs; n > 0; n--) {
            wait += random.range(0.24, 0.55);
            scene.after(wait, () => {
                scene.loseLeg(random.range(150, 320));
                scene.hop(random.range(160, 290));
            });
        }
        scene.kick(wait, 1);
        scene.during(wait + 1.2, 6, (progress) => random.chance(1 - 0.6 * progress) && scene.arc());
        // The body alone still twitches.
        scene.after(wait + random.range(0.4, 0.7), () => scene.hop(120));
        scene.after(wait + random.range(1.1, 1.6), () => giveUp(scene, 0.55));
    },
    onItsBack(scene) {
        const { random } = scene.tools.ctx;
        const { size, ground: { x, y, z }, end: { blow: { dirX, dirZ } } } = scene;
        const up = random.range(420, 560);
        const speed = random.range(110, 220);
        // Half a turn until it is down again.
        const turn = ((Math.PI * OLD_PULL) / (2 * up)) * random.range(0.86, 1);
        scene.boom(0.9 * size, { x: x - dirX * 50, y: y + 12, z: z - dirZ * 50 });
        scene.hull.body.friction = 0.8;
        scene.hull.release(dirX * speed, up, dirZ * speed, dirZ * turn, random.spread(0.8), -dirX * turn);
        scene.char(6, 160);
        const struggle = random.range(2.4, 3.4);
        scene.kick(struggle, 1.25);
        scene.during(struggle, 5, () => random.chance(0.5) && scene.arc());
        if (random.chance(0.5)) {
            scene.after(random.range(0.9, struggle), () => scene.loseLeg(200));
        }
        scene.after(struggle, () => {
            scene.curlUp(0.7);
            scene.after(0.5, () => giveUp(scene, 0.4));
        });
    },
    whirl(scene) {
        const { random } = scene.tools.ctx;
        const { blow: { dirX, dirZ } } = scene.end;
        const { x, y } = scene.turnIntoHull(-dirX, -dirZ);
        const side = { x, y, z: 0 };
        scene.boom(0.8 * scene.size, scene.locate(x, y, 0.2));
        for (let n = Math.ceil(scene.legs / 2); n > 0; n--) {
            scene.loseLeg(random.range(220, 420), side);
        }
        const seconds = random.range(1.7, 2.6);
        const spin = random.sign() * random.range(10, 14);
        scene.hull.release(0, 90);
        scene.hull.body.friction = 0.08;
        scene.kick(seconds, 1, 1.4);
        scene.char(4, 180);
        scene.during(seconds, 30, (progress) => {
            const { body } = scene.hull;
            // It drags itself around the legs it has left.
            const angle = scene.hull.age * spin;
            body.wy = spin * (1 - 0.5 * progress);
            body.vx += Math.cos(angle) * 26;
            body.vz += Math.sin(angle) * 26;
            scene.sparks(1, scene.locate(x, y, 0), 260);
        });
        scene.after(seconds, () => {
            scene.hull.body.friction = 0.6;
            scene.hop(300);
            scene.loseAllLegs(260);
            giveUp(scene, 1.1);
        });
    },
    shortCircuit(scene) {
        const { ctx: { random, palette } } = scene.tools;
        const hold = random.range(0.9, 1.6);
        scene.sparks(10, scene.locate(0, 0, 0.8), 420, palette.row("electric"));
        scene.kick(hold, 0.6, 2.6);
        scene.shiver(hold);
        scene.char(hold + 0.8, 245);
        scene.during(hold, 26, () => scene.arc());
        scene.after(hold, () => {
            const middle = scene.locate(0, 0, 0.6);
            scene.boom(1.1 * scene.size, middle, "electric");
            scene.boom(1.3 * scene.size, middle);
            scene.loseAllLegs(430);
            scene.heatUp(0.3, 1);
            scene.hop(random.range(380, 560));
            scene.settle(random.range(6, 11), 0.8);
        });
    },
    burst(scene) {
        const { random } = scene.tools.ctx;
        const middle = scene.locate(0, 0, 0.5);
        scene.boom(2 * scene.size, middle);
        scene.loseAllLegs(520);
        scene.shatter(random.int(3, 5), { out: random.range(220, 340), up: random.range(380, 620), turn: 9 }, 200);
        scene.fling(5, middle, 480, 900);
        scene.sparks(14, middle, 600);
        scene.settle(random.range(5, 9), 0.6);
    },
    cut: ACTS.cut,
    melt: ACTS.melt,
    keelOver(scene) {
        const { random } = scene.tools.ctx;
        const { size, end: { blow: { dirX, dirZ } } } = scene;
        const hold = random.range(0.5, 1);
        scene.boom(0.8 * size, scene.locate(0, random.sign() * 0.6, 0.1));
        scene.shiver(hold);
        scene.char(4, 210);
        scene.burnAlong(hold + 0.6, 1);
        scene.after(hold, () => {
            // It turns around its feet, so its middle moves with it.
            const turn = random.range(0.9, 1.3);
            const height = scene.hull.body.y - scene.ground.y;
            scene.hull.body.friction = 0.95;
            scene.hull.release(dirX * turn * height, 0, dirZ * turn * height, dirZ * turn, 0, -dirX * turn);
            scene.hull.onStrike = ({ body: { x, y, z } }) => {
                scene.boom(1.2 * size, { x, y, z });
                scene.fling(6, { x, y: y + 20, z }, 330, 760);
                scene.settle(random.range(12, 20));
            };
        });
    },
};
/** A last small explosion, then it only smokes. */
function giveUp(scene: RobotScene, power: number): void {
    const { random } = scene.tools.ctx;
    const middle = scene.locate(0, 0, 0.6);
    scene.boom(power * scene.size, middle, "fire");
    scene.heatUp(0.25, 0.8);
    scene.fling(3, middle, 260, 620);
    scene.sparks(8, middle, 420);
    scene.settle(random.range(6, 11), 0.7);
}
