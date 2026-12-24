import { TheaterType } from "@/engine/TheaterType";
import { EffectsQuality } from "@/performance/quality/VisualQuality";
import { NEUTRAL_TINT } from "../../core/LightGrid";
import { SpriteFlag } from "../../core/SpriteBatch";
import type { VfxContext } from "../../core/VfxContext";
import { BirdKind, defineLifeSprites, type LifeSprites } from "../../life/lifeSprites";
import type { LifeStage } from "../../life/LifeStage";
import { pickPlace } from "../../weather/places";
import { Trace, type WarMap } from "../WarMap";
const MAX_BIRDS = 14;
/** It has to be quiet for them to come, and there must be something to find. */
const QUIET = 0.1;
const RUINED = 0.3;
const SEARCHES_PER_SECOND = 0.4;
const STAY_SECONDS = 34;
const ALTITUDE = 560;
const CIRCLE = 420;
const TREE_REACH = 6;
const TREE_TOP = 300;
/** Seconds until the trees are full of birds again. */
const REST = 25;
const WINGS = [0, 1, 2, 1];
interface Bird {
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    /** Middle of its circle, a bird that flees has none. */
    home?: { x: number; z: number };
    radius: number;
    angle: number;
    turn: number;
    beat: number;
    age: number;
    seconds: number;
}
/** Crows fly up out of the trees when the first shell lands, and circle over the field when everything is over. */
export class Crows {
    private birds: Bird[] = [];
    private sprites: LifeSprites;
    private rest = 0;
    constructor(private ctx: VfxContext, private stage: LifeStage, private map: WarMap) {
        this.sprites = defineLifeSprites(ctx.sprites);
    }
    get count(): number {
        return this.birds.length;
    }
    /** An explosion after a time of silence. */
    startle(x: number, z: number, power: number): void {
        const { ctx, map } = this;
        if (this.rest > 0 || power < 0.4 || !this.isPossible || map.at(Trace.Heat, x, z) > QUIET * 2) {
            return;
        }
        const { random, ground, source: { map: { tiles, tileOccupation } } } = ctx;
        const rx = Math.floor(x / 256);
        const ry = Math.floor(z / 256);
        for (let i = 0; i < 60 && this.birds.length < MAX_BIRDS; i++) {
            const tile = tiles.getByMapCoords(rx + random.int(-TREE_REACH, TREE_REACH), ry + random.int(-TREE_REACH, TREE_REACH));
            const tree = tile && tileOccupation.getObjectsOnTile(tile).find((object) => (object as { isTerrain?(): boolean }).isTerrain?.());
            if (!tile || !tree) {
                continue;
            }
            this.rest = REST;
            const treeX = (tile.rx + 0.5) * 256;
            const treeZ = (tile.ry + 0.5) * 256;
            const away = Math.atan2(treeZ - z, treeX - x);
            for (let n = ctx.amount(random.int(1, 3)); n > 0; n--) {
                const heading = away + random.spread(0.6);
                const speed = random.range(430, 680);
                this.birds.push({
                    x: treeX + random.spread(90), y: ground.groundY(treeX, treeZ) + TREE_TOP * random.range(0.5, 1), z: treeZ + random.spread(90),
                    vx: Math.cos(heading) * speed, vy: random.range(170, 330), vz: Math.sin(heading) * speed,
                    radius: 0, angle: 0, turn: 0, beat: random.next(), age: -random.range(0, 0.5), seconds: 9,
                });
            }
        }
    }
    update(dt: number): void {
        const { ctx, map, birds } = this;
        const { random, view, ground } = ctx;
        this.rest -= dt;
        if (this.isPossible && !birds.length && random.chance(SEARCHES_PER_SECOND * dt)) {
            const { x, z } = pickPlace(view, random, 0.7);
            if (map.at(Trace.Litter, x, z) > RUINED && map.at(Trace.Heat, x, z) < QUIET && !ground.isWater(x, z)) {
                this.gather(x, z);
            }
        }
        for (let i = birds.length - 1; i >= 0; i--) {
            const bird = birds[i];
            this.move(bird, dt);
            if (bird.age > bird.seconds && (!bird.home || !view.contains(bird.x, bird.y, bird.z, 40))) {
                birds.splice(i, 1);
            }
        }
        this.draw();
    }
    private get isPossible(): boolean {
        const { quality, source, weather } = this.ctx;
        return quality.tier > EffectsQuality.Minimal && source.theater !== TheaterType.Lunar && weather.rain < 0.5;
    }
    private gather(x: number, z: number): void {
        const { random, ground, amount } = this.ctx;
        const home = { x, z };
        const from = random.next() * Math.PI * 2;
        for (let n = Math.min(MAX_BIRDS, Math.max(2, amount(random.int(4, 7)))); n > 0; n--) {
            const angle = from + random.spread(0.5);
            const radius = CIRCLE * random.range(0.5, 1.35);
            this.birds.push({
                x: x + Math.cos(angle) * 5200, y: ground.groundY(x, z) + ALTITUDE * random.range(0.8, 1.3), z: z + Math.sin(angle) * 5200,
                vx: 0, vy: 0, vz: 0, home, radius, angle, turn: random.sign() * random.range(0.55, 0.85), beat: random.next(), age: 0,
                seconds: STAY_SECONDS * random.range(0.8, 1.4),
            });
        }
    }
    private move(bird: Bird, dt: number): void {
        const { map, ctx } = this;
        bird.age += dt;
        if (bird.age < 0) {
            return;
        }
        bird.beat = (bird.beat + dt * (bird.home ? 1.6 : 4.2)) % 1;
        if (bird.home) {
            const { x, z } = bird.home;
            bird.angle += bird.turn * dt;
            // Time is up, or somebody shoots again: off they go.
            const isLeaving = bird.age > bird.seconds || map.at(Trace.Heat, x, z) > QUIET * 2.5;
            if (isLeaving) {
                bird.age = Math.max(bird.age, bird.seconds);
                bird.radius += 460 * dt;
            }
            const goalX = x + Math.cos(bird.angle) * bird.radius;
            const goalZ = z + Math.sin(bird.angle) * bird.radius;
            const far = Math.hypot(goalX - bird.x, goalZ - bird.z);
            const speed = Math.min(560, 160 + far * 0.8);
            const take = Math.min(1, dt * 2.4);
            bird.vx += (((goalX - bird.x) / (far || 1)) * speed - bird.vx) * take;
            bird.vz += (((goalZ - bird.z) / (far || 1)) * speed - bird.vz) * take;
        }
        else {
            bird.vy = Math.max(0, bird.vy - 40 * dt);
        }
        bird.x += (bird.vx + ctx.wind.x * 0.15) * dt;
        bird.y += bird.vy * dt;
        bird.z += (bird.vz + ctx.wind.z * 0.15) * dt;
    }
    private draw(): void {
        const { ctx, stage, sprites } = this;
        const master = ctx.palette.row("master");
        for (const { x, y, z, vx, vz, beat, age, home } of this.birds) {
            if (age < 0) {
                continue;
            }
            // Those that circle glide most of the time.
            const wings = home && beat > 0.45 ? 1 : WINGS[Math.floor(beat * (home ? 8 : 4)) % WINGS.length];
            stage.put(sprites.bird, BirdKind.Crow * 3 + wings, master, x, y, z, 1, ctx.light.tintAt(x, z), 6, vx - vz < 0 ? SpriteFlag.FlipX : SpriteFlag.None);
            stage.put(ctx.kit.shadow, 1, master, x, ctx.ground.groundY(x, z), z, 0.4, NEUTRAL_TINT, 3);
        }
    }
}
