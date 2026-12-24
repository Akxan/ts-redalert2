import { GRAVITY } from "@/engine/view3d/things/proportions";
import type { Air, Blown, BodyType } from "../core/BodyPool";
import type { Whirl } from "../core/VfxSignals";
import { landAir } from "../terrain/paint/LandAir";
import { pickPlace, type Place } from "../weather/places";
import { getGale, WHIRL_WALL } from "./Elements";
import type { ExposureKit } from "./ExposureKit";
/** Gusts per second that look for something to take along, and how far each reaches. */
const GUSTS = 26;
const REACH = 95;
/** Heaviest thing a storm lifts, and the tornado. */
const STORM_LIFT = 0.85;
const WHIRL_LIFT = 2.2;
/** Share of the loose things in reach that go at once. */
const SHARE = 0.4;
/** The heaviest thing that the wash of a rotor picks up from the ground, and how often per second it tries. */
const ROTOR_LIFT = 0.7;
const ROTOR_GUSTS = 7;
/** Share of the pool for flying pieces that wind may fill. Hits always need some. */
const ROOM = 0.65;
/** How many times its weight the air in the wall of the tornado lifts of something light, and how far out it still does, in radii of the wall. */
const UPDRAFT = 3;
const UPDRAFT_REACH = 2.2;
/** Height at which the tornado lets go of light pieces. How far it takes the others depends on their weight, some it cannot lift at all. */
const CROWN = 1000;
const LEAST_RISE = 60;
/** The weight of a piece, and what lifts it above that near the ground: it climbs slowly. */
const LIFT = [1.12, 0.6] as const;
/** Circle on which it carries them at the foot and at the crown, in radii of the wall. */
const CIRCLE = [0.65, 1.35] as const;
const place: Place = { x: 0, z: 0 };
/** Gusts, the tornado and the rotors of helicopters take along what lies around: helmets, limbs, pieces of wrecks. */
export class Litter {
    private readonly air: Air = { x: 0, y: 0, z: 0 };
    constructor(private readonly kit: ExposureKit) { }
    update(dt: number): void {
        const { ctx, elements: { gale, whirl } } = this.kit;
        if (!whirl && gale <= 0 && !landAir.isBlowing || dt <= 0) {
            return;
        }
        ctx.bodies.blow(dt, this.airAt);
        const { random, view } = ctx;
        for (let i = random.round(ctx.amount(GUSTS) * gale * dt); i > 0; i--) {
            const { x, z } = pickPlace(view, random, 1);
            this.lift(x, z, REACH, STORM_LIFT * gale);
        }
        if (whirl && random.chance(9 * dt)) {
            const angle = random.range(0, Math.PI * 2);
            const wall = whirl.radius * WHIRL_WALL;
            const out = wall * (UPDRAFT_REACH - 1) * Math.sqrt(random.next());
            this.lift(whirl.x + Math.cos(angle) * out, whirl.z + Math.sin(angle) * out, wall, WHIRL_LIFT * whirl.strength);
        }
        landAir.forEach((x, z, reach, strength) => {
            if (random.chance(ROTOR_GUSTS * dt)) {
                const angle = random.range(0, Math.PI * 2), way = reach * random.range(0.05, 0.6);
                this.lift(x + Math.cos(angle) * way, z + Math.sin(angle) * way, REACH, ROTOR_LIFT * strength);
            }
        });
    }
    private lift(x: number, z: number, radius: number, weight: number): void {
        const { bodies, decals, ground, quality, random } = this.kit.ctx;
        const room = quality.maxBodies * ROOM;
        const isLight = (type: BodyType) => bodies.count < room && type.weight < weight * random.range(0.5, 1.2) && random.chance(SHARE);
        const { x: windX, z: windZ } = this.kit.elements.airAt(x, z, place);
        if (getGale(Math.hypot(windX, windZ)) > 0) {
            decals.lift(x, ground.groundY(x, z), z, radius, (type, image, palette, px, py, pz, _rotation, piece) => {
                piece?.stir(random, 3);
                bodies.spawn(type, px, py + 4, pz, windX * 0.25, random.range(35, 110), windZ * 0.25, Math.floor(image / type.sprite.frames), palette, piece);
            }, isLight);
        }
    }
    private readonly airAt = (piece: Readonly<Blown>): Air => {
        const { air, kit: { elements } } = this;
        elements.airAt(piece.x, piece.z, place);
        air.x = place.x;
        air.y = 0;
        air.z = place.z;
        if (elements.whirl) {
            this.carry(piece, elements.whirl, elements.time);
        }
        return air;
    };
    /** The tornado lifts a piece as far as its weight allows, keeps it on a circle and throws it out from there. */
    private carry({ x, y, z, speed, hold }: Readonly<Blown>, whirl: Readonly<Whirl>, time: number): void {
        const { air, kit: { ctx: { ground } } } = this;
        const wayX = x - whirl.x;
        const wayZ = z - whirl.z;
        const distance = Math.hypot(wayX, wayZ) || 1;
        const wall = whirl.radius * WHIRL_WALL;
        const grip = UPDRAFT * whirl.strength * hold * Math.min(1, UPDRAFT_REACH - distance / wall);
        const top = CROWN * Math.min(1, grip - 1) * (0.75 + 0.25 * Math.sin(time * 1.7 + hold * 9));
        const rise = Math.max(0, y - ground.groundY(x, z));
        if (top < LEAST_RISE || rise >= top) {
            return;
        }
        air.y = (GRAVITY / hold) * (LIFT[0] + LIFT[1] * (1 - rise / top));
        const circle = wall * (CIRCLE[0] + ((CIRCLE[1] - CIRCLE[0]) * rise) / CROWN);
        const pull = (speed * speed * Math.max(0, 1 + (1.5 * (distance - circle)) / wall)) / Math.max(distance, wall * 0.4) / hold;
        air.x -= (wayX / distance) * pull;
        air.z -= (wayZ / distance) * pull;
    }
}
