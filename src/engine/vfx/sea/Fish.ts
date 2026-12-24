import { EffectsQuality } from "@/performance/quality/VisualQuality";
import { Film } from "../core/OpenWater";
import { BatchMode, SpriteBatch } from "../core/SpriteBatch";
import type { VfxContext } from "../core/VfxContext";
import type { Coastline } from "./Coastline";
import { defineFish, FISH_SIDES, type FishArt } from "./fishArt";
import { Fate, type Flotsam, type Piece } from "./Flotsam";
import type { SeaFlow, Way } from "./SeaFlow";
import type { SeaFx } from "./SeaFx";
/** A fish below the surface. Lengths are world units, angles radians. */
interface Swimmer extends Way {
    readonly isShark: boolean;
    heading: number;
    speed: number;
    /** 0 = its back is at the surface, 1 = nothing is seen of it. */
    depth: number;
    /** Seconds that it stays below. */
    under: number;
    /** Its way around the food. */
    angle: number;
    readonly pace: number;
    readonly radius: number;
    /** Seconds until it wants a bite. */
    hunger: number;
    /** Beats of its tail so far. */
    beat: number;
}
/** Fish that found the same thing. */
interface Meal {
    food: Piece;
    /** Seconds until they come, and until they have had enough. */
    wait: number;
    left: number;
    readonly fish: Swimmer[];
}
/** How the two kinds move: world units per second, radians per second, beats per second. */
const SMALL = { cruise: 46, dash: 150, turn: 4.4, beats: 5, bite: 20 };
const SHARK = { cruise: 66, dash: 185, turn: 1.25, beats: 1.1, bite: 40 };
const MEALS = 3;
const SCHOOL: readonly [number, number] = [5, 9];
const SMALL_SCHOOL: readonly [number, number] = [3, 5];
const DELAY: readonly [number, number] = [6, 13];
const STAY: readonly [number, number] = [28, 50];
/** Meals are so many world units apart. */
const APART = 640;
/** When something is gone they look for the next one within this distance. */
const NEXT = 420;
/** So many bodies and parts of them within this distance bring a shark, if there is open sea on all sides. */
const SHARK_FLESH = 3;
const SMELL = 1200;
const SHARK_CHANCE = 0.65;
const SEA_REACH = 420;
/** Small ones stay this close to their food, nearer to the surface the closer they are. */
const SMALL_REACH = 220;
/** An explosion is heard so far, more for a large one, and keeps those away for some seconds that are not there yet. */
const EARSHOT = 700;
const FRIGHT_SECONDS = 9;
/** Water that a ship stirs up more than this drives them away. */
const UNREST = 0.12;
/** Speed that a shark gives to its food, and seconds until something that it got hold of is under water. */
const PULL = 110;
const PULL_SECONDS = 0.35;
const DIVE_SPEED = 0.9;
/** Depth at which a fin goes under. */
const FIN_DEPTH = 0.22;
/** Waves per second that run out from a shark at the surface. */
const WAKES = 2.5;
/** Above the slicks, below everything that swims. */
const RENDER_ORDER = -0.32;
const NEARER = 9;
const TAU = Math.PI * 2;
/** Fish that blood attracts: small ones that pick at what swims there, and sharks that circle around it and take it. */
export class Fish {
    private meals: Meal[] = [];
    private art: FishArt;
    private batch: SpriteBatch;
    constructor(private ctx: VfxContext, private coast: Coastline, private flow: SeaFlow, private flotsam: Flotsam, private fx: SeaFx) {
        this.art = defineFish(ctx.sprites, ctx.palette);
        this.batch = new SpriteBatch(MEALS * (SCHOOL[1] + 2), ctx.sprites, ctx.palette, BatchMode.Solid, RENDER_ORDER, { depthWrite: false });
        ctx.root.add(this.batch.mesh);
    }
    get count(): number {
        return this.meals.reduce((sum, { fish }) => sum + fish.length, 0);
    }
    /** Something dead swims here. */
    lure(x: number, z: number): void {
        const { meals, ctx: { random, quality } } = this;
        if (quality.tier < EffectsQuality.Medium || meals.length >= MEALS || meals.some(({ food }) => Math.hypot(food.x - x, food.z - z) < APART)) {
            return;
        }
        const food = this.flotsam.findFlesh(x, z, NEXT);
        if (food) {
            meals.push({ food, wait: random.range(...DELAY), left: random.range(...STAY), fish: [] });
        }
    }
    frighten(x: number, z: number, power: number): void {
        const reach = EARSHOT * (1 + 0.4 * power);
        for (const meal of this.meals) {
            if (Math.hypot(meal.food.x - x, meal.food.z - z) < reach) {
                scare(meal);
            }
        }
    }
    update(dt: number): void {
        this.meals = this.meals.filter((meal) => {
            const { fish } = meal;
            const food = meal.food.fate === Fate.Adrift ? meal.food : this.flotsam.findFlesh(meal.food.x, meal.food.z, NEXT);
            if (!food && !fish.length) {
                return false;
            }
            meal.food = food ?? meal.food;
            if (meal.wait > 0) {
                meal.wait -= dt;
                if (meal.wait <= 0) {
                    this.arrive(meal);
                }
                return true;
            }
            meal.left = food ? meal.left - dt : 0;
            if (this.flow.stir(meal.food.x, meal.food.z, { x: 0, z: 0 }) > UNREST) {
                scare(meal);
            }
            fish.forEach((swimmer) => this.swim(swimmer, meal, dt));
            return meal.left > 0 || fish.some(({ depth }) => depth < 1);
        });
    }
    draw(): void {
        const { batch, meals, art, ctx: { light, ground } } = this;
        if (!meals.length && !batch.mesh.visible) {
            return;
        }
        batch.begin();
        for (const { fish } of meals) {
            for (const { x, z, heading, depth, isShark, beat } of fish) {
                const side = ((Math.round((heading / TAU) * FISH_SIDES) % FISH_SIDES) + FISH_SIDES) % FISH_SIDES;
                const tint = light.tintAt(x, z);
                const y = ground.mapY(x, z);
                const body = isShark ? art.shark : art.fish;
                batch.add(body, side * body.frames + (Math.floor(beat * body.frames) % body.frames), art.palette, x, y, z, 1, 0, 1 - depth, tint, NEARER);
                if (isShark && depth < FIN_DEPTH) {
                    const { fin } = art;
                    batch.add(fin, side * fin.frames + (Math.floor(beat * 4) % fin.frames), art.palette, x, y, z, 1, 0, 1 - depth / FIN_DEPTH, tint, NEARER + 4);
                }
            }
        }
        batch.end();
    }
    clear(): void {
        this.meals.length = 0;
    }
    dispose(): void {
        this.ctx.root.remove(this.batch.mesh);
        this.batch.dispose();
    }
    /** They come up from below, all of them from the same side. */
    private arrive({ food, fish }: Meal): void {
        const { random, quality } = this.ctx;
        const from = random.next() * TAU;
        const add = (isShark: boolean, distance: number, radius: number, pace: number) => {
            const angle = from + random.spread(0.5);
            fish.push({
                isShark, x: food.x + Math.cos(angle) * distance, z: food.z + Math.sin(angle) * distance, heading: angle + Math.PI, speed: 0,
                depth: 1, under: random.range(0, 1.2), angle: random.next() * TAU, pace: random.sign() * pace, radius,
                hunger: isShark ? random.range(7, 12) : random.range(2, 6), beat: random.next(),
            });
        };
        for (let i = random.int(...(quality.tier >= EffectsQuality.High ? SCHOOL : SMALL_SCHOOL)); i > 0; i--) {
            add(false, random.range(240, 380), random.range(50, SMALL_REACH), random.range(0.25, 0.7));
        }
        const flesh = this.flotsam.list.filter(({ isFlesh, x, z }) => isFlesh && Math.hypot(x - food.x, z - food.z) < SMELL).length;
        const isAlone = !this.meals.some((meal) => meal.fish.some(({ isShark }) => isShark));
        if (flesh >= SHARK_FLESH && isAlone && random.chance(SHARK_CHANCE) && this.isOpenSea(food.x, food.z)) {
            add(true, 480, random.range(170, 290), random.range(0.24, 0.36));
        }
    }
    private swim(swimmer: Swimmer, { food, left }: Meal, dt: number): void {
        const { random, signals } = this.ctx;
        const { isShark, angle, radius } = swimmer;
        const kind = isShark ? SHARK : SMALL;
        const isLeaving = left <= 0;
        const isHungry = !isLeaving && swimmer.hunger < 0;
        swimmer.angle += swimmer.pace * dt;
        swimmer.hunger -= dt;
        swimmer.under -= dt;
        const toX = food.x + (isHungry ? 0 : Math.cos(angle) * radius) - swimmer.x;
        const toZ = food.z + (isHungry ? 0 : Math.sin(angle) * radius) - swimmer.z;
        const distance = Math.hypot(toX, toZ);
        if (!isLeaving) {
            const miss = Math.atan2(toZ, toX) - swimmer.heading;
            const most = kind.turn * (isHungry ? 1.6 : 1) * dt;
            swimmer.heading += Math.min(most, Math.max(-most, Math.atan2(Math.sin(miss), Math.cos(miss))));
        }
        const pace = isLeaving || isHungry ? kind.dash : Math.min(kind.dash, Math.max(kind.cruise, distance * 0.8));
        swimmer.speed += (pace - swimmer.speed) * Math.min(1, dt * 2.5);
        swimmer.beat += kind.beats * (0.5 + swimmer.speed / kind.dash) * dt;
        const x = swimmer.x + Math.cos(swimmer.heading) * swimmer.speed * dt;
        const z = swimmer.z + Math.sin(swimmer.heading) * swimmer.speed * dt;
        if (this.coast.isWater(x, z)) {
            swimmer.x = x;
            swimmer.z = z;
        }
        else {
            swimmer.heading += kind.turn * 2 * dt;
        }
        const wanted = isLeaving ? 1 : swimmer.under > 0 ? 0.8 : isShark ? 0 : (0.2 * radius) / SMALL_REACH;
        const rise = DIVE_SPEED * dt;
        swimmer.depth += Math.min(rise, Math.max(-rise, wanted - swimmer.depth));
        if (isShark && swimmer.depth < FIN_DEPTH && random.chance(WAKES * dt)) {
            signals.ripple.emit({ x: swimmer.x, z: swimmer.z, radius: 26, height: 0.09 * swimmer.speed });
        }
        if (isHungry && distance < kind.bite) {
            this.bite(swimmer, food);
        }
    }
    private bite(swimmer: Swimmer, food: Piece): void {
        const { fx, ctx: { random, water, particles, kit } } = this;
        const { x, y, z } = food;
        if (!swimmer.isShark) {
            food.spin += random.spread(0.12);
            swimmer.hunger = random.range(1.5, 6);
            if (random.chance(0.35)) {
                particles.spawn(kit.ripple, x, y, z);
            }
            return;
        }
        food.vx += Math.cos(swimmer.heading) * PULL;
        food.vz += Math.sin(swimmer.heading) * PULL;
        food.spin += random.spread(4);
        swimmer.hunger = random.range(8, 14);
        swimmer.under = random.range(2.5, 5);
        fx.splash(x, y, z, 1.4, true);
        fx.spurt(x, y, z, 7, 210);
        water.spill(Film.Blood, x, z, 0.4);
        // It goes down with whatever is not too large.
        if (food.views === 1) {
            food.left = Math.min(food.left, PULL_SECONDS);
        }
    }
    private isOpenSea(x: number, z: number): boolean {
        return Array.from({ length: 8 }, (_, i) => (i / 8) * TAU).every((angle) => this.coast.isWater(x + Math.cos(angle) * SEA_REACH, z + Math.sin(angle) * SEA_REACH));
    }
}
function scare(meal: Meal): void {
    if (meal.fish.length) {
        meal.left = 0;
    }
    else {
        meal.wait = Math.max(meal.wait, FRIGHT_SECONDS);
    }
}
