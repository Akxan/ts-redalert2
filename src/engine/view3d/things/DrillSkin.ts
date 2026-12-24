import * as THREE from 'three';
import type { Figure } from '../model/Figure';
import { Bedding } from './Bedding';
import { hash } from './hash';
import { ScenerySkin, type PictureLayer } from './ScenerySkin';
import type { Moment, Wardrobe } from './Skin';
const QUARTER = Math.PI / 2;
/** Radians by which a rig may stand askew. Nobody measures here. */
const ASKEW = 0.5;
/** Work lights: reach in world units, colour, strength at night. */
const LAMP = { reach: 400, color: 0xffd9a0, strength: 0.85 } as const;
const BEACON = { reach: 190, color: 0xff4030, strength: 0.7 } as const;
const place = new THREE.Vector3();
/** A rig that brings ore out of the ground. It works day and night, with lights on the derrick when it is dark. */
export class DrillSkin extends ScenerySkin {
    private isPlaced = false;
    private readonly bedding = new Bedding(this.wardrobe.terrain, this.x, this.z);
    /** Seconds by which it is ahead of others of its kind. */
    private readonly ahead = hash(this.rx, this.ry, 2) * 20;
    static fits(thing: { name: string }): boolean {
        return /^TIBTRE/i.test(thing.name);
    }
    constructor(wardrobe: Wardrobe, thing: any, drawn: any, layer?: PictureLayer) {
        super(wardrobe, thing, drawn, layer);
    }
    protected findName(): string | undefined {
        const name = this.thing.art.imageName.toUpperCase();
        return this.wardrobe.has(name) ? name : undefined;
    }
    protected dress(figure: Figure, { time, dt }: Moment): void {
        const { rx, ry, bedding, drawn } = this;
        if (!this.isPlaced || !figure.place.x) {
            this.isPlaced = true;
            figure.place.set(this.x, drawn.getPosition().y, this.z);
            figure.face(Math.floor(hash(rx, ry) * 4) * QUARTER + (hash(rx, ry, 1) - 0.5) * ASKEW);
        }
        if (bedding.look(dt)) {
            figure.place.y = drawn.getPosition().y + bedding.level;
        }
        figure.isVisible = drawn.get3DObject().visible;
        if (!figure.isVisible || !figure.isInView && figure.slot >= 0) {
            return;
        }
        const clock = time + this.ahead;
        figure.pose.reset();
        figure.pose.animate({ time: clock, way: 0 });
        figure.pose.compute();
        this.shine(figure, clock);
    }
    private shine(figure: Figure, clock: number): void {
        const { lamps, night } = this.wardrobe, beacon = figure.model.def.anims?.BEACON;
        for (let i = figure.count('lamp') - 1; i >= 0 && night > 0.05; i--) {
            if (figure.locate('lamp', place, i)) {
                lamps.add(place.x, place.y, place.z, LAMP.reach, LAMP.color, LAMP.strength * night);
            }
        }
        if (beacon?.kind === 'blink' && clock / beacon.seconds % 1 < beacon.on && figure.locate('beacon', place)) {
            lamps.add(place.x, place.y, place.z, BEACON.reach, BEACON.color, BEACON.strength * (0.35 + 0.65 * night));
        }
    }
}
