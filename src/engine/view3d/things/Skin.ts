import type { GroundModel } from '@/engine/vfx/core/GroundModel';
import type { TerrainSurface } from '@/engine/vfx/core/Terrain';
import type { Traction } from '@/engine/vfx/traction/Traction';
import type { PressField } from '../ground/PressField';
import type { Lamps } from '../light/Lamps';
import type { Figure } from '../model/Figure';
import type { FigureField } from '../model/FigureField';
import type { Surroundings } from './Surroundings';
import type { LoadedModel, ModelLibrary } from '../model/ModelLibrary';
import { createClimate, type Cover } from './Cover';
import { Covers } from './Covers';
import type { Rotors } from './Rotors';
import type { Sites } from './site/Sites';
/** The time of a frame as the match sees it. */
export interface Moment {
    /** Seconds since the beginning of the match. Stand still while it is paused. */
    time: number;
    /** Seconds since the last frame. */
    dt: number;
    /** Number of the tick that is shown, and the share of it that has passed. */
    tick: number;
    progress: number;
}
/** Follows a thing of the match and shows it as a model in place of its picture. */
export interface Skin {
    /** What is shown right now. Undefined while the thing still has its picture. */
    readonly model?: Figure;
    update(moment: Moment): void;
    /** The thing stays and gets its picture back. */
    takeOff(): void;
    /** The thing is gone, and its picture with it. */
    dispose(): void;
}
/** Hands out figures and fetches their packs in the background. */
export class Wardrobe {
    /** How dark it is, 0..1. */
    night = 0;
    /** Buildings that go up or come down. */
    sites?: Sites;
    readonly climate = createClimate();
    /** Snow, ice, water and dust on the things of the match. */
    readonly covers = new Covers(this.climate);
    /** World units, 0 or less, that something stands lower next to a bank than the match says. Missing on maps without water. */
    sinkAt?: (x: number, z: number, floats: boolean) => number;
    /** Until the first picture: what is there now has been there for long. */
    isBeginning = true;
    /** Rain, soot and earth that come down on what stays where it is. The battlefield brings it along before it dresses anything. */
    surroundings!: Surroundings;
    private readonly ordered = new Set<string>();
    /**
     * @param terrain The ground as the fight has changed it
     * @param rotors Draws blades at full speed
     * @param traction Grip of the units on the screen, by their id
     * @param ground The map below them, whose rock can break
     */
    constructor(readonly figures: FigureField, readonly library: ModelLibrary, readonly lamps: Lamps,
        readonly terrain: Pick<TerrainSurface, 'reliefAt' | 'waterAt' | 'mudAt'>, readonly press: Pick<PressField, 'press' | 'pressAlong' | 'roll'>, readonly rotors?: Rotors,
        readonly traction?: ReadonlyMap<number, Traction>, readonly ground?: GroundModel) { }
    /**
     * Lets the weather gather on a thing.
     * @param stood It has been outside for long, so it looks like everything around it
     * @param most Snow that it can carry
     */
    expose(thing: object, stood: boolean, most?: number): Cover {
        return this.covers.expose(thing, stood, most);
    }
    /** The thing is gone. */
    forget(thing: object, cover: Cover): void {
        this.covers.forget(thing, cover);
    }
    has(name: string): boolean {
        return this.library.has(name);
    }
    /**
     * @param name Image name of the game in upper case
     * @returns undefined if there is no such model, or as long as it is on its way
     */
    find(name: string): LoadedModel | undefined {
        const { library, ordered } = this, model = library.get(name);
        if (!model && library.has(name) && !ordered.has(name)) {
            ordered.add(name);
            library.need([name]).catch((error) => console.error(`No model for "${name}"`, error));
        }
        return model;
    }
    /** The same as a figure on the map. @param color Colour of the owner, 0xRRGGBB */
    make(name: string, color?: number): Figure | undefined {
        const model = this.find(name);
        return model && this.figures.show(model, color);
    }
}
/** A skin with one figure. Which model that is can change at any time. */
export abstract class FigureSkin implements Skin {
    protected figure?: Figure;
    constructor(protected readonly wardrobe: Wardrobe) { }
    get model(): Figure | undefined {
        return this.figure;
    }
    update(moment: Moment): void {
        const name = this.findName();
        if (name !== this.figure?.model.name) {
            // Whatever was shown until now stays until the new model is there.
            const figure = name === undefined ? undefined : this.wardrobe.make(name, this.color);
            if (figure || name === undefined) {
                this.remove();
                this.figure = figure;
                this.showPicture(!figure);
            }
        }
        if (this.figure) {
            this.dress(this.figure, moment);
        }
    }
    takeOff(): void {
        if (this.figure) {
            this.showPicture(true);
        }
        this.dispose();
    }
    dispose(): void {
        this.remove();
    }
    protected get color(): number | undefined {
        return undefined;
    }
    /** Name of the model that suits right now. Undefined leaves the picture of the classic view. */
    protected abstract findName(): string | undefined;
    protected abstract showPicture(isShown: boolean): void;
    /** Puts the figure where the thing is and moves its parts. */
    protected abstract dress(figure: Figure, moment: Moment): void;
    private remove(): void {
        if (this.figure) {
            this.wardrobe.figures.remove(this.figure);
            this.figure = undefined;
        }
    }
}
