import type { Vector3 } from 'three';
import type { Figure } from '../model/Figure';
import { Aging, OLD } from './Aging';
import { hash } from './hash';
import { plant, wither } from './ScenerySkin';
import type { Moment, Wardrobe } from './Skin';
/** What a vehicle pretends to be right now, see `VehicleDisguisePlugin`. */
export interface TreePose {
    /** Image name of the tree. */
    readonly image: string;
    /** 0..1, below 1 while it changes. */
    readonly opacity: number;
}
/** The tree that a tank poses as. It has the snow, the water, the dust and the age of the real trees around it, so that nothing gives it away. */
export class PosedTree {
    private figure?: Figure;
    private aging?: Aging;
    /** Tile that it stands on. */
    private rx = -1;
    private ry = -1;
    constructor(private readonly wardrobe: Wardrobe) { }
    /** @param place Middle of its tile @returns False if there is no model of that tree, or not yet */
    show({ image, opacity }: TreePose, place: Readonly<Vector3>, rx: number, ry: number, moment: Moment): boolean {
        if (this.figure?.model.name !== image || rx !== this.rx || ry !== this.ry) {
            this.remove();
            this.figure = this.wardrobe.make(image);
            this.aging = new Aging(this.wardrobe.surroundings, { rx, ry, width: 1, height: 1 }, moment.time + OLD * (0.5 + hash(ry, rx)));
            this.rx = rx;
            this.ry = ry;
        }
        const { figure } = this;
        if (figure) {
            figure.isVisible = true;
            figure.opacity = opacity;
            figure.place.copy(place);
            plant(figure, rx, ry);
            this.aging?.update(figure, moment);
            wither(figure, place.x, place.z, rx, ry, moment.dt);
        }
        return !!figure;
    }
    hide(): void {
        if (this.figure) {
            this.figure.isVisible = false;
        }
    }
    remove(): void {
        if (this.figure) {
            this.wardrobe.figures.remove(this.figure);
            this.figure = undefined;
        }
    }
}
