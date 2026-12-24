import type { Vector3 } from 'three';
import type { Figure } from '../model/Figure';
import { plant } from './ScenerySkin';
import type { Wardrobe } from './Skin';
/** What a vehicle pretends to be right now, see `VehicleDisguisePlugin`. */
export interface TreePose {
    /** Image name of the tree. */
    readonly image: string;
    /** 0..1, below 1 while it changes. */
    readonly opacity: number;
}
/** The tree that a tank poses as. It has the snow, water and dust of the real trees around it, so that nothing gives it away. */
export class PosedTree {
    private figure?: Figure;
    constructor(private readonly wardrobe: Wardrobe) { }
    /** @param place Middle of its tile @returns False if there is no model of that tree, or not yet */
    show({ image, opacity }: TreePose, place: Readonly<Vector3>, rx: number, ry: number): boolean {
        if (this.figure?.model.name !== image) {
            this.remove();
            this.figure = this.wardrobe.make(image);
        }
        const { figure } = this;
        if (figure) {
            figure.isVisible = true;
            figure.opacity = opacity;
            figure.place.copy(place);
            plant(figure, rx, ry);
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
