import type { ExposureKit } from "../ExposureKit";
import type { Craft } from "./Craft";
import type { HullModel, HullPart, Point } from "./HullModel";
/** Pressure of the wind that raises waves high enough to break over a bow. */
const ROUGH = 0.16;
/** World units per second at which a bow goes down before it takes water over, and seconds between two such waves. */
const DIP_SPEED = 13;
const PAUSE = [1.1, 3] as const;
/** World units per second, how fast the water runs aft over the deck. */
const WASH_SPEED = 330;
const WASH_SECONDS = 2.2;
const PATCHES = 30;
const DROPS = 30;
/** Bursts of white water along the bow, from one side to the other. */
const SURGES = [0, -0.55, 0.55, -1, 1];
const spot: Point = { x: 0, y: 0, z: 0 };
/** A ship in a storm: the bow dips into the sea, the wave breaks over it and runs off the deck. */
export class HeavySea {
    private bow = NaN;
    private pause: number;
    private wash = Infinity;
    private picks: number[] = [];
    constructor(private readonly kit: ExposureKit, craft: Craft) {
        this.pause = craft.random.range(...PAUSE);
    }
    /** Returns how much water has just come over, 0 to 1. */
    update(craft: Craft, { body }: HullModel): number {
        const { elements: { dt }, ctx: { random } } = this.kit;
        this.wash += dt;
        this.pause -= dt;
        if (this.wash < WASH_SECONDS) {
            this.showWash(craft, body);
        }
        const [tipX, tipY] = body.shape.tip;
        const { y } = body.toWorld(tipX, tipY, 0, spot);
        const sinks = dt > 0 ? (this.bow - y) / dt : 0;
        this.bow = y;
        if (craft.pressure < ROUGH || this.pause > 0 || !(sinks > DIP_SPEED)) {
            return 0;
        }
        this.pause = random.range(...PAUSE);
        const force = Math.min(1, craft.pressure * 0.8 + sinks / 120 + craft.mover.speed / 900);
        this.breakOver(craft, spot, force);
        return force;
    }
    private breakOver(craft: Craft, { x, y, z }: Point, force: number): void {
        const { ctx, spray, surge } = this.kit;
        const { particles, random } = ctx;
        const { mover: { dirX, dirZ, vx, vz }, profile: { side }, windX, windZ, airSpeed } = craft;
        const count = force > 0.6 ? SURGES.length : 3;
        for (let i = 0; i < count; i++) {
            const aside = SURGES[i] * side * 0.75;
            const back = Math.abs(SURGES[i]) * side * 1.1;
            particles.spawn(surge, x - dirX * back - dirZ * aside, y - 14, z - dirZ * back + dirX * aside,
                vx * 0.8 - dirX * 60 - dirZ * aside * 1.4, 0, vz * 0.8 - dirZ * 60 + dirX * aside * 1.4);
        }
        for (let i = ctx.amount(DROPS * force); i > 0; i--) {
            const aside = random.spread(1);
            const back = random.range(-0.1, 0.5);
            particles.spawn(spray, x - dirZ * aside * side * 0.6, y + random.range(4, 26), z + dirX * aside * side * 0.6,
                vx * 0.4 - dirX * back * 330 - dirZ * aside * 170 + windX * airSpeed * 0.12, random.range(150, 400) * (0.5 + force * 0.6),
                vz * 0.4 - dirZ * back * 330 + dirX * aside * 170 + windZ * airSpeed * 0.12);
        }
        this.wash = 0;
        this.picks = Array.from({ length: Math.round(PATCHES * (0.5 + force * 0.5)) }, () => random.int(0, 9999));
    }
    /** White water that runs over the deck towards the stern. */
    private showWash({ mover: { dirX, dirZ, vx, vz } }: Craft, body: HullPart): void {
        const { kit, wash } = this;
        const { foam } = kit.sprites;
        const { deck, front } = body.shape;
        const { scale } = body;
        this.picks.forEach((pick, index) => {
            const first = (pick % (deck.length / 3)) * 3;
            const late = ((front - deck[first]) * scale) / WASH_SPEED;
            const age = (wash - late) / (WASH_SECONDS * 0.5);
            if (kit.isSolid) {
                // Each patch runs aft by itself.
                if (age >= 0 && age < kit.elements.dt / (WASH_SECONDS * 0.5)) {
                    const { x, y, z } = body.toDeck(pick, spot);
                    kit.ctx.particles.spawn(kit.wash, x, y + 2, z, vx - dirX * WASH_SPEED * 0.6, 0, vz - dirZ * WASH_SPEED * 0.6);
                }
            }
            else if (age >= 0 && age < 1) {
                const { x, y, z } = body.toDeck(pick, spot);
                kit.draw(foam, (index % foam.variants) * foam.frames + Math.floor(age * foam.frames), kit.rows.water, x, y + 1, z,
                    0, false, 1 - age * 0.6, 4);
            }
        });
    }
}
