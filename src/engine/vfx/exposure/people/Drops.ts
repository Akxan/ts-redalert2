import * as THREE from "three";
import type { PlacedModel } from "../../core/ModelPlaces";
import type { WeatherCover } from "../../core/WeatherCover";
import type { ExposureKit } from "../ExposureKit";
/** Drops per second that burst on somebody in a cloudburst, and that fall from him when he is soaked. */
const HITS = 5.5;
const DRIPS = 3;
/** From here on water falls from clothes and fur, also when it does not rain any more. */
const SOAKED = 0.42;
/** World units from the points of a model to the crown of the head and to the shoulders or the back, and half the width of those. */
const CROWN = 8;
const SHOULDERS = 13;
const WIDTH = 13;
/** Share of the height of the chest at which water leaves: at elbows, hands and the hem of a coat, or below the belly. */
const HEM = 0.72;
/** Clouds of dust per second from somebody who walks in dusty clothes, and from here on they are dusty. */
const PUFFS = 1.3;
const DUSTY = 0.22;
const head = new THREE.Vector3(), chest = new THREE.Vector3();
/** Rain, melting snow and dust on the models of soldiers and animals. */
export class Drops {
    constructor(private readonly kit: ExposureKit) { }
    /** @param speed World units per second he goes in both directions */
    update(model: PlacedModel, { wet, dust, melting }: WeatherCover, speedX: number, speedZ: number): void {
        const { ctx: { particles, random }, ctx, elements: { dt, rain, ice }, crown, drip } = this.kit;
        const hits = rain > 0.03 ? ctx.amount(HITS) * rain : 0;
        const running = Math.max(melting, rain > 0.03 ? wet : Math.max(0, wet - SOAKED) * 0.9) * (1 - ice * 0.7);
        const isMoving = Math.abs(speedX) + Math.abs(speedZ) > 20, puffs = dust > DUSTY && isMoving ? PUFFS * dust : 0;
        const bursts = random.round(hits * dt), drops = running > 0.05 ? random.round(DRIPS * running * dt) : 0, isDusty = puffs > 0 && random.chance(puffs * dt);
        // Most frames have none of it, and then nobody has to know where his head is.
        if (!bursts && !drops && !isDusty || !this.find(model)) {
            return;
        }
        for (let i = bursts; i > 0; i--) {
            // On his head, or on what lies below it.
            const high = random.chance(0.35) ? 1 : 0, aside = high ? 4 : WIDTH;
            const { x, y, z } = high ? head : chest;
            particles.spawn(crown, x + random.spread(aside), y + (high ? CROWN : SHOULDERS), z + random.spread(aside));
        }
        for (let i = drops; i > 0; i--) {
            const { x, y, z } = chest, foot = model.place.y;
            particles.spawn(drip, x + random.spread(WIDTH), foot + (y - foot) * HEM, z + random.spread(WIDTH), speedX * 0.6, -30, speedZ * 0.6);
        }
        if (isDusty) {
            this.puff(speedX, speedZ);
        }
    }
    /** A knock. @param share Of the dust in his clothes */
    beat(model: PlacedModel, { dust }: WeatherCover, share: number): void {
        const { random } = this.kit.ctx;
        if (dust > DUSTY && this.find(model)) {
            for (let i = random.round(4 * dust * share); i > 0; i--) {
                this.puff(random.spread(60), random.spread(60));
            }
        }
    }
    private puff(vx: number, vz: number): void {
        const { ctx: { particles, random }, grit } = this.kit;
        particles.spawn(grit, chest.x + random.spread(WIDTH), chest.y + random.spread(12), chest.z + random.spread(WIDTH), vx * 0.4, random.range(8, 30), vz * 0.4, 0.8);
    }
    /** Where head and chest are right now, whether he stands, kneels or lies. */
    private find(model: PlacedModel): boolean {
        return !!model.locate("head", head) && !!model.locate("wound", chest);
    }
}
