import type { Figure } from "@/engine/view3d/model/Figure";
import { ClipPlayer } from "@/engine/view3d/things/ClipPlayer";
import { findPersonScale } from "@/engine/view3d/things/proportions";
import { SpriteFlag, type SpriteBatch } from "../../core/SpriteBatch";
import type { VfxContext } from "../../core/VfxContext";
import { RUN_FRAMES, type MachineSprites } from "../sprites/machineSprites";
import type { PieceGroup } from "./LargePieces";
import { hitsWall, liftOverMap } from "./motion";
/** People at the same time for each quality tier. */
const LIMITS = [0, 0, 2, 4, 8, 12];
const STEPS_PER_SECOND = 9;
const FALL_SECONDS = 0.35;
const LIE_SECONDS = 9;
const FADE_SECONDS = 2;
/** Whoever has a model lies there for longer, and is as black as soot when he does not burn any more. */
const BODY_SECONDS = 55;
const SOOT = [0.35, 0.95] as const;
const BURN_SECONDS = 5;
/** In the 3D view. Nobody sees much of what they wear. */
const PEOPLE = ["CONS", "GI", "INIT", "CIVA"];
/** World units that a body sinks into the ground in the end. */
const GRAVE = 26;
interface Runner {
    x: number;
    z: number;
    angle: number;
    speed: number;
    age: number;
    /** Seconds until the fall. */
    run: number;
    variant: number;
    body?: Body;
}
/** Somebody of the 3D view. */
interface Body {
    readonly figure: Figure;
    readonly player: ClipPlayer;
    /** Of the view that the figure belongs to. */
    readonly version: number;
}
/** Crews that get out of their burning vehicle, run a few steps in flames and fall. Only for players who want to see that. */
export class BurningCrew implements PieceGroup {
    private runners: Runner[] = [];
    private row: number;
    constructor(private ctx: VfxContext, private sprites: MachineSprites) {
        this.row = ctx.palette.row("master");
        ctx.source.settings.gore.onChange.subscribe(this.handleSwitch);
    }
    get count(): number {
        return this.runners.length;
    }
    /** @param angle Direction on the map in radians @param color Of the owner, 0xRRGGBB */
    bailOut(x: number, z: number, angle: number, color?: number): void {
        const { random, source, quality, ground } = this.ctx;
        const fresh = this.runners.filter(({ age, run }) => age < run + LIE_SECONDS).length;
        if (source.settings.gore.value && fresh < LIMITS[quality.tier] && !ground.isWater(x, z)) {
            this.runners.push({
                x, z, angle, speed: random.range(170, 250), age: 0, run: random.range(0.9, 2.1), variant: random.int(0, 1), body: this.makeBody(color),
            });
        }
    }
    update(dt: number): void {
        const { ground, random, particles, kit } = this.ctx;
        for (const runner of this.runners) {
            runner.age += dt;
            const isRunning = runner.age < runner.run, { x: beforeX, z: beforeZ } = runner;
            if (isRunning) {
                // Blind with pain they do not keep a straight line.
                runner.angle += random.spread(9) * dt;
                const x = runner.x + Math.cos(runner.angle) * runner.speed * dt;
                const z = runner.z + Math.sin(runner.angle) * runner.speed * dt;
                const y = ground.groundY(x, z);
                if (hitsWall(ground, x, y, z) || ground.isWater(x, z) || Math.abs(y - ground.groundY(runner.x, runner.z)) > 60) {
                    runner.angle += 2.4;
                }
                else {
                    runner.x = x;
                    runner.z = z;
                }
            }
            const burning = isRunning ? 1 : 1 - (runner.age - runner.run) / BURN_SECONDS;
            this.isShown(runner) && this.move(runner, runner.body!, Math.hypot(runner.x - beforeX, runner.z - beforeZ), dt);
            if (burning > 0 && random.chance(dt * 26 * burning)) {
                const y = ground.groundY(runner.x, runner.z);
                particles.spawn(random.chance(0.55) ? kit.flame : kit.blackSmoke, runner.x + random.spread(12), y + (isRunning ? 70 : 20), runner.z + random.spread(12),
                    0, 90, 0, 1, -1, 0.35);
            }
        }
        this.runners = this.runners.filter((runner) => {
            const stays = runner.age < runner.run + (this.isShown(runner) ? BODY_SECONDS : LIE_SECONDS);
            stays || this.remove(runner);
            return stays;
        });
    }
    draw(batch: SpriteBatch): void {
        const { ctx: { ground, light }, sprites: { crew } } = this;
        for (const runner of this.runners) {
            if (this.isShown(runner)) {
                continue;
            }
            const { x, z, age, run, angle, variant } = runner;
            const y = ground.groundY(x, z);
            const frame = age < run ? Math.floor(age * STEPS_PER_SECOND) % RUN_FRAMES : age < run + FALL_SECONDS ? RUN_FRAMES : RUN_FRAMES + 1;
            const coverage = Math.min(1, (run + LIE_SECONDS - age) / FADE_SECONDS);
            const isLeft = Math.cos(angle) - Math.sin(angle) < 0;
            batch.add(crew, frame + variant * crew.frames, this.row, x, y, z, 1, 0, coverage, light.tintAt(x, z), 6 + liftOverMap(ground, x, y, z),
                isLeft ? SpriteFlag.FlipX : SpriteFlag.None);
        }
    }
    dispose(): void {
        this.clear();
        this.ctx.source.settings.gore.onChange.unsubscribe(this.handleSwitch);
    }
    private clear(): void {
        this.runners.forEach((runner) => this.remove(runner));
        this.runners.length = 0;
    }
    private makeBody(color: number | undefined): Body | undefined {
        const { models, random } = this.ctx, name = random.pick(PEOPLE), figure = models.make(name, color);
        if (!figure) {
            return undefined;
        }
        figure.scale = findPersonScale(figure.model);
        figure.rust = 0;
        return { figure, player: new ClipPlayer(random.next()), version: models.version };
    }
    private isShown({ body }: Runner): boolean {
        return !!body && body.version === this.ctx.models.version;
    }
    private remove({ body }: Runner): void {
        body && this.ctx.models.remove(body.figure, body.version);
    }
    /** He runs, falls to his knees and burns out. @param way World units that he has moved */
    private move({ x, z, angle, age, run }: Runner, { figure, player }: Body, way: number, dt: number): void {
        const isRunning = age < run, gone = Math.max(0, 1 - (run + BODY_SECONDS - age) / FADE_SECONDS);
        player.play(figure, isRunning ? "Panic" : "Die3");
        player.step(dt, way / figure.scale);
        player.apply(figure);
        figure.pose.compute();
        // It looks along +x at 0, and turns the other way round than angles on the map do.
        figure.face(-angle);
        figure.place.set(x, this.ctx.ground.groundY(x, z) - gone * gone * GRAVE, z);
        figure.soot = SOOT[0] + (SOOT[1] - SOOT[0]) * Math.min(1, age / (run + BURN_SECONDS));
    }
    private handleSwitch = (isOn: boolean): void => {
        isOn || this.clear();
    };
}
